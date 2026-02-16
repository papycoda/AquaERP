from datetime import date, datetime, timedelta, timezone as dt_timezone
from decimal import Decimal
from zoneinfo import ZoneInfo

from django.contrib.auth import get_user_model
from django.utils.dateparse import parse_datetime
from rest_framework import status
from rest_framework.test import APITestCase

from attendance.models import AttendanceEvent
from audit.models import AuditLog
from core.models import Assignment, Client, ClientSite, Department, EmployeeProfile, LegalEntity, Org, Project
from exceptions.models import ExceptionFlag
from holidays.models import Holiday
from leave.models import LeaveBalance, LeaveRequest, LeaveType
from timesheets.models import Timesheet
from timesheets.services import get_week_start


LAGOS_TZ = ZoneInfo('Africa/Lagos')


class AcceptanceTests(APITestCase):
    def _configure_profile(self, user, org, entity, department, role, manager=None):
        profile = EmployeeProfile.objects.get(user=user)
        profile.org = org
        profile.primary_legal_entity = entity
        profile.department = department
        profile.manager = manager
        profile.role = role
        profile.is_active = True
        profile.save(
            update_fields=[
                'org',
                'primary_legal_entity',
                'department',
                'manager',
                'role',
                'is_active',
                'updated_at',
            ]
        )
        return profile

    def setUp(self):
        self.user_model = get_user_model()
        self.org = Org.objects.create(name='Acme Org')

        self.main_entity = LegalEntity.objects.create(org=self.org, name='Main', code='MAIN')
        self.sub_a = LegalEntity.objects.create(org=self.org, name='SubA', code='SUBA')
        self.sub_b = LegalEntity.objects.create(org=self.org, name='SubB', code='SUBB')
        self.sub_c = LegalEntity.objects.create(org=self.org, name='SubC', code='SUBC')
        self.department = Department.objects.create(org=self.org, legal_entity=self.main_entity, name='Ops')

        self.manager_user = self.user_model.objects.create_user(
            email='manager@example.com',
            password='StrongPass123!',
            first_name='Manager',
            last_name='One',
            is_staff=True,
        )
        self.manager_profile = self._configure_profile(
            user=self.manager_user,
            org=self.org,
            entity=self.main_entity,
            department=self.department,
            role=EmployeeProfile.Role.MANAGER,
        )

        self.employee_user = self.user_model.objects.create_user(
            email='employee@example.com',
            password='StrongPass123!',
            first_name='Employee',
            last_name='One',
        )
        self.employee_profile = self._configure_profile(
            user=self.employee_user,
            org=self.org,
            entity=self.sub_a,
            department=self.department,
            role=EmployeeProfile.Role.EMPLOYEE,
            manager=self.manager_profile,
        )

        self.client_obj = Client.objects.create(org=self.org, name='Acme')
        self.project = Project.objects.create(org=self.org, client=self.client_obj, name='Acme - Onsite')
        self.site = ClientSite.objects.create(
            org=self.org,
            client=self.client_obj,
            name='Site A',
            lat=Decimal('6.5244000'),
            lng=Decimal('3.3792000'),
            radius_m=150,
        )
        self.assignment_capture = Assignment.objects.create(
            org=self.org,
            employee=self.employee_profile,
            legal_entity=self.sub_a,
            client=self.client_obj,
            project=self.project,
            policy=Assignment.Policy.CAPTURE_ONLY,
            is_active=True,
        )
        self.assignment_strict = Assignment.objects.create(
            org=self.org,
            employee=self.employee_profile,
            legal_entity=self.sub_a,
            client=self.client_obj,
            project=self.project,
            site=self.site,
            policy=Assignment.Policy.STRICT_SITE,
            is_active=True,
        )

    def auth_as(self, user):
        self.client.force_authenticate(user=user)

    def attendance_payload(self, assignment=None, event_type='IN', device_id='dev1', **kwargs):
        assignment = assignment or self.assignment_capture
        payload = {
            'assignment_id': str(assignment.id),
            'type': event_type,
            'device_id': device_id,
            'lat': kwargs.pop('lat', '6.5244000'),
            'lng': kwargs.pop('lng', '3.3792000'),
            'accuracy_m': kwargs.pop('accuracy_m', 20),
        }
        payload.update(kwargs)
        return payload

    def create_event_at(self, event_type, local_dt, employee=None, assignment=None, **kwargs):
        employee = employee or self.employee_profile
        assignment = assignment or self.assignment_capture
        event = AttendanceEvent.objects.create(
            org=employee.org,
            employee=employee,
            assignment=assignment,
            type=event_type,
            device_id=kwargs.get('device_id', 'dev1'),
            lat=kwargs.get('lat', Decimal('6.5244000')),
            lng=kwargs.get('lng', Decimal('3.3792000')),
            accuracy_m=kwargs.get('accuracy_m', 20),
            status=kwargs.get('status', AttendanceEvent.Status.OK),
            client_ts=kwargs.get('client_ts'),
        )
        event.server_ts = local_dt.astimezone(dt_timezone.utc)
        event.save(update_fields=['server_ts'])
        return event

    def create_day_attendance_420(self, day_date):
        in_dt = datetime.combine(day_date, datetime.min.time(), tzinfo=LAGOS_TZ).replace(hour=9)
        break_start = in_dt.replace(hour=12)
        break_end = in_dt.replace(hour=13)
        out_dt = in_dt.replace(hour=17)
        self.create_event_at(AttendanceEvent.Type.IN, in_dt)
        self.create_event_at(AttendanceEvent.Type.BREAK_START, break_start)
        self.create_event_at(AttendanceEvent.Type.BREAK_END, break_end)
        self.create_event_at(AttendanceEvent.Type.OUT, out_dt)

    def create_employee(self, email, first_name, manager, entity=None):
        entity = entity or self.sub_b
        user = self.user_model.objects.create_user(
            email=email,
            password='StrongPass123!',
            first_name=first_name,
            last_name='User',
        )
        profile = self._configure_profile(
            user=user,
            org=self.org,
            entity=entity,
            department=self.department,
            role=EmployeeProfile.Role.EMPLOYEE,
            manager=manager,
        )
        assignment = Assignment.objects.create(
            org=self.org,
            employee=profile,
            legal_entity=entity,
            client=self.client_obj,
            project=self.project,
            policy=Assignment.Policy.CAPTURE_ONLY,
            is_active=True,
        )
        return user, profile, assignment

    def test_clock_in_requires_assignment_context(self):
        self.auth_as(self.employee_user)
        response = self.client.post('/api/attendance/events/', {'type': 'IN', 'device_id': 'dev1'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('assignment required', str(response.data).lower())

    def test_capture_only_clock_in_anywhere_ok(self):
        self.auth_as(self.employee_user)
        response = self.client.post('/api/attendance/events/', self.attendance_payload(), format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['event']['type'], 'IN')
        self.assertEqual(response.data['event']['device_id'], 'dev1')
        self.assertEqual(response.data['event']['status'], 'OK')

    def test_missing_gps_is_flagged(self):
        self.auth_as(self.employee_user)
        payload = self.attendance_payload(lat=None, lng=None)
        response = self.client.post('/api/attendance/events/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['event']['status'], 'FLAGGED')
        self.assertTrue(
            ExceptionFlag.objects.filter(
                org=self.org,
                employee=self.employee_profile,
                code='GPS_MISSING',
                severity=ExceptionFlag.Severity.MEDIUM,
            ).exists()
        )

    def test_poor_accuracy_is_flagged(self):
        self.auth_as(self.employee_user)
        payload = self.attendance_payload(accuracy_m=250)
        response = self.client.post('/api/attendance/events/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['event']['status'], 'FLAGGED')
        self.assertTrue(
            ExceptionFlag.objects.filter(
                org=self.org,
                employee=self.employee_profile,
                code='GPS_POOR_ACCURACY',
            ).exists()
        )

    def test_device_change_is_flagged(self):
        self.auth_as(self.employee_user)
        self.client.post('/api/attendance/events/', self.attendance_payload(event_type='IN', device_id='dev1'), format='json')
        self.client.post('/api/attendance/events/', self.attendance_payload(event_type='OUT', device_id='dev1'), format='json')

        response = self.client.post(
            '/api/attendance/events/',
            self.attendance_payload(event_type='IN', device_id='dev2'),
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(
            ExceptionFlag.objects.filter(
                org=self.org,
                employee=self.employee_profile,
                code='DEVICE_CHANGED',
                severity=ExceptionFlag.Severity.HIGH,
            ).exists()
        )

    def test_overlapping_sessions_create_flag(self):
        self.auth_as(self.employee_user)
        self.client.post('/api/attendance/events/', self.attendance_payload(event_type='IN', device_id='dev1'), format='json')
        response = self.client.post('/api/attendance/events/', self.attendance_payload(event_type='IN', device_id='dev1'), format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(
            ExceptionFlag.objects.filter(
                org=self.org,
                employee=self.employee_profile,
                code='OVERLAPPING_SESSION',
            ).exists()
        )

    def test_strict_site_outside_geofence_flagged(self):
        self.auth_as(self.employee_user)
        payload = self.attendance_payload(
            assignment=self.assignment_strict,
            lat='6.7000000',
            lng='3.5000000',
            accuracy_m=30,
        )
        response = self.client.post('/api/attendance/events/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['event']['status'], 'FLAGGED')
        self.assertTrue(
            ExceptionFlag.objects.filter(
                org=self.org,
                employee=self.employee_profile,
                code='OUTSIDE_GEOFENCE',
                severity=ExceptionFlag.Severity.HIGH,
            ).exists()
        )

    def test_strict_site_inside_geofence_ok(self):
        self.auth_as(self.employee_user)
        payload = self.attendance_payload(
            assignment=self.assignment_strict,
            lat='6.5244000',
            lng='3.3792000',
            accuracy_m=30,
        )
        response = self.client.post('/api/attendance/events/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['event']['status'], 'OK')
        self.assertFalse(
            ExceptionFlag.objects.filter(
                org=self.org,
                employee=self.employee_profile,
                code='OUTSIDE_GEOFENCE',
            ).exists()
        )

    def test_worklog_exceeding_attendance_creates_soft_flag(self):
        self.auth_as(self.employee_user)
        today = date.today()
        self.create_day_attendance_420(today)

        response = self.client.post(
            '/api/worklogs/',
            {
                'assignment_id': str(self.assignment_capture.id),
                'project_id': str(self.project.id),
                'date': today.isoformat(),
                'minutes': 480,
                'note': 'Over cap',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(
            ExceptionFlag.objects.filter(
                org=self.org,
                employee=self.employee_profile,
                code='WORKLOG_GT_ATTENDANCE',
                severity=ExceptionFlag.Severity.MEDIUM,
            ).exists()
        )

    def test_worklog_within_attendance_has_no_excess_flag(self):
        self.auth_as(self.employee_user)
        today = date.today()
        self.create_day_attendance_420(today)

        response = self.client.post(
            '/api/worklogs/',
            {
                'assignment_id': str(self.assignment_capture.id),
                'project_id': str(self.project.id),
                'date': today.isoformat(),
                'minutes': 360,
                'note': 'Within cap',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertFalse(
            ExceptionFlag.objects.filter(
                org=self.org,
                employee=self.employee_profile,
                code='WORKLOG_GT_ATTENDANCE',
            ).exists()
        )

    def test_timesheet_totals_and_extra_minutes(self):
        self.auth_as(self.employee_user)
        week_start = get_week_start(date.today())
        self.create_day_attendance_420(week_start)
        self.client.post(
            '/api/worklogs/',
            {
                'assignment_id': str(self.assignment_capture.id),
                'project_id': str(self.project.id),
                'date': week_start.isoformat(),
                'minutes': 300,
            },
            format='json',
        )

        response = self.client.get('/api/timesheets/current/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['total_attendance_minutes'], 420)
        self.assertEqual(response.data['total_worklog_minutes'], 300)
        self.assertEqual(response.data['extra_minutes'], response.data['total_attendance_minutes'] - response.data['expected_minutes'])

    def test_submit_timesheet_locks_attendance_and_worklog(self):
        self.auth_as(self.employee_user)
        current = self.client.get('/api/timesheets/current/')
        timesheet_id = current.data['id']

        submit = self.client.post(f'/api/timesheets/{timesheet_id}/submit/')
        self.assertEqual(submit.status_code, status.HTTP_200_OK)
        self.assertEqual(submit.data['status'], 'SUBMITTED')

        att = self.client.post('/api/attendance/events/', self.attendance_payload(event_type='IN'), format='json')
        self.assertEqual(att.status_code, status.HTTP_400_BAD_REQUEST)

        wl = self.client.post(
            '/api/worklogs/',
            {
                'assignment_id': str(self.assignment_capture.id),
                'project_id': str(self.project.id),
                'date': date.today().isoformat(),
                'minutes': 60,
            },
            format='json',
        )
        self.assertEqual(wl.status_code, status.HTTP_400_BAD_REQUEST)

    def test_manager_approves_timesheet_and_audits(self):
        self.auth_as(self.employee_user)
        current = self.client.get('/api/timesheets/current/')
        timesheet_id = current.data['id']
        self.client.post(f'/api/timesheets/{timesheet_id}/submit/')

        self.auth_as(self.manager_user)
        response = self.client.post(f'/api/timesheets/{timesheet_id}/approve/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['status'], 'APPROVED')
        self.assertTrue(
            AuditLog.objects.filter(
                org=self.org,
                action='TIMESHEET_APPROVED',
                entity_type='Timesheet',
                entity_id=timesheet_id,
            ).exists()
        )

    def test_manager_rejects_timesheet_and_employee_can_edit_again(self):
        self.auth_as(self.employee_user)
        current = self.client.get('/api/timesheets/current/')
        timesheet_id = current.data['id']
        self.client.post(f'/api/timesheets/{timesheet_id}/submit/')

        self.auth_as(self.manager_user)
        reject = self.client.post(
            f'/api/timesheets/{timesheet_id}/reject/',
            {'rejection_reason': 'Fix missing clock-out'},
            format='json',
        )
        self.assertEqual(reject.status_code, status.HTTP_200_OK)
        self.assertEqual(reject.data['status'], 'REJECTED')
        self.assertEqual(reject.data['rejection_reason'], 'Fix missing clock-out')

        self.auth_as(self.employee_user)
        wl = self.client.post(
            '/api/worklogs/',
            {
                'assignment_id': str(self.assignment_capture.id),
                'project_id': str(self.project.id),
                'date': date.today().isoformat(),
                'minutes': 30,
            },
            format='json',
        )
        self.assertEqual(wl.status_code, status.HTTP_201_CREATED)

    def test_bulk_approve_only_clean_submitted_timesheets(self):
        _, employee_f, _ = self.create_employee('employeef@example.com', 'EmployeeF', self.manager_profile, self.sub_c)
        week_start = get_week_start(date.today())

        ts_e = Timesheet.objects.create(org=self.org, employee=self.employee_profile, week_start=week_start, status=Timesheet.Status.SUBMITTED)
        ts_f = Timesheet.objects.create(org=self.org, employee=employee_f, week_start=week_start, status=Timesheet.Status.SUBMITTED)

        event = AttendanceEvent.objects.create(
            org=self.org,
            employee=self.employee_profile,
            assignment=self.assignment_capture,
            type=AttendanceEvent.Type.IN,
            device_id='dev1',
            lat=Decimal('6.5244000'),
            lng=Decimal('3.3792000'),
            accuracy_m=20,
            status=AttendanceEvent.Status.OK,
        )
        ExceptionFlag.objects.create(
            org=self.org,
            employee=self.employee_profile,
            manager=self.manager_profile,
            severity=ExceptionFlag.Severity.MEDIUM,
            code='GPS_MISSING',
            entity_type=ExceptionFlag.EntityType.ATTENDANCE_EVENT,
            entity_id=event.id,
            status=ExceptionFlag.Status.OPEN,
        )

        self.auth_as(self.manager_user)
        response = self.client.post('/api/timesheets/bulk-approve/', {'week_start': week_start.isoformat()}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ts_e.refresh_from_db()
        ts_f.refresh_from_db()
        self.assertEqual(ts_e.status, Timesheet.Status.SUBMITTED)
        self.assertEqual(ts_f.status, Timesheet.Status.APPROVED)

    def test_manager_sees_only_team_exceptions(self):
        manager_z_user = self.user_model.objects.create_user(
            email='managerz@example.com',
            password='StrongPass123!',
            first_name='Manager',
            last_name='Z',
            is_staff=True,
        )
        manager_z = self._configure_profile(
            user=manager_z_user,
            org=self.org,
            entity=self.main_entity,
            department=self.department,
            role=EmployeeProfile.Role.MANAGER,
        )
        _, employee_x, assignment_x = self.create_employee('employeex@example.com', 'EmployeeX', manager_z, self.sub_b)

        event_e = AttendanceEvent.objects.create(
            org=self.org,
            employee=self.employee_profile,
            assignment=self.assignment_capture,
            type=AttendanceEvent.Type.IN,
            device_id='dev1',
        )
        event_x = AttendanceEvent.objects.create(
            org=self.org,
            employee=employee_x,
            assignment=assignment_x,
            type=AttendanceEvent.Type.IN,
            device_id='dev9',
        )

        flag_e = ExceptionFlag.objects.create(
            org=self.org,
            employee=self.employee_profile,
            manager=self.manager_profile,
            severity=ExceptionFlag.Severity.MEDIUM,
            code='GPS_MISSING',
            entity_type=ExceptionFlag.EntityType.ATTENDANCE_EVENT,
            entity_id=event_e.id,
            status=ExceptionFlag.Status.OPEN,
        )
        flag_x = ExceptionFlag.objects.create(
            org=self.org,
            employee=employee_x,
            manager=manager_z,
            severity=ExceptionFlag.Severity.MEDIUM,
            code='GPS_MISSING',
            entity_type=ExceptionFlag.EntityType.ATTENDANCE_EVENT,
            entity_id=event_x.id,
            status=ExceptionFlag.Status.OPEN,
        )

        self.auth_as(self.manager_user)
        response = self.client.get('/api/exceptions/?status=OPEN')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        payload = response.data['results'] if isinstance(response.data, dict) and 'results' in response.data else response.data
        returned_ids = {item['id'] for item in payload}
        self.assertIn(str(flag_e.id), returned_ids)
        self.assertNotIn(str(flag_x.id), returned_ids)

    def test_resolve_exception_sets_resolved_and_audits(self):
        event = AttendanceEvent.objects.create(
            org=self.org,
            employee=self.employee_profile,
            assignment=self.assignment_capture,
            type=AttendanceEvent.Type.IN,
            device_id='dev1',
        )
        flag = ExceptionFlag.objects.create(
            org=self.org,
            employee=self.employee_profile,
            manager=self.manager_profile,
            severity=ExceptionFlag.Severity.HIGH,
            code='OVERLAPPING_SESSION',
            entity_type=ExceptionFlag.EntityType.ATTENDANCE_EVENT,
            entity_id=event.id,
            status=ExceptionFlag.Status.OPEN,
        )

        self.auth_as(self.manager_user)
        response = self.client.post(f'/api/exceptions/{flag.id}/resolve/', {'note': 'Verified with client'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        flag.refresh_from_db()
        self.assertEqual(flag.status, ExceptionFlag.Status.RESOLVED)
        self.assertTrue(
            AuditLog.objects.filter(
                org=self.org,
                action='EXCEPTION_RESOLVED',
                entity_type='ExceptionFlag',
                entity_id=flag.id,
            ).exists()
        )

    def test_leave_excludes_weekends_and_public_holidays(self):
        LeaveType.objects.create(org=self.org, name='Annual', default_allowance_days=20)
        leave_type = LeaveType.objects.get(org=self.org, name='Annual')
        LeaveBalance.objects.create(
            org=self.org,
            employee=self.employee_profile,
            leave_type=leave_type,
            year=2026,
            balance_days=Decimal('20'),
        )
        Holiday.objects.create(
            org=self.org,
            date=date(2026, 4, 10),
            name='Public Holiday',
            country_code='NG',
            is_public=True,
            is_override=False,
        )

        self.auth_as(self.employee_user)
        response = self.client.post(
            '/api/leave/requests/create/',
            {
                'leave_type_id': str(leave_type.id),
                'start_date': '2026-04-09',
                'end_date': '2026-04-13',
                'reason': 'Travel',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Decimal(response.data['working_days']), Decimal('2'))
        self.assertEqual(response.data['status'], LeaveRequest.Status.PENDING)

    def test_overlapping_approved_leave_is_blocked(self):
        leave_type = LeaveType.objects.create(org=self.org, name='Annual', default_allowance_days=20)
        LeaveBalance.objects.create(
            org=self.org,
            employee=self.employee_profile,
            leave_type=leave_type,
            year=2026,
            balance_days=Decimal('20'),
        )
        LeaveRequest.objects.create(
            org=self.org,
            employee=self.employee_profile,
            leave_type=leave_type,
            start_date=date(2026, 3, 2),
            end_date=date(2026, 3, 4),
            working_days=Decimal('3'),
            status=LeaveRequest.Status.APPROVED,
            approver=self.manager_profile,
        )

        self.auth_as(self.employee_user)
        response = self.client.post(
            '/api/leave/requests/create/',
            {
                'leave_type_id': str(leave_type.id),
                'start_date': '2026-03-03',
                'end_date': '2026-03-05',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertIn('overlap', str(response.data).lower())

    def test_insufficient_leave_balance_is_blocked(self):
        leave_type = LeaveType.objects.create(org=self.org, name='Annual', default_allowance_days=2)
        LeaveBalance.objects.create(
            org=self.org,
            employee=self.employee_profile,
            leave_type=leave_type,
            year=2026,
            balance_days=Decimal('2'),
        )

        self.auth_as(self.employee_user)
        response = self.client.post(
            '/api/leave/requests/create/',
            {
                'leave_type_id': str(leave_type.id),
                'start_date': '2026-03-09',
                'end_date': '2026-03-13',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('insufficient leave balance', str(response.data).lower())

    def test_leave_approval_deducts_balance_and_audits(self):
        leave_type = LeaveType.objects.create(org=self.org, name='Annual', default_allowance_days=20)
        balance = LeaveBalance.objects.create(
            org=self.org,
            employee=self.employee_profile,
            leave_type=leave_type,
            year=2026,
            balance_days=Decimal('10'),
        )
        leave_request = LeaveRequest.objects.create(
            org=self.org,
            employee=self.employee_profile,
            leave_type=leave_type,
            start_date=date(2026, 3, 16),
            end_date=date(2026, 3, 18),
            working_days=Decimal('3'),
            status=LeaveRequest.Status.PENDING,
            approver=self.manager_profile,
        )

        self.auth_as(self.manager_user)
        response = self.client.post(f'/api/leave/requests/{leave_request.id}/approve/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        leave_request.refresh_from_db()
        balance.refresh_from_db()
        self.assertEqual(leave_request.status, LeaveRequest.Status.APPROVED)
        self.assertEqual(balance.balance_days, Decimal('7'))
        self.assertTrue(
            AuditLog.objects.filter(
                org=self.org,
                action='LEAVE_APPROVED',
                entity_type='LeaveRequest',
                entity_id=leave_request.id,
            ).exists()
        )

    def test_employee_cannot_view_other_employees_timesheet(self):
        _, employee_x, _ = self.create_employee('other@example.com', 'Other', self.manager_profile, self.sub_b)
        ts = Timesheet.objects.create(org=self.org, employee=employee_x, week_start=get_week_start(date.today()))
        self.auth_as(self.employee_user)
        response = self.client.get(f'/api/timesheets/{ts.id}/')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_manager_cannot_approve_non_reports_timesheet(self):
        manager_z_user = self.user_model.objects.create_user(
            email='manager.other@example.com',
            password='StrongPass123!',
            first_name='Manager',
            last_name='Other',
            is_staff=True,
        )
        manager_z = self._configure_profile(
            user=manager_z_user,
            org=self.org,
            entity=self.main_entity,
            department=self.department,
            role=EmployeeProfile.Role.MANAGER,
        )
        _, employee_x, _ = self.create_employee('x.approve@example.com', 'EmpX', manager_z, self.sub_c)
        ts = Timesheet.objects.create(
            org=self.org,
            employee=employee_x,
            week_start=get_week_start(date.today()),
            status=Timesheet.Status.SUBMITTED,
        )
        self.auth_as(self.manager_user)
        response = self.client.post(f'/api/timesheets/{ts.id}/approve/')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_offline_sync_uses_server_ts_preserves_client_ts_and_flags_not_blocks(self):
        self.auth_as(self.employee_user)
        self.client.post('/api/attendance/events/', self.attendance_payload(event_type='IN', device_id='dev1'), format='json')

        old_client_ts = datetime.now(dt_timezone.utc) - timedelta(hours=8)
        payload = self.attendance_payload(
            event_type='IN',
            device_id='dev1',
            client_ts=old_client_ts.isoformat(),
        )
        response = self.client.post('/api/attendance/events/', payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['event']['status'], 'FLAGGED')
        returned_client_ts = parse_datetime(response.data['event']['client_ts'])
        self.assertIsNotNone(returned_client_ts)
        self.assertEqual(
            returned_client_ts.astimezone(dt_timezone.utc).replace(microsecond=0),
            old_client_ts.replace(microsecond=0),
        )
        self.assertNotEqual(response.data['event']['server_ts'], response.data['event']['client_ts'])
