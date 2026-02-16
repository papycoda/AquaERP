from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import OpenApiParameter, extend_schema
from decimal import Decimal
from django.utils import timezone
from .models import LeaveType, LeaveBalance, LeaveRequest
from .serializers import LeaveTypeSerializer, LeaveBalanceSerializer, LeaveRequestSerializer, LeaveRequestCreateSerializer
from .services import (
    compute_working_days,
    validate_leave_overlap,
    approve_leave,
    LeaveApprovalAuthorizationError,
    LeaveApprovalInsufficientBalanceError,
)
from core.permissions import IsManagerOrAdmin, get_fresh_employee_profile
from audit.services import log_action


class LeaveTypeListView(generics.ListAPIView):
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
        employee = get_fresh_employee_profile(self.request.user)
        if not employee:
            return LeaveType.objects.none()
        return LeaveType.objects.filter(org=employee.org).order_by('name', 'id')


class LeaveBalanceListView(generics.ListAPIView):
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
        employee = get_fresh_employee_profile(self.request.user)
        if not employee:
            return LeaveBalance.objects.none()
        return LeaveBalance.objects.filter(
            org=employee.org,
            employee=employee
        ).select_related('leave_type', 'employee__user').order_by('year', 'leave_type__name', 'id')


class LeaveRequestListView(generics.ListAPIView):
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
        employee = get_fresh_employee_profile(self.request.user)
        if not employee:
            return LeaveRequest.objects.none()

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


class LeaveRequestDetailView(generics.RetrieveAPIView):
    """
    Get specific leave request by ID.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = LeaveRequestSerializer
    lookup_field = 'id'

    @extend_schema(
        summary='Get leave request details',
        description='Retrieve specific leave request by ID'
    )
    def get(self, request, id):
        employee = get_fresh_employee_profile(request.user)
        if not employee:
            return Response(
                {'error': 'You are not authorized to view this leave request'},
                status=status.HTTP_403_FORBIDDEN
            )
        try:
            leave_request = LeaveRequest.objects.get(id=id, org=employee.org)
        except LeaveRequest.DoesNotExist:
            return Response(
                {'error': 'Leave request not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        is_self = leave_request.employee == employee
        is_manager = leave_request.employee.manager == employee
        is_admin = employee.role == employee.Role.ADMIN
        if not (is_self or is_manager or is_admin):
            return Response(
                {'error': 'You are not authorized to view this leave request'},
                status=status.HTTP_403_FORBIDDEN
            )

        serializer = LeaveRequestSerializer(leave_request)
        return Response(serializer.data)


class LeaveRequestCreateView(generics.GenericAPIView):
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

        employee = get_fresh_employee_profile(request.user)
        if not employee:
            return Response(
                {'error': 'You are not authorized to create this leave request'},
                status=status.HTTP_403_FORBIDDEN
            )
        org = employee.org

        # Get leave type
        try:
            leave_type = LeaveType.objects.get(
                id=serializer.validated_data['leave_type_id'],
                org=org
            )
        except LeaveType.DoesNotExist:
            return Response(
                {'error': 'Leave type not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        # Compute working days
        working_days = compute_working_days(
            org=org,
            start_date=serializer.validated_data['start_date'],
            end_date=serializer.validated_data['end_date'],
            legal_entity=employee.primary_legal_entity,
        )

        if working_days <= Decimal('0'):
            return Response(
                {'error': 'Leave request has no business days in selected range'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Validate no overlap with approved leave
        overlap = validate_leave_overlap(
            employee=employee,
            start_date=serializer.validated_data['start_date'],
            end_date=serializer.validated_data['end_date']
        )

        if overlap:
            return Response(
                {'error': 'Overlaps with approved leave request'},
                status=status.HTTP_409_CONFLICT
            )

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
            return Response(
                {
                    'error': f'Insufficient leave balance. Available: {balance.balance_days} days, Requested: {working_days} days',
                    'code': 'INSUFFICIENT_BALANCE'
                },
                status=status.HTTP_400_BAD_REQUEST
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
        log_action(
            org=org,
            actor=employee,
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


class LeaveRequestApproveView(generics.GenericAPIView):
    """
    Approve leave request (manager only).
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]

    @extend_schema(
        summary='Approve leave request',
        description='Approve a pending leave request (manager only)'
    )
    def post(self, request, id):
        manager = get_fresh_employee_profile(request.user)
        if not manager:
            return Response(
                {'error': 'You are not authorized to approve this leave request'},
                status=status.HTTP_403_FORBIDDEN
            )

        try:
            leave_request = LeaveRequest.objects.get(id=id, org=manager.org)
        except LeaveRequest.DoesNotExist:
            return Response(
                {'error': 'Leave request not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        if leave_request.status != LeaveRequest.Status.PENDING:
            return Response(
                {'error': 'Only pending leave requests can be approved'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            leave_request = approve_leave(leave_request, manager)
        except LeaveApprovalAuthorizationError as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_403_FORBIDDEN
            )
        except LeaveApprovalInsufficientBalanceError as e:
            return Response(
                {
                    'error': str(e),
                    'code': 'INSUFFICIENT_BALANCE_AT_APPROVAL'
                },
                status=status.HTTP_409_CONFLICT
            )

        serializer = LeaveRequestSerializer(leave_request)
        return Response(serializer.data)


class LeaveRequestRejectView(generics.GenericAPIView):
    """
    Reject leave request (manager only).
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]

    @extend_schema(
        summary='Reject leave request',
        description='Reject a pending leave request (manager only)'
    )
    def post(self, request, id):
        from .serializers import LeaveRequestRejectSerializer

        serializer = LeaveRequestRejectSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        manager = get_fresh_employee_profile(request.user)
        if not manager:
            return Response(
                {'error': 'You are not authorized to reject this leave request'},
                status=status.HTTP_403_FORBIDDEN
            )

        try:
            leave_request = LeaveRequest.objects.get(id=id, org=manager.org)
        except LeaveRequest.DoesNotExist:
            return Response(
                {'error': 'Leave request not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        if leave_request.status != LeaveRequest.Status.PENDING:
            return Response(
                {'error': 'Only pending leave requests can be rejected'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Check if manager is employee's manager
        if leave_request.employee.manager != manager:
            return Response(
                {'error': 'You are not authorized to reject this leave request'},
                status=status.HTTP_403_FORBIDDEN
            )

        leave_request.status = LeaveRequest.Status.REJECTED
        leave_request.rejection_reason = serializer.validated_data['rejection_reason']
        leave_request.decided_at = timezone.now()
        leave_request.approver = manager
        leave_request.save(update_fields=['status', 'rejection_reason', 'decided_at', 'approver'])

        # Create audit log
        log_action(
            org=leave_request.org,
            actor=manager,
            action='reject_leave_request',
            entity_type='LeaveRequest',
            entity_id=leave_request.id,
            after={'status': leave_request.status, 'rejection_reason': leave_request.rejection_reason}
        )

        response_serializer = LeaveRequestSerializer(leave_request)
        return Response(response_serializer.data)
