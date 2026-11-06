from datetime import datetime, timedelta

from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from attendance.models import AttendanceEvent
from core.models import Assignment, Client, ClientSite, Department, EmployeeProfile, LegalEntity, Org, Project, User
from leave.models import LeaveRequest, LeaveType
from timesheets.models import Timesheet


class ManagerTeamStatusPerformanceTests(APITestCase):
    def setUp(self):
        self.org = Org.objects.create(name='Org A')
        self.entity = LegalEntity.objects.create(org=self.org, name='Entity A', code='ENTA')
        self.department = Department.objects.create(
            org=self.org,
            legal_entity=self.entity,
            name='Operations',
        )
        self.client_obj = Client.objects.create(org=self.org, name='Client A')
        self.project = Project.objects.create(org=self.org, client=self.client_obj, name='Project A')
        self.site = ClientSite.objects.create(org=self.org, client=self.client_obj, name='Site A')
        self.leave_type = LeaveType.objects.create(
            org=self.org,
            name='Annual',
            default_allowance_days=20,
        )

        self.manager_user, self.manager = self._create_profile(
            'manager@example.com',
            'Mina',
            'Manager',
            EmployeeProfile.Role.MANAGER,
        )

        self.target_date = timezone.now().date()
        self.week_start = self.target_date - timedelta(days=self.target_date.weekday())

        for index in range(10):
            _, employee = self._create_profile(
                f'employee{index}@example.com',
                f'Emp{index}',
                'Worker',
                EmployeeProfile.Role.EMPLOYEE,
                manager=self.manager,
            )
            assignment = Assignment.objects.create(
                org=self.org,
                employee=employee,
                legal_entity=self.entity,
                client=self.client_obj,
                project=self.project,
                site=self.site,
                is_active=True,
            )
            self._create_attendance_pair(employee, assignment, 8 + (index % 2), 16)
            if index % 3 == 0:
                LeaveRequest.objects.create(
                    org=self.org,
                    employee=employee,
                    leave_type=self.leave_type,
                    start_date=self.target_date,
                    end_date=self.target_date,
                    working_days=1,
                    status=LeaveRequest.Status.PENDING,
                )
            if index % 4 == 0:
                Timesheet.objects.create(
                    org=self.org,
                    employee=employee,
                    week_start=self.week_start,
                    status=Timesheet.Status.DRAFT,
                )

    def _create_profile(self, email, first_name, last_name, role, manager=None):
        user = User.objects.create_user(
            email=email,
            password='StrongPass123!',
            first_name=first_name,
            last_name=last_name,
        )
        profile = EmployeeProfile.objects.get(user=user)
        profile.org = self.org
        profile.primary_legal_entity = self.entity
        profile.department = self.department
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

    def _create_attendance_pair(self, employee, assignment, start_hour, end_hour):
        start = timezone.make_aware(datetime.combine(self.target_date, datetime.min.time()))
        AttendanceEvent.objects.create(
            org=self.org,
            employee=employee,
            assignment=assignment,
            type=AttendanceEvent.Type.IN,
            server_ts=start + timedelta(hours=start_hour),
            device_id='test-device',
        )
        AttendanceEvent.objects.create(
            org=self.org,
            employee=employee,
            assignment=assignment,
            type=AttendanceEvent.Type.OUT,
            server_ts=start + timedelta(hours=end_hour),
            device_id='test-device',
        )

    def test_team_status_query_count_is_constant_for_multiple_reports(self):
        self.client.force_authenticate(user=self.manager_user)

        with CaptureQueriesContext(connection) as ctx:
            response = self.client.get(f'/api/manager/team/status/?date={self.target_date}')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data['team_members']), 10)
        self.assertLessEqual(len(ctx), 10)
