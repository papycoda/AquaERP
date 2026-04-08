from datetime import date, datetime, timezone as dt_timezone
from decimal import Decimal
from unittest.mock import patch

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.authtoken.models import Token
from rest_framework.test import APITestCase

from attendance.models import AttendanceEvent
from audit.models import AuditLog
from core.models import Assignment, Client, ClientSite, Department, EmployeeProfile, LegalEntity, Org, Project
from exceptions.models import ExceptionFlag
from holidays.models import Holiday
from leave.models import LeaveBalance, LeaveRequest, LeaveType
from timesheets.models import Timesheet
from timesheets.services import get_week_start


class EndToEndEndpointTests(APITestCase):
    def setUp(self):
        self.user_model = get_user_model()

        # Org A setup
        self.org = Org.objects.create(name='Org A')
        self.main = LegalEntity.objects.create(org=self.org, name='Main', code='MAIN')
        self.sub = LegalEntity.objects.create(org=self.org, name='Sub', code='SUB')
        self.dept = Department.objects.create(org=self.org, legal_entity=self.main, name='Operations')

        self.admin_user, self.admin_profile = self._create_profile(
            email='admin@orga.com',
            first='Admin',
            role=EmployeeProfile.Role.ADMIN,
            manager=None,
            entity=self.main,
            is_staff=True,
        )
        self.manager_user, self.manager_profile = self._create_profile(
            email='manager@orga.com',
            first='Manager',
            role=EmployeeProfile.Role.MANAGER,
            manager=None,
            entity=self.main,
            is_staff=True,
        )
        self.employee_user, self.employee_profile = self._create_profile(
            email='employee@orga.com',
            first='Employee',
            role=EmployeeProfile.Role.EMPLOYEE,
            manager=self.manager_profile,
            entity=self.sub,
        )
        self.employee2_user, self.employee2_profile = self._create_profile(
            email='employee2@orga.com',
            first='Employee2',
            role=EmployeeProfile.Role.EMPLOYEE,
            manager=self.manager_profile,
            entity=self.sub,
        )

        self.client_obj = Client.objects.create(org=self.org, name='Acme')
        self.project = Project.objects.create(org=self.org, client=self.client_obj, name='Acme Project')
        self.site = ClientSite.objects.create(
            org=self.org,
            client=self.client_obj,
            name='Acme Site',
            lat=Decimal('6.5244'),
            lng=Decimal('3.3792'),
            radius_m=150,
        )
        self.assignment = Assignment.objects.create(
            org=self.org,
            employee=self.employee_profile,
            legal_entity=self.sub,
            client=self.client_obj,
            project=self.project,
            site=self.site,
            policy=Assignment.Policy.CAPTURE_ONLY,
            is_active=True,
        )
        self.assignment2 = Assignment.objects.create(
            org=self.org,
            employee=self.employee2_profile,
            legal_entity=self.sub,
            client=self.client_obj,
            project=self.project,
            site=self.site,
            policy=Assignment.Policy.CAPTURE_ONLY,
            is_active=True,
        )

        # Org B setup (for boundary checks)
        self.org_b = Org.objects.create(name='Org B')
        self.main_b = LegalEntity.objects.create(org=self.org_b, name='MainB', code='MAINB')
        self.dept_b = Department.objects.create(org=self.org_b, legal_entity=self.main_b, name='OpsB')
        self.outsider_user, self.outsider_profile = self._create_profile(
            email='outsider@orgb.com',
            first='Outsider',
            role=EmployeeProfile.Role.EMPLOYEE,
            manager=None,
            entity=self.main_b,
            org=self.org_b,
            department=self.dept_b,
        )
        self.client_b = Client.objects.create(org=self.org_b, name='OtherClient')
        self.project_b = Project.objects.create(org=self.org_b, client=self.client_b, name='OtherProject')
        self.site_b = ClientSite.objects.create(org=self.org_b, client=self.client_b, name='OtherSite')

    def _create_profile(
        self,
        email,
        first,
        role,
        manager,
        entity,
        org=None,
        department=None,
        is_staff=False,
    ):
        org = org or self.org
        department = department or self.dept
        user = self.user_model.objects.create_user(
            email=email,
            password='StrongPass123!',
            first_name=first,
            last_name='User',
            is_staff=is_staff,
        )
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
        return user, profile

    def auth_as(self, user):
        self.client.force_authenticate(user=user)

    def _attendance_payload(self):
        return {
            'assignment_id': str(self.assignment.id),
            'type': 'IN',
            'device_id': 'dev1',
            'lat': '6.5244000',
            'lng': '3.3792000',
            'accuracy_m': 20,
        }

    def test_protected_endpoints_require_auth(self):
        today = date.today().isoformat()
        week_start = get_week_start(date.today()).isoformat()
        timesheet = Timesheet.objects.create(org=self.org, employee=self.employee_profile, week_start=get_week_start(date.today()))
        leave_type = LeaveType.objects.create(org=self.org, name='Annual', default_allowance_days=20)
        leave_req = LeaveRequest.objects.create(
            org=self.org,
            employee=self.employee_profile,
            leave_type=leave_type,
            start_date=date.today(),
            end_date=date.today(),
            working_days=Decimal('1'),
            status=LeaveRequest.Status.PENDING,
        )
        holiday = Holiday.objects.create(org=self.org, date=date.today(), name='Today Holiday')
        event = AttendanceEvent.objects.create(
            org=self.org,
            employee=self.employee_profile,
            assignment=self.assignment,
            type=AttendanceEvent.Type.IN,
            device_id='dev1',
        )
        flag = ExceptionFlag.objects.create(
            org=self.org,
            employee=self.employee_profile,
            manager=self.manager_profile,
            severity=ExceptionFlag.Severity.MEDIUM,
            code='GPS_ISSUE',
            entity_type=ExceptionFlag.EntityType.ATTENDANCE_EVENT,
            entity_id=event.id,
            status=ExceptionFlag.Status.OPEN,
        )

        checks = [
            ('get', '/api/me/', None),
            ('post', '/api/auth/logout/', {}),
            ('get', '/api/assignments/active/', None),
            ('get', '/api/clients/', None),
            ('post', '/api/clients/', {'name': 'Unauth Client'}),
            ('patch', f'/api/clients/{self.client_obj.id}/', {'name': 'Unauth Edit'}),
            ('get', '/api/projects/', None),
            ('get', '/api/sites/', None),
            ('post', '/api/sites/', {'client_id': str(self.client_obj.id), 'name': 'Unauth Site'}),
            ('patch', f'/api/sites/{self.site.id}/', {'name': 'Unauth Site Edit'}),
            ('post', '/api/attendance/events/', self._attendance_payload()),
            ('get', f'/api/attendance/day/?date={today}', None),
            ('get', f'/api/attendance/week/?week_start={week_start}', None),
            ('get', '/api/timesheets/current/', None),
            ('get', f'/api/timesheets/{timesheet.id}/', None),
            ('post', f'/api/timesheets/{timesheet.id}/submit/', {}),
            ('post', f'/api/timesheets/{timesheet.id}/approve/', {}),
            ('post', f'/api/timesheets/{timesheet.id}/reject/', {'rejection_reason': 'x'}),
            ('post', '/api/timesheets/bulk-approve/', {'week_start': week_start}),
            ('get', '/api/leave/types/', None),
            ('get', '/api/leave/balances/', None),
            ('get', '/api/leave/requests/', None),
            ('post', '/api/leave/requests/create/', {'leave_type_id': str(leave_type.id), 'start_date': today, 'end_date': today}),
            ('get', f'/api/leave/requests/{leave_req.id}/', None),
            ('post', f'/api/leave/requests/{leave_req.id}/approve/', {}),
            ('post', f'/api/leave/requests/{leave_req.id}/reject/', {'rejection_reason': 'x'}),
            ('get', '/api/holidays/', None),
            ('get', f'/api/holidays/{holiday.id}/', None),
            ('post', '/api/holidays/override/', {'date': today, 'name': 'Manual'}),
            ('get', '/api/exceptions/', None),
            ('get', f'/api/exceptions/{flag.id}/', None),
            ('post', f'/api/exceptions/{flag.id}/resolve/', {'note': 'ok'}),
        ]

        for method, url, payload in checks:
            response = getattr(self.client, method)(url, payload, format='json') if payload is not None else getattr(self.client, method)(url)
            self.assertIn(response.status_code, [status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN], msg=f'{method.upper()} {url}')

    def test_auth_login_logout_me_flow(self):
        login = self.client.post('/api/auth/login/', {'email': 'employee@orga.com', 'password': 'StrongPass123!'}, format='json')
        self.assertEqual(login.status_code, status.HTTP_200_OK)
        token = login.data['token']
        self.assertNotIn('user', login.data['user']['employee_profile'])

        self.client.credentials(HTTP_AUTHORIZATION=f'Token {token}')
        me = self.client.get('/api/me/')
        self.assertEqual(me.status_code, status.HTTP_200_OK)
        self.assertEqual(me.data['email'], 'employee@orga.com')
        self.assertNotIn('user', me.data['employee_profile'])

        logout = self.client.post('/api/auth/logout/', {}, format='json')
        self.assertEqual(logout.status_code, status.HTTP_200_OK)

        me_after = self.client.get('/api/me/')
        self.assertEqual(me_after.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_auth_login_validation(self):
        missing = self.client.post('/api/auth/login/', {'email': 'employee@orga.com'}, format='json')
        self.assertEqual(missing.status_code, status.HTTP_400_BAD_REQUEST)

        invalid = self.client.post('/api/auth/login/', {'email': 'employee@orga.com', 'password': 'wrong'}, format='json')
        self.assertEqual(invalid.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_auth_login_superuser_without_profile_auto_provisions_admin_profile(self):
        superuser = self.user_model.objects.create_superuser(
            email='root@orga.com',
            password='StrongPass123!',
            first_name='Root',
            last_name='Admin',
        )
        self.assertTrue(EmployeeProfile.objects.filter(user=superuser).exists())
        self.assertTrue(EmployeeProfile.objects.filter(user=superuser, role=EmployeeProfile.Role.ADMIN).exists())

        login = self.client.post('/api/auth/login/', {'email': 'root@orga.com', 'password': 'StrongPass123!'}, format='json')
        self.assertEqual(login.status_code, status.HTTP_200_OK)
        self.assertEqual(login.data['user']['employee_profile']['role'], EmployeeProfile.Role.ADMIN)
        self.assertNotIn('user', login.data['user']['employee_profile'])
        self.assertTrue(EmployeeProfile.objects.filter(user=superuser, role=EmployeeProfile.Role.ADMIN).exists())

    def test_auth_login_non_superuser_is_auto_profiled(self):
        orphan_user = self.user_model.objects.create_user(
            email='orphan@orga.com',
            password='StrongPass123!',
            first_name='Orphan',
            last_name='User',
        )
        self.assertTrue(EmployeeProfile.objects.filter(user=orphan_user).exists())
        self.assertTrue(EmployeeProfile.objects.filter(user=orphan_user, role=EmployeeProfile.Role.EMPLOYEE).exists())

        login = self.client.post('/api/auth/login/', {'email': 'orphan@orga.com', 'password': 'StrongPass123!'}, format='json')
        self.assertEqual(login.status_code, status.HTTP_200_OK)
        self.assertEqual(login.data['user']['employee_profile']['role'], EmployeeProfile.Role.EMPLOYEE)
        self.assertNotIn('user', login.data['user']['employee_profile'])

    def test_new_user_defaults_to_main_org_and_jobs_assignment(self):
        new_user = self.user_model.objects.create_user(
            email='newhire@orga.com',
            password='StrongPass123!',
            first_name='New',
            last_name='Hire',
        )
        profile = EmployeeProfile.objects.select_related('org', 'primary_legal_entity').get(user=new_user)

        self.assertEqual(profile.org, self.org)
        self.assertEqual(profile.primary_legal_entity.code, 'MAIN')

        assignment = (
            Assignment.objects.select_related('org', 'client', 'project', 'legal_entity')
            .filter(employee=profile, is_active=True, project__name='Jobs')
            .first()
        )
        self.assertIsNotNone(assignment)
        self.assertEqual(assignment.org, self.org)
        self.assertEqual(assignment.client.name, 'Internal')
        self.assertEqual(assignment.project.name, 'Jobs')
        self.assertEqual(assignment.legal_entity, profile.primary_legal_entity)

    def test_auth_me_superuser_without_profile_auto_provisions_admin_profile(self):
        superuser = self.user_model.objects.create_superuser(
            email='root2@orga.com',
            password='StrongPass123!',
            first_name='Root',
            last_name='Two',
        )
        token, _ = Token.objects.get_or_create(user=superuser)
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')

        me = self.client.get('/api/auth/me/')
        self.assertEqual(me.status_code, status.HTTP_200_OK)
        self.assertEqual(me.data['employee_profile']['role'], EmployeeProfile.Role.ADMIN)
        self.assertNotIn('user', me.data['employee_profile'])
        self.assertTrue(EmployeeProfile.objects.filter(user=superuser, role=EmployeeProfile.Role.ADMIN).exists())

    def test_context_endpoints_org_scope_and_filters(self):
        self.auth_as(self.employee_user)

        clients = self.client.get('/api/clients/')
        self.assertEqual(clients.status_code, status.HTTP_200_OK)
        client_names = [c['name'] for c in clients.data['results']]
        self.assertIn('Acme', client_names)
        self.assertNotIn('OtherClient', client_names)

        projects = self.client.get(f'/api/projects/?client_id={self.client_obj.id}')
        self.assertEqual(projects.status_code, status.HTTP_200_OK)
        self.assertTrue(all(str(p['client']) == str(self.client_obj.id) for p in projects.data['results']))

        sites = self.client.get(f'/api/sites/?client_id={self.client_obj.id}')
        self.assertEqual(sites.status_code, status.HTTP_200_OK)
        self.assertTrue(all(str(s['client']) == str(self.client_obj.id) for s in sites.data['results']))

        active = self.client.get('/api/assignments/active/')
        self.assertEqual(active.status_code, status.HTTP_200_OK)
        employee_assignment_ids = {str(item['id']) for item in active.data['results']}
        self.assertIn(str(self.assignment.id), employee_assignment_ids)
        self.assertNotIn(str(self.assignment2.id), employee_assignment_ids)

    def test_client_and_site_write_endpoints_permissions_and_validation(self):
        # Employee cannot write client/site data.
        self.auth_as(self.employee_user)
        forbidden_client = self.client.post('/api/clients/', {'name': 'Northwind'}, format='json')
        self.assertEqual(forbidden_client.status_code, status.HTTP_403_FORBIDDEN)

        forbidden_site = self.client.post(
            '/api/sites/',
            {'client_id': str(self.client_obj.id), 'name': 'Yard'},
            format='json',
        )
        self.assertEqual(forbidden_site.status_code, status.HTTP_403_FORBIDDEN)

        # Manager can create and update client/site data.
        self.auth_as(self.manager_user)
        create_client = self.client.post('/api/clients/', {'name': 'Northwind'}, format='json')
        self.assertEqual(create_client.status_code, status.HTTP_201_CREATED)
        self.assertEqual(create_client.data['name'], 'Northwind')
        created_client_id = create_client.data['id']

        duplicate_client = self.client.post('/api/clients/', {'name': 'northwind'}, format='json')
        self.assertEqual(duplicate_client.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('name', duplicate_client.data)

        update_client = self.client.patch(
            f'/api/clients/{created_client_id}/',
            {'name': 'Northwind Updated'},
            format='json',
        )
        self.assertEqual(update_client.status_code, status.HTTP_200_OK)
        self.assertEqual(update_client.data['name'], 'Northwind Updated')

        # Cross-org object lookup is not exposed.
        cross_org_update = self.client.patch(
            f'/api/clients/{self.client_b.id}/',
            {'name': 'Should Not Work'},
            format='json',
        )
        self.assertEqual(cross_org_update.status_code, status.HTTP_404_NOT_FOUND)

        create_site = self.client.post(
            '/api/sites/',
            {
                'client_id': created_client_id,
                'name': 'Northwind HQ',
                'radius_m': 200,
            },
            format='json',
        )
        self.assertEqual(create_site.status_code, status.HTTP_201_CREATED)
        created_site_id = create_site.data['id']
        self.assertEqual(create_site.data['name'], 'Northwind HQ')

        duplicate_site = self.client.post(
            '/api/sites/',
            {
                'client_id': created_client_id,
                'name': 'northwind hq',
            },
            format='json',
        )
        self.assertEqual(duplicate_site.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('name', duplicate_site.data)

        invalid_radius = self.client.patch(
            f'/api/sites/{created_site_id}/',
            {'radius_m': 0},
            format='json',
        )
        self.assertEqual(invalid_radius.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('radius_m', invalid_radius.data)

        cross_org_site_client = self.client.post(
            '/api/sites/',
            {
                'client_id': str(self.client_b.id),
                'name': 'Cross Org Site',
            },
            format='json',
        )
        self.assertEqual(cross_org_site_client.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('client_id', cross_org_site_client.data)

        update_site = self.client.patch(
            f'/api/sites/{created_site_id}/',
            {
                'name': 'Northwind West Yard',
                'address': '12 West Road',
                'radius_m': 250,
            },
            format='json',
        )
        self.assertEqual(update_site.status_code, status.HTTP_200_OK)
        self.assertEqual(update_site.data['name'], 'Northwind West Yard')
        self.assertEqual(update_site.data['radius_m'], 250)

    def test_client_and_site_write_endpoints_audit_actions(self):
        self.auth_as(self.manager_user)

        create_client = self.client.post('/api/clients/', {'name': 'Audit Client'}, format='json')
        self.assertEqual(create_client.status_code, status.HTTP_201_CREATED)
        client_id = create_client.data['id']

        self.client.patch(
            f'/api/clients/{client_id}/',
            {'name': 'Audit Client Updated'},
            format='json',
        )

        create_site = self.client.post(
            '/api/sites/',
            {
                'client_id': client_id,
                'name': 'Audit Site',
            },
            format='json',
        )
        self.assertEqual(create_site.status_code, status.HTTP_201_CREATED)
        site_id = create_site.data['id']

        self.client.patch(
            f'/api/sites/{site_id}/',
            {'name': 'Audit Site Updated'},
            format='json',
        )

        audit_actions = set(
            AuditLog.objects.filter(org=self.org).values_list('action', flat=True)
        )
        self.assertIn('create_client', audit_actions)
        self.assertIn('update_client', audit_actions)
        self.assertIn('create_site', audit_actions)
        self.assertIn('update_site', audit_actions)

    def test_attendance_day_week_validation_errors(self):
        self.auth_as(self.employee_user)
        missing_day = self.client.get('/api/attendance/day/')
        self.assertEqual(missing_day.status_code, status.HTTP_400_BAD_REQUEST)

        invalid_day = self.client.get('/api/attendance/day/?date=2026-99-99')
        self.assertEqual(invalid_day.status_code, status.HTTP_400_BAD_REQUEST)

        missing_week = self.client.get('/api/attendance/week/')
        self.assertEqual(missing_week.status_code, status.HTTP_400_BAD_REQUEST)

        invalid_week = self.client.get('/api/attendance/week/?week_start=bad-date')
        self.assertEqual(invalid_week.status_code, status.HTTP_400_BAD_REQUEST)

    def test_worklog_endpoints_removed(self):
        self.auth_as(self.employee_user)
        today = date.today().isoformat()
        week_start = get_week_start(date.today()).isoformat()
        create_attempt = self.client.post(
            '/api/worklogs/',
            {
                'assignment_id': str(self.assignment.id),
                'project_id': str(self.project.id),
                'date': today,
                'minutes': 60,
            },
            format='json',
        )
        self.assertEqual(create_attempt.status_code, status.HTTP_404_NOT_FOUND)
        week_attempt = self.client.get(f'/api/worklogs/week/?week_start={week_start}')
        self.assertEqual(week_attempt.status_code, status.HTTP_404_NOT_FOUND)

    def test_holiday_endpoints_and_admin_override_security(self):
        holiday = Holiday.objects.create(org=self.org, date=date(2026, 1, 1), name='New Year', is_public=True, is_override=False)
        Holiday.objects.create(org=self.org_b, date=date(2026, 1, 1), name='Other Org Holiday', is_public=True, is_override=False)

        self.auth_as(self.employee_user)
        lst = self.client.get('/api/holidays/?year=2026')
        self.assertEqual(lst.status_code, status.HTTP_200_OK)
        names = [h['name'] for h in lst.data['results']]
        self.assertIn('New Year', names)
        self.assertNotIn('Other Org Holiday', names)

        detail = self.client.get(f'/api/holidays/{holiday.id}/')
        self.assertEqual(detail.status_code, status.HTTP_200_OK)

        non_admin_override = self.client.post('/api/holidays/override/', {'date': '2026-05-01', 'name': 'Workers Day'}, format='json')
        self.assertEqual(non_admin_override.status_code, status.HTTP_403_FORBIDDEN)

        self.auth_as(self.admin_user)
        create_override = self.client.post('/api/holidays/override/', {'date': '2026-05-01', 'name': 'Workers Day'}, format='json')
        self.assertEqual(create_override.status_code, status.HTTP_201_CREATED)
        self.assertTrue(create_override.data['is_override'])

        update_override = self.client.post('/api/holidays/override/', {'date': '2026-05-01', 'name': 'Workers Day', 'is_public': False}, format='json')
        self.assertEqual(update_override.status_code, status.HTTP_200_OK)
        self.assertFalse(update_override.data['is_public'])

    @patch('holidays.views.sync_holidays_from_nager')
    def test_holiday_management_with_legal_entity_scope_and_import(self, mock_sync):
        Holiday.objects.create(
            org=self.org,
            date=date(2026, 5, 1),
            name='Org-wide Day',
            is_public=True,
            is_override=False,
        )

        self.auth_as(self.admin_user)
        create_sub = self.client.post(
            '/api/holidays/override/',
            {
                'date': '2026-05-02',
                'name': 'Sub Entity Day',
                'country_code': 'NG',
                'legal_entity': str(self.sub.id),
            },
            format='json',
        )
        self.assertEqual(create_sub.status_code, status.HTTP_201_CREATED)
        self.assertEqual(str(create_sub.data['legal_entity']), str(self.sub.id))

        create_main = self.client.post(
            '/api/holidays/override/',
            {
                'date': '2026-05-03',
                'name': 'Main Entity Day',
                'country_code': 'NG',
                'legal_entity': str(self.main.id),
            },
            format='json',
        )
        self.assertEqual(create_main.status_code, status.HTTP_201_CREATED)

        scoped_list = self.client.get(f'/api/holidays/?year=2026&legal_entity={self.sub.id}')
        self.assertEqual(scoped_list.status_code, status.HTTP_200_OK)
        scoped_names = {h['name'] for h in scoped_list.data['results']}
        self.assertIn('Org-wide Day', scoped_names)
        self.assertIn('Sub Entity Day', scoped_names)
        self.assertNotIn('Main Entity Day', scoped_names)

        strict_scoped_list = self.client.get(
            f'/api/holidays/?year=2026&legal_entity={self.sub.id}&include_global=false'
        )
        self.assertEqual(strict_scoped_list.status_code, status.HTTP_200_OK)
        strict_names = {h['name'] for h in strict_scoped_list.data['results']}
        self.assertNotIn('Org-wide Day', strict_names)
        self.assertIn('Sub Entity Day', strict_names)
        self.assertNotIn('Main Entity Day', strict_names)

        holiday_id = create_sub.data['id']
        patch_response = self.client.patch(
            f'/api/holidays/{holiday_id}/',
            {'name': 'Sub Entity Day Updated', 'is_public': False},
            format='json',
        )
        self.assertEqual(patch_response.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_response.data['name'], 'Sub Entity Day Updated')
        self.assertFalse(patch_response.data['is_public'])

        self.auth_as(self.employee_user)
        patch_forbidden = self.client.patch(f'/api/holidays/{holiday_id}/', {'name': 'Nope'}, format='json')
        self.assertEqual(patch_forbidden.status_code, status.HTTP_403_FORBIDDEN)

        self.auth_as(self.admin_user)
        mock_sync.return_value = {
            'year': 2026,
            'country_code': 'NG',
            'legal_entity': str(self.sub.id),
            'total_received': 10,
            'created_count': 3,
            'updated_count': 2,
            'existing_count': 5,
            'skipped_count': 0,
        }
        import_response = self.client.post(
            '/api/holidays/import/',
            {'year': 2026, 'country_code': 'NG', 'legal_entity': str(self.sub.id)},
            format='json',
        )
        self.assertEqual(import_response.status_code, status.HTTP_200_OK)
        self.assertEqual(import_response.data['created_count'], 3)
        self.assertEqual(import_response.data['updated_count'], 2)
        self.assertEqual(import_response.data['existing_count'], 5)
        mock_sync.assert_called_once()

        delete_response = self.client.delete(f'/api/holidays/{holiday_id}/')
        self.assertEqual(delete_response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Holiday.objects.filter(id=holiday_id).exists())

    def test_holiday_impact_analysis_endpoint(self):
        leave_type = LeaveType.objects.create(org=self.org, name='Annual', default_allowance_days=20)

        Holiday.objects.create(
            org=self.org,
            date=date(2026, 6, 1),
            name='Org Public Holiday',
            is_public=True,
            is_override=False,
        )
        Holiday.objects.create(
            org=self.org,
            legal_entity=self.sub,
            date=date(2026, 6, 2),
            name='Sub Entity Holiday',
            is_public=True,
            is_override=True,
        )

        event = AttendanceEvent.objects.create(
            org=self.org,
            employee=self.employee_profile,
            assignment=self.assignment,
            type=AttendanceEvent.Type.IN,
            device_id='dev-impact',
        )
        AttendanceEvent.objects.filter(id=event.id).update(
            server_ts=datetime(2026, 6, 1, 9, 0, tzinfo=dt_timezone.utc)
        )

        LeaveRequest.objects.create(
            org=self.org,
            employee=self.employee_profile,
            leave_type=leave_type,
            start_date=date(2026, 6, 1),
            end_date=date(2026, 6, 3),
            working_days=Decimal('2'),
            status=LeaveRequest.Status.APPROVED,
            approver=self.manager_profile,
        )
        LeaveRequest.objects.create(
            org=self.org,
            employee=self.employee_profile,
            leave_type=leave_type,
            start_date=date(2026, 6, 2),
            end_date=date(2026, 6, 2),
            working_days=Decimal('1'),
            status=LeaveRequest.Status.PENDING,
            approver=self.manager_profile,
        )
        LeaveRequest.objects.create(
            org=self.org,
            employee=self.manager_profile,
            leave_type=leave_type,
            start_date=date(2026, 6, 1),
            end_date=date(2026, 6, 1),
            working_days=Decimal('1'),
            status=LeaveRequest.Status.APPROVED,
            approver=self.admin_profile,
        )

        self.auth_as(self.admin_user)
        impact = self.client.get(
            f'/api/holidays/impact/?start_date=2026-06-01&end_date=2026-06-03&legal_entity={self.sub.id}'
        )
        self.assertEqual(impact.status_code, status.HTTP_200_OK)
        self.assertEqual(impact.data['holiday_days'], 2)
        self.assertEqual(impact.data['attendance_events_on_holidays'], 1)
        self.assertEqual(impact.data['approved_leave_requests_overlapping'], 1)
        self.assertEqual(impact.data['pending_leave_requests_overlapping'], 1)
        self.assertEqual(impact.data['impacted_employees'], 1)

    def test_leave_endpoints_and_security_boundaries(self):
        leave_type = LeaveType.objects.create(org=self.org, name='Annual', default_allowance_days=20)
        LeaveBalance.objects.create(org=self.org, employee=self.employee_profile, leave_type=leave_type, year=2026, balance_days=Decimal('20'))

        self.auth_as(self.employee_user)
        types = self.client.get('/api/leave/types/')
        self.assertEqual(types.status_code, status.HTTP_200_OK)
        balances = self.client.get('/api/leave/balances/')
        self.assertEqual(balances.status_code, status.HTTP_200_OK)

        create = self.client.post(
            '/api/leave/requests/create/',
            {
                'leave_type_id': str(leave_type.id),
                'start_date': '2026-03-02',
                'end_date': '2026-03-03',
            },
            format='json',
        )
        self.assertEqual(create.status_code, status.HTTP_201_CREATED)
        req_id = create.data['id']

        own_detail = self.client.get(f'/api/leave/requests/{req_id}/')
        self.assertEqual(own_detail.status_code, status.HTTP_200_OK)

        # Other employee in same org cannot read this request
        self.auth_as(self.employee2_user)
        other_detail = self.client.get(f'/api/leave/requests/{req_id}/')
        self.assertEqual(other_detail.status_code, status.HTTP_403_FORBIDDEN)

        # Manager can read team member request
        self.auth_as(self.manager_user)
        mgr_detail = self.client.get(f'/api/leave/requests/{req_id}/')
        self.assertEqual(mgr_detail.status_code, status.HTTP_200_OK)

    def test_leave_request_list_scopes_for_manager_and_admin(self):
        leave_type = LeaveType.objects.create(org=self.org, name='Annual', default_allowance_days=20)

        manager_own_request = LeaveRequest.objects.create(
            org=self.org,
            employee=self.manager_profile,
            leave_type=leave_type,
            start_date=date(2026, 4, 1),
            end_date=date(2026, 4, 1),
            working_days=Decimal('1'),
            status=LeaveRequest.Status.PENDING,
        )
        direct_report_request = LeaveRequest.objects.create(
            org=self.org,
            employee=self.employee_profile,
            leave_type=leave_type,
            start_date=date(2026, 4, 2),
            end_date=date(2026, 4, 2),
            working_days=Decimal('1'),
            status=LeaveRequest.Status.PENDING,
            approver=self.manager_profile,
        )

        _, other_manager_profile = self._create_profile(
            email='other-manager@orga.com',
            first='OtherManager',
            role=EmployeeProfile.Role.MANAGER,
            manager=None,
            entity=self.main,
            is_staff=True,
        )
        _, other_report_profile = self._create_profile(
            email='other-report@orga.com',
            first='OtherReport',
            role=EmployeeProfile.Role.EMPLOYEE,
            manager=other_manager_profile,
            entity=self.sub,
        )
        other_team_request = LeaveRequest.objects.create(
            org=self.org,
            employee=other_report_profile,
            leave_type=leave_type,
            start_date=date(2026, 4, 3),
            end_date=date(2026, 4, 3),
            working_days=Decimal('1'),
            status=LeaveRequest.Status.PENDING,
            approver=other_manager_profile,
        )

        self.auth_as(self.manager_user)
        own_scope_response = self.client.get('/api/leave/requests/')
        self.assertEqual(own_scope_response.status_code, status.HTTP_200_OK)
        own_scope_payload = (
            own_scope_response.data['results']
            if isinstance(own_scope_response.data, dict) and 'results' in own_scope_response.data
            else own_scope_response.data
        )
        own_scope_ids = {item['id'] for item in own_scope_payload}
        self.assertIn(str(manager_own_request.id), own_scope_ids)
        self.assertNotIn(str(direct_report_request.id), own_scope_ids)
        self.assertNotIn(str(other_team_request.id), own_scope_ids)

        team_scope_response = self.client.get('/api/leave/requests/?scope=team')
        self.assertEqual(team_scope_response.status_code, status.HTTP_200_OK)
        team_scope_payload = (
            team_scope_response.data['results']
            if isinstance(team_scope_response.data, dict) and 'results' in team_scope_response.data
            else team_scope_response.data
        )
        team_scope_ids = {item['id'] for item in team_scope_payload}
        self.assertNotIn(str(manager_own_request.id), team_scope_ids)
        self.assertIn(str(direct_report_request.id), team_scope_ids)
        self.assertNotIn(str(other_team_request.id), team_scope_ids)

        self.auth_as(self.admin_user)
        admin_response = self.client.get('/api/leave/requests/')
        self.assertEqual(admin_response.status_code, status.HTTP_200_OK)
        admin_payload = (
            admin_response.data['results']
            if isinstance(admin_response.data, dict) and 'results' in admin_response.data
            else admin_response.data
        )
        admin_ids = {item['id'] for item in admin_payload}
        self.assertIn(str(manager_own_request.id), admin_ids)
        self.assertIn(str(direct_report_request.id), admin_ids)
        self.assertIn(str(other_team_request.id), admin_ids)

    def test_leave_insufficient_balance_at_approval_conflict(self):
        leave_type = LeaveType.objects.create(org=self.org, name='Annual', default_allowance_days=10)
        balance = LeaveBalance.objects.create(
            org=self.org,
            employee=self.employee_profile,
            leave_type=leave_type,
            year=2026,
            balance_days=Decimal('5'),
        )
        req = LeaveRequest.objects.create(
            org=self.org,
            employee=self.employee_profile,
            leave_type=leave_type,
            start_date=date(2026, 3, 2),
            end_date=date(2026, 3, 6),
            working_days=Decimal('5'),
            status=LeaveRequest.Status.PENDING,
            approver=self.manager_profile,
        )
        # Balance changed before approval
        balance.balance_days = Decimal('1')
        balance.save(update_fields=['balance_days'])

        self.auth_as(self.manager_user)
        response = self.client.post(f'/api/leave/requests/{req.id}/approve/')
        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(response.data.get('code'), 'INSUFFICIENT_BALANCE_AT_APPROVAL')
        req.refresh_from_db()
        self.assertEqual(req.status, LeaveRequest.Status.PENDING)

    def test_timesheet_reject_non_report_forbidden_and_bulk_for_employee_noop(self):
        week_start = get_week_start(date.today())
        ts = Timesheet.objects.create(org=self.org, employee=self.employee2_profile, week_start=week_start, status=Timesheet.Status.SUBMITTED)

        # Employee (not manager) calling bulk approve is forbidden.
        self.auth_as(self.employee_user)
        bulk = self.client.post('/api/timesheets/bulk-approve/', {'week_start': week_start.isoformat()}, format='json')
        self.assertEqual(bulk.status_code, status.HTTP_403_FORBIDDEN)

        # Manager M can reject direct report, but not outsider
        self.auth_as(self.manager_user)
        reject = self.client.post(f'/api/timesheets/{ts.id}/reject/', {'rejection_reason': 'fix'}, format='json')
        self.assertEqual(reject.status_code, status.HTTP_200_OK)

        outsider_ts = Timesheet.objects.create(
            org=self.org_b,
            employee=self.outsider_profile,
            week_start=week_start,
            status=Timesheet.Status.SUBMITTED,
        )
        not_found = self.client.post(f'/api/timesheets/{outsider_ts.id}/approve/')
        self.assertEqual(not_found.status_code, status.HTTP_404_NOT_FOUND)

    def test_manager_submitted_timesheet_list_returns_only_direct_reports(self):
        week_start = get_week_start(date.today())
        own_report_ts = Timesheet.objects.create(
            org=self.org,
            employee=self.employee_profile,
            week_start=week_start,
            status=Timesheet.Status.SUBMITTED,
        )

        other_manager_user, other_manager_profile = self._create_profile(
            email='othermanager@orga.com',
            first='OtherManager',
            role=EmployeeProfile.Role.MANAGER,
            manager=None,
            entity=self.main,
            is_staff=True,
        )
        other_employee_user, other_employee_profile = self._create_profile(
            email='otheremployee@orga.com',
            first='OtherEmployee',
            role=EmployeeProfile.Role.EMPLOYEE,
            manager=other_manager_profile,
            entity=self.sub,
        )
        other_report_ts = Timesheet.objects.create(
            org=self.org,
            employee=other_employee_profile,
            week_start=week_start,
            status=Timesheet.Status.SUBMITTED,
        )

        self.auth_as(self.manager_user)
        response = self.client.get(f'/api/timesheets/submitted/?week_start={week_start.isoformat()}')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        payload = response.data['results'] if isinstance(response.data, dict) and 'results' in response.data else response.data
        returned_ids = {item['id'] for item in payload}

        self.assertIn(str(own_report_ts.id), returned_ids)
        self.assertNotIn(str(other_report_ts.id), returned_ids)

    def test_exception_detail_and_resolve_security(self):
        event = AttendanceEvent.objects.create(
            org=self.org,
            employee=self.employee_profile,
            assignment=self.assignment,
            type=AttendanceEvent.Type.IN,
            device_id='dev1',
        )
        flag = ExceptionFlag.objects.create(
            org=self.org,
            employee=self.employee_profile,
            manager=self.manager_profile,
            severity=ExceptionFlag.Severity.HIGH,
            code='GPS_ISSUE',
            entity_type=ExceptionFlag.EntityType.ATTENDANCE_EVENT,
            entity_id=event.id,
            status=ExceptionFlag.Status.OPEN,
        )

        # Peer employee cannot read other's exception detail
        self.auth_as(self.employee2_user)
        detail_forbidden = self.client.get(f'/api/exceptions/{flag.id}/')
        self.assertEqual(detail_forbidden.status_code, status.HTTP_403_FORBIDDEN)

        # Peer employee cannot resolve
        resolve_forbidden = self.client.post(f'/api/exceptions/{flag.id}/resolve/', {'note': 'x'}, format='json')
        self.assertEqual(resolve_forbidden.status_code, status.HTTP_403_FORBIDDEN)

        # Manager can read and resolve
        self.auth_as(self.manager_user)
        detail_ok = self.client.get(f'/api/exceptions/{flag.id}/')
        self.assertEqual(detail_ok.status_code, status.HTTP_200_OK)
        resolve_ok = self.client.post(f'/api/exceptions/{flag.id}/resolve/', {'note': 'verified'}, format='json')
        self.assertEqual(resolve_ok.status_code, status.HTTP_200_OK)
        flag.refresh_from_db()
        self.assertEqual(flag.status, ExceptionFlag.Status.RESOLVED)

    def test_exception_api_maps_granular_codes_to_legacy_categories(self):
        event = AttendanceEvent.objects.create(
            org=self.org,
            employee=self.employee_profile,
            assignment=self.assignment,
            type=AttendanceEvent.Type.IN,
            device_id='dev1',
        )
        flag = ExceptionFlag.objects.create(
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

        list_response = self.client.get('/api/exceptions/?status=OPEN')
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        payload = (
            list_response.data['results']
            if isinstance(list_response.data, dict) and 'results' in list_response.data
            else list_response.data
        )
        item = next(entry for entry in payload if entry['id'] == str(flag.id))
        self.assertEqual(item['code'], 'GPS_ISSUE')
        self.assertEqual(item['raw_code'], 'GPS_MISSING')

        detail_response = self.client.get(f'/api/exceptions/{flag.id}/')
        self.assertEqual(detail_response.status_code, status.HTTP_200_OK)
        self.assertEqual(detail_response.data['code'], 'GPS_ISSUE')
        self.assertEqual(detail_response.data['raw_code'], 'GPS_MISSING')

    def test_manager_exception_list_excludes_cross_org_bad_manager_links(self):
        _, cross_profile = self._create_profile(
            email='cross-org-report@orgb.com',
            first='Cross',
            role=EmployeeProfile.Role.EMPLOYEE,
            manager=self.manager_profile,
            entity=self.main_b,
            org=self.org_b,
            department=self.dept_b,
        )
        cross_assignment = Assignment.objects.create(
            org=self.org_b,
            employee=cross_profile,
            legal_entity=self.main_b,
            client=self.client_b,
            project=self.project_b,
            policy=Assignment.Policy.CAPTURE_ONLY,
            is_active=True,
        )
        cross_event = AttendanceEvent.objects.create(
            org=self.org_b,
            employee=cross_profile,
            assignment=cross_assignment,
            type=AttendanceEvent.Type.IN,
            device_id='cross-dev',
        )
        cross_flag = ExceptionFlag.objects.create(
            org=self.org_b,
            employee=cross_profile,
            manager=self.manager_profile,
            severity=ExceptionFlag.Severity.MEDIUM,
            code='GPS_ISSUE',
            entity_type=ExceptionFlag.EntityType.ATTENDANCE_EVENT,
            entity_id=cross_event.id,
            status=ExceptionFlag.Status.OPEN,
        )

        self.auth_as(self.manager_user)
        response = self.client.get('/api/exceptions/?status=OPEN')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        payload = response.data['results'] if isinstance(response.data, dict) and 'results' in response.data else response.data
        returned_ids = {item['id'] for item in payload}
        self.assertNotIn(str(cross_flag.id), returned_ids)


class AutoCreateEmployeeProfileTests(APITestCase):
    """
    Test that Users automatically get EmployeeProfiles created via signal.

    The post_save signal on User ensures every new user gets an EmployeeProfile,
    eliminating the invalid state of "User without profile".
    """

    def test_user_creation_auto_creates_employee_profile(self):
        """
        When a User is created via .create_user(), an EmployeeProfile
        should be automatically created by the signal.
        """
        from django.contrib.auth import get_user_model

        User = get_user_model()

        # Create a User (without explicitly creating a profile)
        user = User.objects.create_user(
            email='auto_profile_test@test.com',
            first_name='Auto',
            last_name='Profile',
        )

        # Verify EmployeeProfile was automatically created by the signal
        self.assertIsNotNone(
            user.employee_profile,
            "User should have an EmployeeProfile instance auto-created by signal"
        )

    def test_creating_user_without_profile_is_impossible(self):
        """
        It should be impossible to have a User without an EmployeeProfile
        after normal User creation.

        This verifies the signal works for all user creation methods.
        """
        from django.contrib.auth import get_user_model
        from core.models import EmployeeProfile

        User = get_user_model()

        # Create multiple users via different methods
        user1 = User.objects.create_user(email='user1@test.com', first_name='User', last_name='One')
        user2 = User.objects.create_superuser(email='admin@test.com', first_name='Super', last_name='User', password='pass')

        # All should have profiles
        self.assertIsNotNone(user1.employee_profile, "Regular user should have auto-created profile")
        self.assertIsNotNone(user2.employee_profile, "Superuser should have auto-created profile")

        # Verify profiles are in the database
        self.assertEqual(EmployeeProfile.objects.filter(user=user1).count(), 1)
        self.assertEqual(EmployeeProfile.objects.filter(user=user2).count(), 1)


class EmployeeRequiredMixinTests(APITestCase):
    """
    Test EmployeeRequiredMixin to ensure DRF authentication happens
    before employee profile checks.

    Regression test for issue where dispatch() was overridden and accessed
    request.user before DRF authenticated, causing AnonymousUser and 403 errors.
    """

    @classmethod
    def setUpTestData(cls):
        """Set up data at class level to avoid ID conflicts."""
        cls.user_model = get_user_model()
        import uuid
        test_id = str(uuid.uuid4())[:8]

        # Create test data with unique IDs to avoid conflicts
        cls.org = Org.objects.create(name=f'Test Org {test_id}')
        cls.entity = LegalEntity.objects.create(org=cls.org, name=f'Main {test_id}', code=f'MAIN{test_id}')
        cls.dept = Department.objects.create(org=cls.org, legal_entity=cls.entity, name=f'Engineering {test_id}')

        # User WITH employee profile - use get_or_create to handle conflicts
        cls.user_with_profile, _ = cls.user_model.objects.get_or_create(
            email=f'with_profile_{test_id}@test.com',
            defaults={'first_name': 'Has', 'last_name': 'Profile'}
        )
        cls.profile, _ = EmployeeProfile.objects.get_or_create(
            user=cls.user_with_profile,
            defaults={
                'org': cls.org,
                'primary_legal_entity': cls.entity,
                'department': cls.dept,
                'role': EmployeeProfile.Role.EMPLOYEE,
            }
        )

        # User WITHOUT employee profile - ensure profile doesn't exist
        cls.user_without_profile, _ = cls.user_model.objects.get_or_create(
            email=f'no_profile_{test_id}@test.com',
            defaults={'first_name': 'No', 'last_name': 'Profile'}
        )
        # Explicitly delete any profile that might exist
        EmployeeProfile.objects.filter(user=cls.user_without_profile).delete()

    def setUp(self):
        """Create fresh tokens for each test."""
        # Delete any existing tokens first
        Token.objects.filter(user__in=[self.user_with_profile, self.user_without_profile]).delete()
        self.token_with_profile = Token.objects.create(user=self.user_with_profile)
        self.token_without_profile = Token.objects.create(user=self.user_without_profile)

    def test_employee_required_mixin_allows_authenticated_user_with_profile(self):
        """
        EmployeeRequiredMixin should allow access to authenticated users
        who have an EmployeeProfile.

        This test ensures the mixin correctly receives the authenticated user
        from DRF's authentication system (not AnonymousUser).
        """
        # Use the test client with credentials
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {self.token_with_profile.key}')
        response = self.client.get('/api/timesheets/current/')

        # Should succeed (200), not 403 Forbidden
        self.assertEqual(response.status_code, status.HTTP_200_OK,
                        f"Expected 200, got {response.status_code}. Response: {response.data}")

    def test_employee_required_mixin_denies_user_without_profile(self):
        """
        EmployeeRequiredMixin should deny access (403) to authenticated
        users who do NOT have an EmployeeProfile.
        """
        # Ensure user really has no profile
        EmployeeProfile.objects.filter(user=self.user_without_profile).delete()
        self.assertFalse(EmployeeProfile.objects.filter(user=self.user_without_profile).exists())

        # Use the test client with credentials
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {self.token_without_profile.key}')
        response = self.client.get('/api/timesheets/current/')

        # Should return 403
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn('Employee profile', str(response.data))

    def test_employee_required_mixin_full_request_cycle(self):
        """
        Test the full request cycle through APITestCase to ensure
        DRF authentication → EmployeeRequiredMixin flow works end-to-end.
        """
        # User with profile should succeed
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {self.token_with_profile.key}')
        response = self.client.get('/api/timesheets/current/')
        self.assertEqual(response.status_code, status.HTTP_200_OK,
                        f"Expected 200 for user with profile, got {response.status_code}. Response: {response.data}")

        # User without profile should get 403
        self.client.credentials(HTTP_AUTHORIZATION=f'Token {self.token_without_profile.key}')
        response = self.client.get('/api/timesheets/current/')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN,
                        f"Expected 403 for user without profile, got {response.status_code}. Response: {response.data}")
        self.assertIn('Employee profile', str(response.data))
