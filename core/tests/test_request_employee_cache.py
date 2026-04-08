from django.contrib.auth import get_user_model
from django.test import RequestFactory, TestCase
from django.test.utils import CaptureQueriesContext
from django.db import connection

from core.models import Department, EmployeeProfile, LegalEntity, Org
from core.permissions import get_request_employee


class RequestEmployeeCacheTests(TestCase):
    def setUp(self):
        self.factory = RequestFactory()
        self.user_model = get_user_model()
        self.org = Org.objects.create(name='Org A')
        self.entity = LegalEntity.objects.create(org=self.org, name='Entity A', code='ENT-A')
        self.department = Department.objects.create(
            org=self.org,
            legal_entity=self.entity,
            name='Operations',
        )
        self.user = self.user_model.objects.create_user(
            email='employee@example.com',
            password='StrongPass123!',
            first_name='Amina',
            last_name='Yusuf',
        )
        self.profile = EmployeeProfile.objects.get(user=self.user)
        self.profile.org = self.org
        self.profile.primary_legal_entity = self.entity
        self.profile.department = self.department
        self.profile.role = EmployeeProfile.Role.EMPLOYEE
        self.profile.save(
            update_fields=[
                'org',
                'primary_legal_entity',
                'department',
                'role',
                'updated_at',
            ]
        )

    def test_get_request_employee_reuses_cached_profile(self):
        request = self.factory.get('/api/leave/balances/')
        request.user = self.user

        with CaptureQueriesContext(connection) as ctx:
            first = get_request_employee(request)
            second = get_request_employee(request)

        self.assertEqual(first.id, self.profile.id)
        self.assertEqual(second.id, self.profile.id)
        self.assertEqual(len(ctx), 1)
        self.assertEqual(getattr(request, 'employee').id, self.profile.id)
        self.assertEqual(getattr(request, 'org').id, self.org.id)
