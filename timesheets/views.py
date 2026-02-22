from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema
from django.utils import timezone
from datetime import datetime
from .models import Timesheet
from .serializers import TimesheetDetailSerializer, TimesheetListSerializer
from .services import get_or_create_timesheet, recompute_timesheet, bulk_approve_clean, get_week_start
from core.permissions import IsManagerOrAdmin, get_fresh_employee_profile
from audit.services import log_action
from core.models import EmployeeProfile


class CurrentTimesheetView(generics.GenericAPIView):
    """
    Get or create current week's timesheet for employee.
    """
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary='Get current timesheet',
        description='Retrieve current week timesheet (creates if not exists)'
    )
    def get(self, request):
        from datetime import date
        employee = get_fresh_employee_profile(request.user)
        if not employee:
            return Response(
                {'error': 'You are not authorized to view timesheets'},
                status=status.HTTP_403_FORBIDDEN
            )
        week_start = get_week_start(date.today())

        timesheet = get_or_create_timesheet(employee, week_start)
        timesheet = recompute_timesheet(timesheet)

        serializer = TimesheetDetailSerializer(timesheet)

        return Response(serializer.data)


class ManagerSubmittedTimesheetListView(generics.ListAPIView):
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
        manager = get_fresh_employee_profile(self.request.user)
        if not manager:
            return Timesheet.objects.none()
        direct_reports = EmployeeProfile.objects.filter(org=manager.org, manager=manager)

        queryset = Timesheet.objects.filter(
            org=manager.org,
            employee__in=direct_reports,
            status=Timesheet.Status.SUBMITTED
        )

        week_start_str = self.request.query_params.get('week_start')
        if week_start_str:
            try:
                week_start = datetime.strptime(week_start_str, '%Y-%m-%d').date()
                queryset = queryset.filter(week_start=week_start)
            except ValueError:
                return Timesheet.objects.none()

        return queryset.select_related('employee__user', 'approved_by__user').order_by('-week_start', 'id')


class TimesheetDetailView(generics.RetrieveAPIView):
    """
    Get specific timesheet by ID.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = TimesheetDetailSerializer
    lookup_field = 'id'

    @extend_schema(
        summary='Get timesheet details',
        description='Retrieve specific timesheet by ID'
    )
    def get(self, request, id):
        employee = get_fresh_employee_profile(request.user)
        if not employee:
            return Response(
                {'error': 'You are not authorized to view this timesheet'},
                status=status.HTTP_403_FORBIDDEN
            )
        try:
            timesheet = Timesheet.objects.get(id=id, org=employee.org)
        except Timesheet.DoesNotExist:
            return Response(
                {'error': 'Timesheet not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        is_self = timesheet.employee == employee
        is_manager = timesheet.employee.manager == employee
        is_admin = employee.role == employee.Role.ADMIN

        if not (is_self or is_manager or is_admin):
            return Response(
                {'error': 'You are not authorized to view this timesheet'},
                status=status.HTTP_403_FORBIDDEN
            )

        serializer = TimesheetDetailSerializer(timesheet)
        return Response(serializer.data)


class TimesheetSubmitView(generics.GenericAPIView):
    """
    Submit timesheet for approval.
    """
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary='Submit timesheet',
        description='Submit timesheet for approval (locks editing)'
    )
    def post(self, request, id):
        employee = get_fresh_employee_profile(request.user)
        if not employee:
            return Response(
                {'error': 'You are not authorized to submit this timesheet'},
                status=status.HTTP_403_FORBIDDEN
            )

        try:
            timesheet = Timesheet.objects.get(id=id, org=employee.org, employee=employee)
        except Timesheet.DoesNotExist:
            return Response(
                {'error': 'Timesheet not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        if timesheet.status != Timesheet.Status.DRAFT:
            return Response(
                {'error': 'Only draft timesheets can be submitted'},
                status=status.HTTP_400_BAD_REQUEST
            )

        timesheet.status = Timesheet.Status.SUBMITTED
        timesheet.submitted_at = timezone.now()
        timesheet.locked_at = timezone.now()
        timesheet.save()

        # Create audit log
        log_action(
            org=timesheet.org,
            actor=employee,
            action='submit_timesheet',
            entity_type='Timesheet',
            entity_id=timesheet.id,
            after={'status': timesheet.status}
        )

        serializer = TimesheetDetailSerializer(timesheet)
        return Response(serializer.data)


class TimesheetApproveView(generics.GenericAPIView):
    """
    Approve timesheet (manager only).
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]

    @extend_schema(
        summary='Approve timesheet',
        description='Approve a submitted timesheet (manager only)'
    )
    def post(self, request, id):
        manager = get_fresh_employee_profile(request.user)
        if not manager:
            return Response(
                {'error': 'You are not authorized to approve this timesheet'},
                status=status.HTTP_403_FORBIDDEN
            )

        try:
            timesheet = Timesheet.objects.get(id=id, org=manager.org)
        except Timesheet.DoesNotExist:
            return Response(
                {'error': 'Timesheet not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        if timesheet.status != Timesheet.Status.SUBMITTED:
            return Response(
                {'error': 'Only submitted timesheets can be approved'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Check if manager is employee's manager
        if timesheet.employee.manager != manager:
            return Response(
                {'error': 'You are not authorized to approve this timesheet'},
                status=status.HTTP_403_FORBIDDEN
            )

        timesheet.status = Timesheet.Status.APPROVED
        timesheet.approved_at = timezone.now()
        timesheet.approved_by = manager
        timesheet.save()

        # Create audit log
        log_action(
            org=timesheet.org,
            actor=manager,
            action='TIMESHEET_APPROVED',
            entity_type='Timesheet',
            entity_id=timesheet.id,
            after={'status': timesheet.status}
        )

        serializer = TimesheetDetailSerializer(timesheet)
        return Response(serializer.data)


class TimesheetRejectView(generics.GenericAPIView):
    """
    Reject timesheet (manager only).
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]

    @extend_schema(
        summary='Reject timesheet',
        description='Reject a submitted timesheet (manager only)'
    )
    def post(self, request, id):
        from .serializers import TimesheetRejectSerializer

        serializer = TimesheetRejectSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        manager = get_fresh_employee_profile(request.user)
        if not manager:
            return Response(
                {'error': 'You are not authorized to reject this timesheet'},
                status=status.HTTP_403_FORBIDDEN
            )

        try:
            timesheet = Timesheet.objects.get(id=id, org=manager.org)
        except Timesheet.DoesNotExist:
            return Response(
                {'error': 'Timesheet not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        if timesheet.status != Timesheet.Status.SUBMITTED:
            return Response(
                {'error': 'Only submitted timesheets can be rejected'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Check if manager is employee's manager
        if timesheet.employee.manager != manager:
            return Response(
                {'error': 'You are not authorized to reject this timesheet'},
                status=status.HTTP_403_FORBIDDEN
            )

        timesheet.status = Timesheet.Status.REJECTED
        timesheet.rejection_reason = serializer.validated_data['rejection_reason']
        timesheet.locked_at = None
        timesheet.save(update_fields=['status', 'rejection_reason', 'locked_at'])

        # Create audit log
        log_action(
            org=timesheet.org,
            actor=manager,
            action='TIMESHEET_REJECTED',
            entity_type='Timesheet',
            entity_id=timesheet.id,
            after={'status': timesheet.status, 'rejection_reason': timesheet.rejection_reason}
        )

        serializer = TimesheetDetailSerializer(timesheet)
        return Response(serializer.data)


class TimesheetBulkApproveView(generics.GenericAPIView):
    """
    Bulk approve clean timesheets (manager only).
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]

    @extend_schema(
        summary='Bulk approve clean timesheets',
        description='Approve all clean timesheets for direct reports'
    )
    def post(self, request):
        manager = get_fresh_employee_profile(request.user)
        if not manager:
            return Response(
                {'error': 'You are not authorized to bulk-approve timesheets'},
                status=status.HTTP_403_FORBIDDEN
            )
        week_start_str = request.data.get('week_start')

        week_start = None
        if week_start_str:
            try:
                from datetime import datetime
                week_start = datetime.strptime(week_start_str, '%Y-%m-%d').date()
            except ValueError:
                return Response(
                    {'error': 'Invalid date format. Use YYYY-MM-DD'},
                    status=status.HTTP_400_BAD_REQUEST
                )

        approved_ids = bulk_approve_clean(manager, week_start)

        return Response({
            'approved_count': len(approved_ids),
            'approved_ids': [str(id) for id in approved_ids]
        })
