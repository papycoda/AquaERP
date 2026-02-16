from rest_framework import generics, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.authtoken.models import Token
from rest_framework.throttling import AnonRateThrottle
from drf_spectacular.utils import extend_schema
from django.contrib.auth import authenticate
from django.utils import timezone
from datetime import datetime, timedelta
from .models import Client, Project, ClientSite, Assignment, EmployeeProfile
from .auth_provisioning import ensure_user_employee_profile
from .serializers import (
    UserSerializer, CurrentUserSerializer, AssignmentDetailSerializer,
    ClientSerializer, ProjectSerializer, ClientSiteSerializer
)
from .permissions import IsManagerOrAdmin, get_fresh_employee_profile


class LoginRateThrottle(AnonRateThrottle):
    scope = 'login'


class AuthLoginView(generics.GenericAPIView):
    """
    Login endpoint to authenticate user and return token.
    """
    permission_classes = [AllowAny]
    serializer_class = UserSerializer
    throttle_classes = [LoginRateThrottle]

    @extend_schema(
        summary='User login',
        description='Authenticate with email and password, returns auth token'
    )
    def post(self, request):
        email = request.data.get('email')
        password = request.data.get('password')

        if not email or not password:
            return Response(
                {'error': 'Email and password are required'},
                status=status.HTTP_400_BAD_REQUEST
            )

        user = authenticate(request, username=email, password=password)

        if not user:
            return Response(
                {'error': 'Invalid credentials'},
                status=status.HTTP_401_UNAUTHORIZED
            )

        if not user.is_active:
            return Response(
                {'error': 'User account is disabled'},
                status=status.HTTP_403_FORBIDDEN
            )

        ensure_user_employee_profile(user)

        token, created = Token.objects.get_or_create(user=user)
        serializer = CurrentUserSerializer(user)

        return Response({
            'token': token.key,
            'user': serializer.data
        })


class AuthLogoutView(generics.GenericAPIView):
    """
    Logout endpoint to delete token.
    """
    permission_classes = [IsAuthenticated]

    @extend_schema(
        summary='User logout',
        description='Delete the current auth token'
    )
    def post(self, request):
        try:
            request.user.auth_token.delete()
        except Token.DoesNotExist:
            pass

        return Response({'message': 'Logged out successfully'})


class CurrentUserView(generics.RetrieveAPIView):
    """
    Get current user details.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = CurrentUserSerializer

    @extend_schema(
        summary='Get current user',
        description='Retrieve current authenticated user details'
    )
    def get(self, request):
        ensure_user_employee_profile(request.user)
        serializer = self.get_serializer(request.user)
        return Response(serializer.data)


class ActiveAssignmentListView(generics.ListAPIView):
    """
    List active assignments for current employee.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = AssignmentDetailSerializer
    @extend_schema(
        summary='Get active assignments',
        description='Retrieve all active assignments for current employee'
    )
    def get_queryset(self):
        employee = get_fresh_employee_profile(self.request.user)
        if not employee:
            return Assignment.objects.none()
        return Assignment.objects.filter(
            org=employee.org,
            employee=employee,
            is_active=True
        ).select_related('employee__user', 'project', 'client', 'site', 'legal_entity').order_by('id')


class ClientListView(generics.ListAPIView):
    """
    List all clients for the org.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = ClientSerializer
    @extend_schema(
        summary='List clients',
        description='Retrieve all clients for the organization'
    )
    def get_queryset(self):
        employee = get_fresh_employee_profile(self.request.user)
        if not employee:
            return Client.objects.none()
        return Client.objects.filter(org=employee.org).order_by('name', 'id')


class ProjectListView(generics.ListAPIView):
    """
    List projects, optionally filtered by client.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = ProjectSerializer
    @extend_schema(
        summary='List projects',
        description='Retrieve projects, optionally filtered by client_id'
    )
    def get_queryset(self):
        employee = get_fresh_employee_profile(self.request.user)
        if not employee:
            return Project.objects.none()
        queryset = Project.objects.filter(org=employee.org)

        client_id = self.request.query_params.get('client_id')
        if client_id:
            queryset = queryset.filter(client_id=client_id)

        return queryset.select_related('client').order_by('name', 'id')


class ClientSiteListView(generics.ListAPIView):
    """
    List client sites, optionally filtered by client.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = ClientSiteSerializer
    @extend_schema(
        summary='List client sites',
        description='Retrieve client sites, optionally filtered by client_id'
    )
    def get_queryset(self):
        employee = get_fresh_employee_profile(self.request.user)
        if not employee:
            return ClientSite.objects.none()
        queryset = ClientSite.objects.filter(org=employee.org)

        client_id = self.request.query_params.get('client_id')
        if client_id:
            queryset = queryset.filter(client_id=client_id)

        return queryset.select_related('client').order_by('name', 'id')


class ManagerTeamStatusView(generics.GenericAPIView):
    """
    Get team status overview for a manager.
    Shows attendance, leave requests, and timesheet status for direct reports.
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]

    @extend_schema(
        summary='Get team status',
        description='Retrieve team status overview including attendance, leave, and timesheet status'
    )
    def get(self, request):
        manager = get_fresh_employee_profile(request.user)
        if not manager:
            return Response(
                {'error': 'You are not authorized to view team status'},
                status=status.HTTP_403_FORBIDDEN
            )

        # Get the date to check (defaults to today)
        date_str = request.query_params.get('date')
        if date_str:
            try:
                target_date = datetime.strptime(date_str, '%Y-%m-%d').date()
            except ValueError:
                return Response(
                    {'error': 'Invalid date format. Use YYYY-MM-DD'},
                    status=status.HTTP_400_BAD_REQUEST
                )
        else:
            target_date = timezone.now().date()

        # Get direct reports
        from core.models import EmployeeProfile
        direct_reports = EmployeeProfile.objects.filter(
            org=manager.org,
            manager=manager,
            is_active=True
        ).select_related('user')

        # For admins, get all employees except themselves
        if manager.role == manager.Role.ADMIN:
            direct_reports = EmployeeProfile.objects.filter(
                org=manager.org,
                is_active=True
            ).exclude(id=manager.id).select_related('user')

        team_members_data = []
        present_today = 0
        absent_today = 0
        on_leave = 0
        unsubmitted_timesheets = 0

        for employee in direct_reports:
            # Get attendance status for the day
            from attendance.models import AttendanceEvent
            from attendance.services import get_attendance_summary

            attendance_summary = get_attendance_summary(employee.org.id, employee.id, target_date)

            # Determine status
            employee_status = 'ABSENT'
            if attendance_summary:
                if attendance_summary.get('last_event_type') in ['IN', 'BREAK_START', 'BREAK_END']:
                    employee_status = 'PRESENT'
                elif attendance_summary.get('last_event_type') == 'OUT':
                    # Clocked out - check if they worked today
                    if attendance_summary.get('minutes_worked', 0) > 0:
                        employee_status = 'PRESENT'
                    else:
                        employee_status = 'ABSENT'

            # Check if on leave
            from leave.models import LeaveRequest
            on_leave_today = LeaveRequest.objects.filter(
                org=manager.org,
                employee=employee,
                status=LeaveRequest.Status.APPROVED,
                start_date__lte=target_date,
                end_date__gte=target_date
            ).exists()

            if on_leave_today:
                employee_status = 'ON_LEAVE'
                on_leave += 1
            elif employee_status == 'PRESENT':
                present_today += 1
            else:
                absent_today += 1

            # Get clock in/out times
            clocked_in_at = None
            clocked_out_at = None
            minutes_worked = 0

            if attendance_summary:
                clocked_in_at = attendance_summary.get('first_in_at')
                clocked_out_at = attendance_summary.get('last_out_at')
                minutes_worked = attendance_summary.get('minutes_worked', 0)

            # Check for unsubmitted timesheet (current week)
            from timesheets.models import Timesheet, TimesheetEntry
            current_week_start = target_date - timedelta(days=target_date.weekday())
            has_unsubmitted = Timesheet.objects.filter(
                org=manager.org,
                employee=employee,
                week_start=current_week_start
            ).exclude(
                status__in=[Timesheet.Status.APPROVED, Timesheet.Status.SUBMITTED]
            ).exists()

            if has_unsubmitted:
                unsubmitted_timesheets += 1

            # Count pending leave requests
            pending_leave = LeaveRequest.objects.filter(
                org=manager.org,
                employee=employee,
                status=LeaveRequest.Status.PENDING
            ).count()

            team_members_data.append({
                'id': str(employee.id),
                'name': employee.user.get_full_name(),
                'avatar_url': None,
                'status': employee_status,
                'clocked_in_at': clocked_in_at.isoformat() if clocked_in_at else None,
                'clocked_out_at': clocked_out_at.isoformat() if clocked_out_at else None,
                'minutes_worked': minutes_worked,
                'on_break': attendance_summary.get('last_event_type') == 'BREAK_START' if attendance_summary else False,
                'has_unsubmitted_timesheet': has_unsubmitted,
                'pending_leave_requests': pending_leave
            })

        return Response({
            'date': target_date.isoformat(),
            'team_members': team_members_data,
            'summary': {
                'total_team_members': len(direct_reports),
                'present_today': present_today,
                'absent_today': absent_today,
                'on_leave': on_leave,
                'unsubmitted_timesheets': unsubmitted_timesheets
            }
        })
