from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema
from datetime import timedelta
from django.utils import timezone
from .models import AttendanceEvent
from .serializers import AttendanceEventSerializer, AttendanceEventCreateSerializer, AttendanceDaySerializer
from .services import (
    create_attendance_event,
    compute_daily_attendance,
)
from core.models import Assignment
from timesheets.services import is_week_locked_for_employee


class AttendanceEventCreateView(generics.GenericAPIView):
    """
    Create attendance event (clock in/out, break start/end).
    """
    permission_classes = [IsAuthenticated]
    serializer_class = AttendanceEventCreateSerializer

    @extend_schema(
        summary='Create attendance event',
        description='Clock in/out or record break start/end'
    )
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        employee = request.user.employee_profile
        event_type = serializer.validated_data['type']

        # Block edits when the employee's week is locked by submitted/approved timesheet.
        event_date = timezone.localdate()
        if is_week_locked_for_employee(employee, event_date):
            return Response(
                {'error': 'Timesheet is locked for this week'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Get assignment
        try:
            assignment = Assignment.objects.get(
                id=serializer.validated_data['assignment_id'],
                org=employee.org
            )
        except Assignment.DoesNotExist:
            return Response(
                {'error': 'Assignment not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        # Create attendance event
        try:
            event, flags = create_attendance_event(
                employee=employee,
                assignment=assignment,
                event_type=event_type,
                client_ts=serializer.validated_data.get('client_ts'),
                lat=serializer.validated_data.get('lat'),
                lng=serializer.validated_data.get('lng'),
                accuracy_m=serializer.validated_data.get('accuracy_m'),
                device_id=serializer.validated_data['device_id'],
                ip=serializer.validated_data.get('ip'),
                user_agent=serializer.validated_data.get('user_agent')
            )
        except ValueError as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Serialize response
        event_serializer = AttendanceEventSerializer(event)

        return Response({
            'event': event_serializer.data,
            'flags_created': len(flags),
            'flag_ids': [str(f.id) for f in flags],
        }, status=status.HTTP_201_CREATED)


class AttendanceDayView(generics.GenericAPIView):
    """
    Get daily attendance summary.
    """
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary='Get daily attendance',
        description='Retrieve attendance summary for a specific date'
    )
    def get(self, request):
        date_str = request.query_params.get('date')
        if not date_str:
            return Response(
                {'error': 'date query parameter is required'},
                status=status.HTTP_400_BAD_REQUEST
            )

        from datetime import datetime
        try:
            date = datetime.strptime(date_str, '%Y-%m-%d').date()
        except ValueError:
            return Response(
                {'error': 'Invalid date format. Use YYYY-MM-DD'},
                status=status.HTTP_400_BAD_REQUEST
            )

        employee = request.user.employee_profile

        result = compute_daily_attendance(employee, date)

        serializer = AttendanceDaySerializer({
            'date': date,
            **result
        })

        return Response(serializer.data)


class AttendanceWeekView(generics.GenericAPIView):
    """
    Get weekly attendance summary.
    """
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary='Get weekly attendance',
        description='Retrieve attendance summary for a week'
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

        days = []
        for i in range(7):
            date = week_start + timedelta(days=i)
            result = compute_daily_attendance(employee, date)
            days.append({
                'date': date,
                **result
            })

        serializer = AttendanceDaySerializer(days, many=True)

        return Response({
            'week_start': week_start,
            'days': serializer.data
        })
