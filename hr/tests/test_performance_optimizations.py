from datetime import date
from decimal import Decimal

from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework import status
from rest_framework.test import APITestCase

from core.models import Department, EmployeeProfile, LegalEntity, Org, User
from leave.models import LeaveBalance, LeaveRequest, LeaveType


class LeaveBalanceOptimizationTests(APITestCase):
    def setUp(self):
        self.org = Org.objects.create(name='Org A')
        self.entity = LegalEntity.objects.create(org=self.org, name='Entity A', code='ENT-A')
        self.department = Department.objects.create(
            org=self.org,
            legal_entity=self.entity,
            name='Operations',
        )
        self.admin_user, self.admin = self._create_profile(
            'admin@example.com',
            'Ada',
            'Admin',
            EmployeeProfile.Role.ADMIN,
        )
        self.employee_user, self.employee = self._create_profile(
            'employee@example.com',
            'Amina',
            'Employee',
            EmployeeProfile.Role.EMPLOYEE,
        )

        self.leave_types = []
        for index in range(5):
            leave_type = LeaveType.objects.create(
                org=self.org,
                name=f'Leave {index + 1}',
                default_allowance_days=20,
            )
            self.leave_types.append(leave_type)
            LeaveBalance.objects.create(
                org=self.org,
                employee=self.employee,
                leave_type=leave_type,
                year=2026,
                balance_days=Decimal('20.00'),
            )
            LeaveRequest.objects.create(
                org=self.org,
                employee=self.employee,
                leave_type=leave_type,
                start_date=date(2026, 1, index + 1),
                end_date=date(2026, 1, index + 1),
                working_days=Decimal('2.00'),
                status=LeaveRequest.Status.APPROVED,
                approver=self.admin,
            )
            LeaveRequest.objects.create(
                org=self.org,
                employee=self.employee,
                leave_type=leave_type,
                start_date=date(2026, 2, index + 1),
                end_date=date(2026, 2, index + 1),
                working_days=Decimal('1.00'),
                status=LeaveRequest.Status.PENDING,
                approver=self.admin,
            )

    def _create_profile(self, email, first_name, last_name, role):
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
        profile.role = role
        profile.is_active = True
        profile.save(
            update_fields=[
                'org',
                'primary_legal_entity',
                'department',
                'role',
                'is_active',
                'updated_at',
            ]
        )
        return user, profile

    def test_employee_leave_balances_stay_within_query_budget(self):
        self.client.force_authenticate(user=self.employee_user)

        with CaptureQueriesContext(connection) as ctx:
            response = self.client.get('/api/leave/balances/')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertLessEqual(len(ctx), 6)
        self.assertEqual(len(response.data), 5)
        first_balance = response.data[0]
        self.assertEqual(first_balance['used_days'], 2.0)
        self.assertEqual(first_balance['pending_days'], 1.0)

    def test_hr_leave_balances_stay_within_query_budget(self):
        self.client.force_authenticate(user=self.admin_user)

        with CaptureQueriesContext(connection) as ctx:
            response = self.client.get('/api/hr/leave/balances/?year=2026')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertLessEqual(len(ctx), 7)
        payload = response.data['results'] if 'results' in response.data else response.data
        self.assertEqual(len(payload), 5)
        first_balance = payload[0]
        self.assertEqual(Decimal(first_balance['used']), Decimal('2.00'))
        self.assertEqual(Decimal(first_balance['pending']), Decimal('1.00'))
        self.assertEqual(Decimal(first_balance['available']), Decimal('17.00'))
