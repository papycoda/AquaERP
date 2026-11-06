from rest_framework import generics
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema
from django.utils import timezone
from .models import Timesheet
from .serializers import TimesheetDetailSerializer, TimesheetListSerializer, TimesheetRejectSerializer
from .services import get_or_create_timesheet, recompute_timesheet, bulk_approve_clean, get_week_start
from core.permissions import IsManagerOrAdmin, IsEmployeeSelfOrManagerOrAdmin
from core.mixins import EmployeeRequiredMixin, AuditLogMixin
from core.models import EmployeeProfile
from core.serializers import EmptySerializer
from core.utils import parse_date_param
from core.exceptions import ValidationError, NotFoundError, PermissionDeniedError


class CurrentTimesheetView(EmployeeRequiredMixin, generics.GenericAPIView):
    """
    Get or create current week's timesheet for employee.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = EmptySerializer

    @extend_schema(
        summary='Get current timesheet',
        description='Retrieve current week timesheet (creates if not exists)',
        responses={200: TimesheetDetailSerializer},
    )
    def get(self, request):
        from datetime import date
        week_start = get_week_start(date.today())

        timesheet = get_or_create_timesheet(self.employee, week_start)
        timesheet = recompute_timesheet(timesheet)

        serializer = TimesheetDetailSerializer(timesheet)

        return Response(serializer.data)


class ManagerSubmittedTimesheetListView(EmployeeRequiredMixin, generics.ListAPIView):
    """
    List submitted timesheets for a manager's direct reports.
    """

    permission_classes = [IsAuthenticated, IsManagerOrAdmin]
    serializer_class = TimesheetListSerializer

    @extend_schema(
        summary='List submitted timesheets for manager',
        description='Retrieve submitted timesheets for manager direct reports, optionally by week_start'
    )
    def get_queryset(self):
        if getattr(self, 'swagger_fake_view', False):
            return Timesheet.objects.none()
        direct_reports = EmployeeProfile.objects.filter(org=self.employee.org, manager=self.employee)

        queryset = Timesheet.objects.filter(
            org=self.employee.org,
            employee__in=direct_reports,
            status=Timesheet.Status.SUBMITTED
        )

        week_start_str = self.request.query_params.get('week_start')
        if week_start_str:
            week_start = parse_date_param(week_start_str)
            if week_start:
                queryset = queryset.filter(week_start=week_start)
            else:
                return Timesheet.objects.none()

        return queryset.select_related('employee__user', 'approved_by__user').order_by('-week_start', 'id')


class TimesheetDetailView(EmployeeRequiredMixin, generics.RetrieveAPIView):
    """
    Get specific timesheet by ID.
    """
    permission_classes = [IsAuthenticated, IsEmployeeSelfOrManagerOrAdmin]
    serializer_class = TimesheetDetailSerializer
    lookup_field = 'id'

    @extend_schema(
        summary='Get timesheet details',
        description='Retrieve specific timesheet by ID'
    )
    def get_queryset(self):
        return Timesheet.objects.filter(org=self.employee.org)


class TimesheetSubmitView(AuditLogMixin, EmployeeRequiredMixin, generics.GenericAPIView):
    """
    Submit timesheet for approval.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = EmptySerializer

    @extend_schema(
        summary='Submit timesheet',
        description='Submit timesheet for approval (locks editing)',
        request=None,
        responses={200: TimesheetDetailSerializer},
    )
    def post(self, request, id):
        employee = self.employee

        try:
            timesheet = Timesheet.objects.get(id=id, org=employee.org, employee=employee)
        except Timesheet.DoesNotExist:
            raise NotFoundError('Timesheet not found')

        if timesheet.status != Timesheet.Status.DRAFT:
            raise ValidationError('Only draft timesheets can be submitted')

        timesheet.status = Timesheet.Status.SUBMITTED
        timesheet.submitted_at = timezone.now()
        timesheet.locked_at = timezone.now()
        timesheet.save()

        # Create audit log
        self.log_audit(
            action='submit_timesheet',
            entity_type='Timesheet',
            entity_id=timesheet.id,
            after={'status': timesheet.status}
        )

        serializer = TimesheetDetailSerializer(timesheet)
        return Response(serializer.data)


class TimesheetApproveView(AuditLogMixin, EmployeeRequiredMixin, generics.GenericAPIView):
    """
    Approve timesheet (manager only).
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]
    serializer_class = EmptySerializer

    @extend_schema(
        summary='Approve timesheet',
        description='Approve a submitted timesheet (manager only)',
        request=None,
        responses={200: TimesheetDetailSerializer},
    )
    def post(self, request, id):
        manager = self.employee

        try:
            timesheet = Timesheet.objects.get(id=id, org=manager.org)
        except Timesheet.DoesNotExist:
            raise NotFoundError('Timesheet not found')

        if timesheet.status != Timesheet.Status.SUBMITTED:
            raise ValidationError('Only submitted timesheets can be approved')

        # Check if manager is employee's manager
        if timesheet.employee.manager != manager:
            raise PermissionDeniedError('You are not authorized to approve this timesheet')

        timesheet.status = Timesheet.Status.APPROVED
        timesheet.approved_at = timezone.now()
        timesheet.approved_by = manager
        timesheet.save()

        # Create audit log
        self.log_audit(
            action='TIMESHEET_APPROVED',
            entity_type='Timesheet',
            entity_id=timesheet.id,
            after={'status': timesheet.status}
        )

        serializer = TimesheetDetailSerializer(timesheet)
        return Response(serializer.data)


class TimesheetRejectView(AuditLogMixin, EmployeeRequiredMixin, generics.GenericAPIView):
    """
    Reject timesheet (manager only).
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]
    serializer_class = EmptySerializer

    @extend_schema(
        summary='Reject timesheet',
        description='Reject a submitted timesheet (manager only)',
        request=TimesheetRejectSerializer,
        responses={200: TimesheetDetailSerializer},
    )
    def post(self, request, id):
        from .serializers import TimesheetRejectSerializer

        serializer = TimesheetRejectSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        manager = self.employee

        try:
            timesheet = Timesheet.objects.get(id=id, org=manager.org)
        except Timesheet.DoesNotExist:
            raise NotFoundError('Timesheet not found')

        if timesheet.status != Timesheet.Status.SUBMITTED:
            raise ValidationError('Only submitted timesheets can be rejected')

        # Check if manager is employee's manager
        if timesheet.employee.manager != manager:
            raise PermissionDeniedError('You are not authorized to reject this timesheet')

        timesheet.status = Timesheet.Status.REJECTED
        timesheet.rejection_reason = serializer.validated_data['rejection_reason']
        timesheet.locked_at = None
        timesheet.save(update_fields=['status', 'rejection_reason', 'locked_at'])

        # Create audit log
        self.log_audit(
            action='TIMESHEET_REJECTED',
            entity_type='Timesheet',
            entity_id=timesheet.id,
            after={'status': timesheet.status, 'rejection_reason': timesheet.rejection_reason}
        )

        serializer = TimesheetDetailSerializer(timesheet)
        return Response(serializer.data)


class TimesheetBulkApproveView(EmployeeRequiredMixin, generics.GenericAPIView):
    """
    Bulk approve clean timesheets (manager only).
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]
    serializer_class = EmptySerializer

    @extend_schema(
        summary='Bulk approve clean timesheets',
        description='Approve all clean timesheets for direct reports',
        request=EmptySerializer,
    )
    def post(self, request):
        manager = self.employee
        week_start_str = request.data.get('week_start')

        week_start = None
        if week_start_str:
            week_start = parse_date_param(week_start_str)
            if week_start is None:
                raise ValidationError('Invalid date format. Use YYYY-MM-DD')

        approved_ids = bulk_approve_clean(manager, week_start)

        return Response({
            'approved_count': len(approved_ids),
            'approved_ids': [str(id) for id in approved_ids]
        })
