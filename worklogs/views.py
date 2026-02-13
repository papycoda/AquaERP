from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema
from datetime import timedelta
from django.db.models import Sum
from .models import WorkLogEntry
from .serializers import WorkLogEntrySerializer, WorkLogEntryCreateSerializer, WorkLogDaySerializer
from core.models import Assignment, Project, Task
from timesheets.services import is_week_locked_for_employee
from attendance.services import compute_daily_attendance
from exceptions.models import ExceptionFlag
from exceptions.services import create_exception


class WorkLogEntryCreateView(generics.GenericAPIView):
    """
    Create work log entry.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = WorkLogEntryCreateSerializer

    @extend_schema(
        summary='Create work log entry',
        description='Log manual work time against a project'
    )
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        employee = request.user.employee_profile
        org = employee.org
        worklog_date = serializer.validated_data['date']

        if is_week_locked_for_employee(employee, worklog_date):
            return Response(
                {'error': 'Timesheet is locked for this week'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Get assignment
        try:
            assignment = Assignment.objects.get(
                id=serializer.validated_data['assignment_id'],
                org=org,
                employee=employee,
            )
        except Assignment.DoesNotExist:
            return Response(
                {'error': 'Assignment not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        # Get project
        try:
            project = Project.objects.get(
                id=serializer.validated_data['project_id'],
                org=org
            )
        except Project.DoesNotExist:
            return Response(
                {'error': 'Project not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        # Validate project matches assignment
        if assignment.project != project:
            return Response(
                {'error': 'Project does not match assignment'},
                status=status.HTTP_400_BAD_REQUEST
            )

        task = None
        task_id = serializer.validated_data.get('task_id')
        if task_id:
            try:
                task = Task.objects.get(id=task_id, org=org)
            except Task.DoesNotExist:
                return Response(
                    {'error': 'Task not found'},
                    status=status.HTTP_404_NOT_FOUND
                )
            if task.project_id != project.id:
                return Response(
                    {'error': 'Task does not belong to selected project'},
                    status=status.HTTP_400_BAD_REQUEST
                )

        # Create work log entry
        worklog = WorkLogEntry.objects.create(
            org=org,
            employee=employee,
            assignment=assignment,
            date=serializer.validated_data['date'],
            project=project,
            task=task,
            minutes=serializer.validated_data['minutes'],
            note=serializer.validated_data.get('note')
        )

        # Soft validation: total worklog for the day should not exceed attendance minutes.
        day_worklog_total = WorkLogEntry.objects.filter(
            org=org,
            employee=employee,
            date=worklog.date
        ).aggregate(total=Sum('minutes'))['total'] or 0
        attendance_minutes = compute_daily_attendance(employee, worklog.date)['minutes_worked']
        if day_worklog_total > attendance_minutes:
            existing = ExceptionFlag.objects.filter(
                org=org,
                employee=employee,
                code='WORKLOG_GT_ATTENDANCE',
                entity_type=ExceptionFlag.EntityType.WORK_LOG_ENTRY,
                entity_id=worklog.id,
                status=ExceptionFlag.Status.OPEN
            ).first()
            if not existing:
                create_exception(
                    org=org,
                    employee=employee,
                    manager=employee.manager,
                    code='WORKLOG_GT_ATTENDANCE',
                    severity=ExceptionFlag.Severity.MEDIUM,
                    entity_type=ExceptionFlag.EntityType.WORK_LOG_ENTRY,
                    entity_id=worklog.id,
                    note=f"Daily worklog total ({day_worklog_total}m) exceeds attendance minutes ({attendance_minutes}m)."
                )

        # Serialize response
        response_serializer = WorkLogEntrySerializer(worklog)

        return Response(response_serializer.data, status=status.HTTP_201_CREATED)


class WorkLogWeekListView(generics.GenericAPIView):
    """
    Get work logs for a week.
    """
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary='Get weekly work logs',
        description='Retrieve work log entries for a week'
    )
    def get(self, request):
        week_start_str = request.query_params.get('week_start')
        if not week_start_str:
            return Response(
                {'error': 'week_start query parameter is required'},
                status=status.HTTP_400_BAD_REQUEST
            )

        from datetime import datetime
        try:
            week_start = datetime.strptime(week_start_str, '%Y-%m-%d').date()
        except ValueError:
            return Response(
                {'error': 'Invalid date format. Use YYYY-MM-DD'},
                status=status.HTTP_400_BAD_REQUEST
            )

        employee = request.user.employee_profile
        week_end = week_start + timedelta(days=6)

        # Get worklogs for the week
        worklogs = WorkLogEntry.objects.filter(
            org=employee.org,
            employee=employee,
            date__range=[week_start, week_end]
        ).select_related('project', 'task').order_by('date')

        # Group by date
        days = []
        for i in range(7):
            date = week_start + timedelta(days=i)
            date_worklogs = [w for w in worklogs if w.date == date]
            total_minutes = sum(w.minutes for w in date_worklogs)

            days.append({
                'date': date,
                'total_minutes': total_minutes,
                'entries': WorkLogEntrySerializer(date_worklogs, many=True).data
            })

        serializer = WorkLogDaySerializer(days, many=True)

        return Response({
            'week_start': week_start,
            'days': serializer.data
        })
