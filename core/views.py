from rest_framework import generics, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied
from rest_framework.authtoken.models import Token
from rest_framework.throttling import AnonRateThrottle
from drf_spectacular.utils import extend_schema
from django.conf import settings
from django.contrib.auth import authenticate
from django.utils import timezone
from collections import defaultdict
from datetime import datetime, time, timedelta, timezone as dt_timezone
from django.db.models import Count
from .models import Client, Project, ClientSite, Assignment, EmployeeProfile
from .auth_provisioning import ensure_user_employee_profile
from .serializers import (
    UserSerializer, CurrentUserSerializer, AssignmentDetailSerializer,
    SetPasswordSerializer,
    EmptySerializer, ManagerTeamStatusSerializer, MessageResponseSerializer,
    ClientSerializer, ClientCreateUpdateSerializer,
    ProjectSerializer, ProjectCreateUpdateSerializer,
    ClientSiteSerializer, ClientSiteCreateUpdateSerializer,
)
from .permissions import IsManagerOrAdmin, get_fresh_employee_profile

LAGOS_TZ = timezone.get_fixed_timezone(60)


def set_auth_token_cookie(response, token_key: str) -> None:
    """Attach the API token as an HttpOnly cookie for browser clients."""

    response.set_cookie(
        settings.AUTH_TOKEN_COOKIE_NAME,
        token_key,
        max_age=settings.AUTH_TOKEN_COOKIE_AGE,
        secure=settings.AUTH_TOKEN_COOKIE_SECURE,
        httponly=True,
        samesite=settings.AUTH_TOKEN_COOKIE_SAMESITE,
    )


def delete_auth_token_cookie(response) -> None:
    """Clear the API token cookie using the configured cookie attributes."""

    response.delete_cookie(
        settings.AUTH_TOKEN_COOKIE_NAME,
        samesite=settings.AUTH_TOKEN_COOKIE_SAMESITE,
    )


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
        description='Authenticate with email and password, sets an HttpOnly auth cookie, and returns current user details'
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

        response = Response({'user': serializer.data})
        set_auth_token_cookie(response, token.key)
        return response


class AuthSetPasswordView(generics.GenericAPIView):
    """Set password using a one-time invite token."""

    permission_classes = [AllowAny]
    serializer_class = SetPasswordSerializer

    @extend_schema(
        summary='Set password from invite',
        description='Set password using a one-time invite token'
    )
    def post(self, request):
        from audit.services import log_action
        from hr.models import UserInviteToken
        from hr.services import consume_set_password_invite

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        token = serializer.validated_data['token']
        password = serializer.validated_data['password']

        invite = consume_set_password_invite(token)
        if invite is None:
            return Response(
                {'error': 'Invalid or expired invite token'},
                status=status.HTTP_400_BAD_REQUEST
            )

        user = invite.user
        user.set_password(password)
        user.is_active = True
        user.save(update_fields=['password', 'is_active'])

        employee = getattr(user, 'employee_profile', None)
        if employee:
            employee.is_active = True
            employee.save(update_fields=['is_active'])

            log_action(
                org=employee.org,
                actor=None,
                action='set_password_from_invite',
                entity_type='User',
                entity_id=user.id,
                before={'is_active': False},
                after={'is_active': True}
            )

        # Invalidate any outstanding password setup invites for this user.
        UserInviteToken.objects.filter(
            user=user,
            purpose=UserInviteToken.Purpose.SET_PASSWORD,
            used_at__isnull=True,
        ).update(used_at=timezone.now())

        return Response({'message': 'Password set successfully'})


class AuthLogoutView(generics.GenericAPIView):
    """
    Logout endpoint to delete token.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = EmptySerializer

    @extend_schema(
        summary='User logout',
        description='Delete the current auth token',
        request=None,
        responses={200: MessageResponseSerializer},
    )
    def post(self, request):
        try:
            request.user.auth_token.delete()
        except Token.DoesNotExist:
            pass

        response = Response({'message': 'Logged out successfully'})
        delete_auth_token_cookie(response)
        return response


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


class ClientListView(generics.ListCreateAPIView):
    """
    List clients and allow create for managers/admins.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = ClientSerializer

    def get_permissions(self):
        base_permissions = [IsAuthenticated()]
        if self.request.method == 'POST':
            base_permissions.append(IsManagerOrAdmin())
        return base_permissions

    def get_serializer_class(self):
        if self.request.method == 'POST':
            return ClientCreateUpdateSerializer
        return ClientSerializer

    @extend_schema(
        summary='List clients',
        description='Retrieve all clients for the organization'
    )
    def get_queryset(self):
        employee = get_fresh_employee_profile(self.request.user)
        if not employee:
            return Client.objects.none()
        return Client.objects.filter(org=employee.org).order_by('name', 'id')

    @extend_schema(
        summary='Create client',
        description='Create a client record for the organization (Manager/Admin only)'
    )
    def post(self, request, *args, **kwargs):
        employee = get_fresh_employee_profile(request.user)
        if not employee:
            raise PermissionDenied('Employee profile not found.')

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        client = serializer.save(org=employee.org)

        from audit.services import log_action

        log_action(
            org=employee.org,
            actor=employee,
            action='create_client',
            entity_type='Client',
            entity_id=client.id,
            before={},
            after={
                'name': client.name,
                'created_project_id': getattr(client, '_created_project_id', None),
                'created_site_id': getattr(client, '_created_site_id', None),
            },
        )

        response_data = ClientSerializer(client).data
        response_data['created_project_id'] = getattr(client, '_created_project_id', None)
        response_data['created_site_id'] = getattr(client, '_created_site_id', None)
        return Response(response_data, status=status.HTTP_201_CREATED)


class ClientDetailView(generics.RetrieveUpdateAPIView):
    """
    Retrieve client details and allow updates for managers/admins.
    """
    permission_classes = [IsAuthenticated]
    lookup_field = 'id'

    def get_permissions(self):
        base_permissions = [IsAuthenticated()]
        if self.request.method in ['PUT', 'PATCH']:
            base_permissions.append(IsManagerOrAdmin())
        return base_permissions

    def get_serializer_class(self):
        if self.request.method in ['PUT', 'PATCH']:
            return ClientCreateUpdateSerializer
        return ClientSerializer

    def get_queryset(self):
        employee = get_fresh_employee_profile(self.request.user)
        if not employee:
            return Client.objects.none()
        return Client.objects.filter(org=employee.org)

    @extend_schema(
        summary='Get client detail',
        description='Retrieve a specific client in your organization'
    )
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)

    @extend_schema(
        summary='Update client',
        description='Update a client record (Manager/Admin only)'
    )
    def patch(self, request, *args, **kwargs):
        client = self.get_object()
        before = {'name': client.name}

        serializer = self.get_serializer(client, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()

        employee = get_fresh_employee_profile(request.user)
        if employee:
            from audit.services import log_action

            log_action(
                org=employee.org,
                actor=employee,
                action='update_client',
                entity_type='Client',
                entity_id=updated.id,
                before=before,
                after={'name': updated.name},
            )

        return Response(ClientSerializer(updated).data)

    @extend_schema(exclude=True)
    def put(self, request, *args, **kwargs):
        return self.patch(request, *args, **kwargs)


class ProjectListView(generics.ListCreateAPIView):
    """
    List projects and allow create for managers/admins.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = ProjectSerializer

    def get_permissions(self):
        base_permissions = [IsAuthenticated()]
        if self.request.method == 'POST':
            base_permissions.append(IsManagerOrAdmin())
        return base_permissions

    def get_serializer_class(self):
        if self.request.method == 'POST':
            return ProjectCreateUpdateSerializer
        return ProjectSerializer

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

    @extend_schema(
        summary='Create project',
        description='Create a project record for a client (Manager/Admin only)'
    )
    def post(self, request, *args, **kwargs):
        employee = get_fresh_employee_profile(request.user)
        if not employee:
            raise PermissionDenied('Employee profile not found.')

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        project = serializer.save(org=employee.org)

        from audit.services import log_action

        log_action(
            org=employee.org,
            actor=employee,
            action='create_project',
            entity_type='Project',
            entity_id=project.id,
            before={},
            after={
                'client_id': str(project.client_id),
                'name': project.name,
            },
        )

        return Response(ProjectSerializer(project).data, status=status.HTTP_201_CREATED)


class ClientSiteListView(generics.ListCreateAPIView):
    """
    List client sites and allow create for managers/admins.
    """
    permission_classes = [IsAuthenticated]
    serializer_class = ClientSiteSerializer

    def get_permissions(self):
        base_permissions = [IsAuthenticated()]
        if self.request.method == 'POST':
            base_permissions.append(IsManagerOrAdmin())
        return base_permissions

    def get_serializer_class(self):
        if self.request.method == 'POST':
            return ClientSiteCreateUpdateSerializer
        return ClientSiteSerializer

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

    @extend_schema(
        summary='Create site',
        description='Create a site record for a client (Manager/Admin only)'
    )
    def post(self, request, *args, **kwargs):
        employee = get_fresh_employee_profile(request.user)
        if not employee:
            raise PermissionDenied('Employee profile not found.')

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        site = serializer.save(org=employee.org)

        from audit.services import log_action

        log_action(
            org=employee.org,
            actor=employee,
            action='create_site',
            entity_type='ClientSite',
            entity_id=site.id,
            before={},
            after={
                'client_id': str(site.client_id),
                'name': site.name,
                'radius_m': site.radius_m,
            },
        )

        return Response(ClientSiteSerializer(site).data, status=status.HTTP_201_CREATED)


class ClientSiteDetailView(generics.RetrieveUpdateAPIView):
    """
    Retrieve site details and allow updates for managers/admins.
    """
    permission_classes = [IsAuthenticated]
    lookup_field = 'id'

    def get_permissions(self):
        base_permissions = [IsAuthenticated()]
        if self.request.method in ['PUT', 'PATCH']:
            base_permissions.append(IsManagerOrAdmin())
        return base_permissions

    def get_serializer_class(self):
        if self.request.method in ['PUT', 'PATCH']:
            return ClientSiteCreateUpdateSerializer
        return ClientSiteSerializer

    def get_queryset(self):
        employee = get_fresh_employee_profile(self.request.user)
        if not employee:
            return ClientSite.objects.none()
        return ClientSite.objects.filter(org=employee.org).select_related('client')

    @extend_schema(
        summary='Get site detail',
        description='Retrieve a specific client site in your organization'
    )
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)

    @extend_schema(
        summary='Update site',
        description='Update a client site record (Manager/Admin only)'
    )
    def patch(self, request, *args, **kwargs):
        site = self.get_object()
        before = {
            'client_id': str(site.client_id),
            'name': site.name,
            'address': site.address,
            'lat': str(site.lat) if site.lat is not None else None,
            'lng': str(site.lng) if site.lng is not None else None,
            'radius_m': site.radius_m,
        }

        serializer = self.get_serializer(site, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()

        employee = get_fresh_employee_profile(request.user)
        if employee:
            from audit.services import log_action

            log_action(
                org=employee.org,
                actor=employee,
                action='update_site',
                entity_type='ClientSite',
                entity_id=updated.id,
                before=before,
                after={
                    'client_id': str(updated.client_id),
                    'name': updated.name,
                    'address': updated.address,
                    'lat': str(updated.lat) if updated.lat is not None else None,
                    'lng': str(updated.lng) if updated.lng is not None else None,
                    'radius_m': updated.radius_m,
                },
            )

        return Response(ClientSiteSerializer(updated).data)

    @extend_schema(exclude=True)
    def put(self, request, *args, **kwargs):
        return self.patch(request, *args, **kwargs)


class ManagerTeamStatusView(generics.GenericAPIView):
    """
    Get team status overview for a manager.
    Shows attendance, leave requests, and timesheet status for direct reports.
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]
    serializer_class = EmptySerializer

    @extend_schema(
        summary='Get team status',
        description='Retrieve team status overview including attendance, leave, and timesheet status',
        responses={200: ManagerTeamStatusSerializer},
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

        direct_reports = list(direct_reports)
        employee_ids = [employee.id for employee in direct_reports]
        current_week_start = target_date - timedelta(days=target_date.weekday())
        start_utc, end_utc = self._local_day_bounds_utc(target_date)

        from attendance.models import AttendanceEvent
        from leave.models import LeaveRequest
        from timesheets.models import Timesheet

        events_by_employee = defaultdict(list)
        events = AttendanceEvent.objects.filter(
            org=manager.org,
            employee_id__in=employee_ids,
            server_ts__gte=start_utc,
            server_ts__lt=end_utc,
        ).order_by('employee_id', 'server_ts', 'id')
        for event in events:
            events_by_employee[event.employee_id].append(event)

        leave_employee_ids = set(
            LeaveRequest.objects.filter(
                org=manager.org,
                employee_id__in=employee_ids,
                status=LeaveRequest.Status.APPROVED,
                start_date__lte=target_date,
                end_date__gte=target_date,
            ).values_list('employee_id', flat=True)
        )

        unsubmitted_employee_ids = set(
            Timesheet.objects.filter(
                org=manager.org,
                employee_id__in=employee_ids,
                week_start=current_week_start,
            )
            .exclude(status__in=[Timesheet.Status.APPROVED, Timesheet.Status.SUBMITTED])
            .values_list('employee_id', flat=True)
        )

        pending_leave_counts = {
            row['employee_id']: row['total']
            for row in LeaveRequest.objects.filter(
                org=manager.org,
                employee_id__in=employee_ids,
                status=LeaveRequest.Status.PENDING,
            ).values('employee_id').annotate(total=Count('id'))
        }

        team_members_data = []
        present_today = 0
        absent_today = 0
        on_leave = 0
        unsubmitted_timesheets = len(unsubmitted_employee_ids)

        for employee in direct_reports:
            attendance_summary = self._summarize_attendance_events(
                events_by_employee.get(employee.id, []),
                target_date,
            )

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

            on_leave_today = employee.id in leave_employee_ids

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

            has_unsubmitted = employee.id in unsubmitted_employee_ids
            pending_leave = pending_leave_counts.get(employee.id, 0)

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

    @staticmethod
    def _local_day_bounds_utc(date):
        start_local = datetime.combine(date, time.min, tzinfo=LAGOS_TZ)
        end_local = start_local + timedelta(days=1)
        return start_local.astimezone(dt_timezone.utc), end_local.astimezone(dt_timezone.utc)

    @staticmethod
    def _summarize_attendance_events(events, date):
        open_session_start = None
        break_start = None
        gross_minutes_worked = 0
        minutes_break = 0
        first_in = None
        last_out = None

        for event in events:
            if event.type == event.Type.IN:
                if first_in is None:
                    first_in = event.server_ts
                if open_session_start is None:
                    open_session_start = event.server_ts
                    break_start = None
            elif event.type == event.Type.OUT:
                last_out = event.server_ts
                if open_session_start is not None:
                    if event.server_ts > open_session_start:
                        gross_minutes_worked += int(
                            (event.server_ts - open_session_start).total_seconds() // 60
                        )
                    open_session_start = None
                    break_start = None
            elif event.type == event.Type.BREAK_START and open_session_start is not None:
                if break_start is None:
                    break_start = event.server_ts
            elif event.type == event.Type.BREAK_END and break_start is not None:
                if event.server_ts > break_start:
                    minutes_break += int((event.server_ts - break_start).total_seconds() // 60)
                break_start = None

        if open_session_start is not None:
            now_local = timezone.localtime(timezone.now(), LAGOS_TZ)
            auto_end_local = datetime.combine(date, time(hour=18), tzinfo=LAGOS_TZ)
            if date == now_local.date() and now_local < auto_end_local:
                auto_end_local = now_local
            auto_end_utc = auto_end_local.astimezone(dt_timezone.utc)
            if open_session_start < auto_end_utc:
                gross_minutes_worked += int((auto_end_utc - open_session_start).total_seconds() // 60)

        last_event = events[-1] if events else None
        minutes_worked = max(gross_minutes_worked - minutes_break, 0)
        return {
            'minutes_worked': minutes_worked,
            'last_event_type': last_event.type if last_event else None,
            'first_in_at': first_in,
            'last_out_at': last_out,
        }
