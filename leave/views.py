from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import OpenApiParameter, extend_schema
from decimal import Decimal
from django.utils import timezone
from .models import LeaveType, LeaveBalance, LeaveRequest
from .serializers import (
    LeaveTypeSerializer,
    LeaveBalanceSerializer,
    LeaveRequestSerializer,
    LeaveRequestCreateSerializer,
    LeaveRequestRejectSerializer,
)
from .services import (
    annotate_leave_balance_totals,
    compute_working_days,
    validate_leave_overlap,
    approve_leave,
    LeaveApprovalAuthorizationError,
    LeaveApprovalInsufficientBalanceError,
)
from core.permissions import IsManagerOrAdmin, IsEmployeeSelfOrManagerOrAdmin
from core.mixins import EmployeeRequiredMixin, AuditLogMixin
from core.exceptions import ValidationError, NotFoundError, PermissionDeniedError, ConflictError
from core.serializers import EmptySerializer


class LeaveTypeListView(EmployeeRequiredMixin, generics.ListAPIView):
    """
    List all leave types for the org.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = LeaveTypeSerializer
    pagination_class = None

    @extend_schema(
        summary='List leave types',
        description='Retrieve all leave types for the organization'
    )
    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return LeaveType.objects.none()
        return LeaveType.objects.filter(org=self.employee.org).order_by('name', 'id')


class LeaveBalanceListView(EmployeeRequiredMixin, generics.ListAPIView):
    """
    List leave balances for current employee.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = LeaveBalanceSerializer
    pagination_class = None

    @extend_schema(
        summary='List leave balances',
        description='Retrieve leave balances for current employee'
    )
    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return LeaveBalance.objects.none()
        queryset = LeaveBalance.objects.filter(
            org=self.employee.org,
            employee=self.employee
        ).select_related('leave_type', 'employee__user').order_by('year', 'leave_type__name', 'id')
        return annotate_leave_balance_totals(queryset)


class LeaveRequestListView(EmployeeRequiredMixin, generics.ListAPIView):
    """
    List leave requests (own or team's if manager).
    """
    permission_classes = [IsAuthenticated]
    serializer_class = LeaveRequestSerializer
    pagination_class = None

    @extend_schema(
        summary='List leave requests',
        description='Retrieve leave requests with role-aware scope',
        parameters=[
            OpenApiParameter(
                name='scope',
                type=str,
                location=OpenApiParameter.QUERY,
                required=False,
                description='For MANAGER role, use `team` to list direct reports. Default is own requests.'
            )
        ],
    )
    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return LeaveRequest.objects.none()
        employee = self.employee
        scope = (self.request.query_params.get('scope') or '').strip().lower()

        # HR/Admin role can audit leave requests org-wide.
        if employee.role == employee.Role.ADMIN:
            queryset = LeaveRequest.objects.filter(org=employee.org)
        # Managers get a team queue with ?scope=team; otherwise they see their own requests.
        elif employee.role == employee.Role.MANAGER and scope == 'team':
            queryset = LeaveRequest.objects.filter(org=employee.org, employee__manager=employee)
        else:
            queryset = LeaveRequest.objects.filter(org=employee.org, employee=employee)

        return queryset.select_related('employee__user', 'leave_type', 'approver__user').order_by('-id')


class LeaveRequestDetailView(EmployeeRequiredMixin, generics.RetrieveAPIView):
    """
    Get specific leave request by ID.
    """
    permission_classes = [IsAuthenticated, IsEmployeeSelfOrManagerOrAdmin]
    serializer_class = LeaveRequestSerializer
    lookup_field = 'id'

    @extend_schema(
        summary='Get leave request details',
        description='Retrieve specific leave request by ID'
    )
    def get_queryset(self):
        return LeaveRequest.objects.filter(org=self.employee.org)


class LeaveRequestCreateView(AuditLogMixin, EmployeeRequiredMixin, generics.GenericAPIView):
    """
    Create leave request.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = LeaveRequestCreateSerializer

    @extend_schema(
        summary='Create leave request',
        description='Submit a new leave request'
    )
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        employee = self.employee
        org = employee.org

        # Get leave type
        try:
            leave_type = LeaveType.objects.get(
                id=serializer.validated_data['leave_type_id'],
                org=org
            )
        except LeaveType.DoesNotExist:
            raise NotFoundError('Leave type not found')

        # Compute working days
        working_days = compute_working_days(
            org=org,
            start_date=serializer.validated_data['start_date'],
            end_date=serializer.validated_data['end_date'],
            legal_entity=employee.primary_legal_entity,
        )

        if working_days <= Decimal('0'):
            raise ValidationError('Leave request has no business days in selected range')

        # Validate no overlap with approved leave
        overlap = validate_leave_overlap(
            employee=employee,
            start_date=serializer.validated_data['start_date'],
            end_date=serializer.validated_data['end_date']
        )

        if overlap:
            raise ConflictError('Overlaps with approved leave request')

        # Check sufficient balance
        current_year = serializer.validated_data['start_date'].year
        balance, _ = LeaveBalance.objects.get_or_create(
            org=org,
            employee=employee,
            leave_type=leave_type,
            year=current_year,
            defaults={
                'balance_days': Decimal(leave_type.default_allowance_days)
            }
        )

        if balance.balance_days < working_days:
            raise ValidationError(
                f'Insufficient leave balance. Available: {balance.balance_days} days, Requested: {working_days} days',
                code='INSUFFICIENT_BALANCE'
            )

        # Create leave request
        leave_request = LeaveRequest.objects.create(
            org=org,
            employee=employee,
            leave_type=leave_type,
            start_date=serializer.validated_data['start_date'],
            end_date=serializer.validated_data['end_date'],
            working_days=working_days,
            status=LeaveRequest.Status.PENDING,
            approver=employee.manager,
            reason=serializer.validated_data.get('reason')
        )

        # Create audit log
        self.log_audit(
            action='create_leave_request',
            entity_type='LeaveRequest',
            entity_id=leave_request.id,
            after={
                'leave_type': leave_type.name,
                'start_date': str(leave_request.start_date),
                'end_date': str(leave_request.end_date),
                'working_days': str(working_days)
            }
        )

        response_serializer = LeaveRequestSerializer(leave_request)
        return Response(response_serializer.data, status=status.HTTP_201_CREATED)


class LeaveRequestApproveView(EmployeeRequiredMixin, generics.GenericAPIView):
    """
    Approve leave request (manager only).
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]
    serializer_class = EmptySerializer

    @extend_schema(
        summary='Approve leave request',
        description='Approve a pending leave request (manager only)',
        request=None,
        responses={200: LeaveRequestSerializer},
    )
    def post(self, request, id):
        manager = self.employee

        try:
            leave_request = LeaveRequest.objects.get(id=id, org=manager.org)
        except LeaveRequest.DoesNotExist:
            raise NotFoundError('Leave request not found')

        if leave_request.status != LeaveRequest.Status.PENDING:
            raise ValidationError('Only pending leave requests can be approved')

        try:
            leave_request = approve_leave(leave_request, manager)
        except LeaveApprovalAuthorizationError as e:
            raise PermissionDeniedError(str(e))
        except LeaveApprovalInsufficientBalanceError as e:
            raise ConflictError(str(e), code='INSUFFICIENT_BALANCE_AT_APPROVAL')

        serializer = LeaveRequestSerializer(leave_request)
        return Response(serializer.data)


class LeaveRequestRejectView(AuditLogMixin, EmployeeRequiredMixin, generics.GenericAPIView):
    """
    Reject leave request (manager only).
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]
    serializer_class = EmptySerializer

    @extend_schema(
        summary='Reject leave request',
        description='Reject a pending leave request (manager only)',
        request=LeaveRequestRejectSerializer,
        responses={200: LeaveRequestSerializer},
    )
    def post(self, request, id):
        from .serializers import LeaveRequestRejectSerializer

        serializer = LeaveRequestRejectSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        manager = self.employee

        try:
            leave_request = LeaveRequest.objects.get(id=id, org=manager.org)
        except LeaveRequest.DoesNotExist:
            raise NotFoundError('Leave request not found')

        if leave_request.status != LeaveRequest.Status.PENDING:
            raise ValidationError('Only pending leave requests can be rejected')

        # Check if manager is employee's manager
        if leave_request.employee.manager != manager:
            raise PermissionDeniedError('You are not authorized to reject this leave request')

        leave_request.status = LeaveRequest.Status.REJECTED
        leave_request.rejection_reason = serializer.validated_data['rejection_reason']
        leave_request.decided_at = timezone.now()
        leave_request.approver = manager
        leave_request.save(update_fields=['status', 'rejection_reason', 'decided_at', 'approver'])

        # Create audit log
        self.log_audit(
            action='reject_leave_request',
            entity_type='LeaveRequest',
            entity_id=leave_request.id,
            after={'status': leave_request.status, 'rejection_reason': leave_request.rejection_reason}
        )

        response_serializer = LeaveRequestSerializer(leave_request)
        return Response(response_serializer.data)
