"""
Tests for TenantMiddleware - automatic tenant context management.

TDD Approach: These tests are written BEFORE the middleware implementation exists.
Run them first to verify they fail correctly, then implement core/middleware.py.
"""
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.db.models.signals import post_save
from django.test import RequestFactory, TestCase

from core.models import Department, EmployeeProfile, LegalEntity, Org
from core.signals import provision_employee_profile


class TenantMiddlewareTests(TestCase):
    """Test TenantMiddleware request processing behavior."""

    @classmethod
    def setUpTestData(cls):
        """
        Set up test data with users and organizations.
        This runs once for the entire test class.
        """
        from core.context import clear_tenant_context

        # Disconnect the auto-provision signal to avoid duplicate profile creation
        post_save.disconnect(provision_employee_profile, sender=get_user_model())

        # Clear tenant context first
        clear_tenant_context()

        cls.user_model = get_user_model()

        # Create two organizations using Org.objects (no tenant filtering on Org)
        cls.org_a = Org.objects.create(name='Org A')
        cls.org_b = Org.objects.create(name='Org B')

        # Create legal entities and departments using all_objects to bypass tenant filtering
        cls.entity_a = LegalEntity.all_objects.create(org=cls.org_a, name='Entity A', code='ENTA')
        cls.entity_b = LegalEntity.all_objects.create(org=cls.org_b, name='Entity B', code='ENTB')

        cls.dept_a = Department.all_objects.create(org=cls.org_a, legal_entity=cls.entity_a, name='Dept A')
        cls.dept_b = Department.all_objects.create(org=cls.org_b, legal_entity=cls.entity_b, name='Dept B')

    @classmethod
    def tearDownClass(cls):
        """Reconnect the signal after tests."""
        post_save.connect(provision_employee_profile, sender=get_user_model())
        super().tearDownClass()

    def setUp(self):
        """Set up for each test - clear context and get fresh instances."""
        from core.context import clear_tenant_context

        # Clear tenant context before each test
        clear_tenant_context()

        self.factory = RequestFactory()
        self.user_model = get_user_model()

        # Refresh orgs from database for each test
        self.org_a = Org.objects.get(id=self.org_a.id)
        self.org_b = Org.objects.get(id=self.org_b.id)

        # Create users without profiles (signal is disconnected)
        self.user_a = self.user_model.objects.create_user(
            email='usera@example.com',
            password='Pass123!',
            first_name='User',
            last_name='A',
        )
        # Create profile directly for user_a
        self.profile_a = EmployeeProfile.all_objects.create(
            user=self.user_a,
            org=self.org_a,
            primary_legal_entity=self.entity_a,
            department=self.dept_a,
            role=EmployeeProfile.Role.EMPLOYEE,
            is_active=True,
        )

        self.user_b = self.user_model.objects.create_user(
            email='userb@example.com',
            password='Pass123!',
            first_name='User',
            last_name='B',
        )
        # Create profile directly for user_b
        self.profile_b = EmployeeProfile.all_objects.create(
            user=self.user_b,
            org=self.org_b,
            primary_legal_entity=self.entity_b,
            department=self.dept_b,
            role=EmployeeProfile.Role.EMPLOYEE,
            is_active=True,
        )

        # Create superuser for admin access
        self.superuser = self.user_model.objects.create_superuser(
            email='admin@example.com',
            password='Admin123!',
            first_name='Super',
            last_name='User',
        )

    def _get_response_mock(self, request):
        """Mock get_response callback for middleware."""
        from django.http import HttpResponse
        return HttpResponse('OK')

    def test_middleware_sets_org_id_for_authenticated_user(self):
        """
        RED: Verify middleware sets org_id in context for authenticated users.
        After processing request, get_current_org_id should return user's org.
        This will fail because middleware doesn't exist yet.
        """
        from core.context import get_current_org_id
        from core.middleware import TenantMiddleware

        middleware = TenantMiddleware(self._get_response_mock)
        request = self.factory.get('/api/some-endpoint/')
        request.user = self.user_a

        middleware.process_request(request)

        self.assertEqual(get_current_org_id(), self.org_a.id)

    def test_middleware_skips_unauthenticated_user(self):
        """
        RED: Verify middleware doesn't set org_id for unauthenticated users.
        This will fail because middleware doesn't exist yet.
        """
        from core.context import get_current_org_id, set_current_org_id
        from core.middleware import TenantMiddleware

        middleware = TenantMiddleware(self._get_response_mock)
        request = self.factory.get('/api/some-endpoint/')

        # Simulate anonymous user
        class AnonymousUser:
            is_authenticated = False

        request.user = AnonymousUser()

        # Pre-set an org_id
        set_current_org_id(self.org_a.id)

        middleware.process_request(request)

        # Should be cleared even if not set (middleware clears first)
        self.assertIsNone(get_current_org_id())

    def test_middleware_clears_context_on_response(self):
        """
        RED: Verify middleware clears tenant context after response.
        This prevents context leaking between requests.
        This will fail because middleware doesn't exist yet.
        """
        from core.context import get_current_org_id, set_current_org_id
        from core.middleware import TenantMiddleware

        middleware = TenantMiddleware(self._get_response_mock)
        request = self.factory.get('/api/some-endpoint/')
        request.user = self.user_a

        # Set context via middleware
        middleware.process_request(request)
        self.assertEqual(get_current_org_id(), self.org_a.id)

        # Clear via response
        response = middleware.process_response(request, self._get_response_mock(request))
        self.assertIsNone(get_current_org_id())

    def test_middleware_skips_admin_paths(self):
        """
        RED: Verify middleware skips tenant resolution for admin paths.
        Admin should see all data, not filtered by tenant.
        This will fail because middleware doesn't exist yet.
        """
        from core.context import get_current_org_id, set_current_org_id
        from core.middleware import TenantMiddleware

        middleware = TenantMiddleware(self._get_response_mock)

        # Test admin path
        request = self.factory.get('/admin/')
        request.user = self.superuser

        set_current_org_id(self.org_a.id)
        middleware.process_request(request)

        # Context should be None for admin paths (middleware clears it)
        self.assertIsNone(get_current_org_id())

    def test_middleware_skips_schema_paths(self):
        """
        RED: Verify middleware skips tenant resolution for API schema paths.
        Schema endpoints should work without tenant context.
        This will fail because middleware doesn't exist yet.
        """
        from core.context import get_current_org_id
        from core.middleware import TenantMiddleware

        middleware = TenantMiddleware(self._get_response_mock)

        schema_paths = ['/api/schema/', '/api/docs/']
        for path in schema_paths:
            request = self.factory.get(path)
            request.user = self.user_a

            middleware.process_request(request)

            self.assertIsNone(get_current_org_id(), f"Should skip {path}")

    def test_middleware_clears_on_every_request(self):
        """
        RED: Verify middleware clears previous context before setting new one.
        This prevents context from a previous request leaking into current one.
        This will fail because middleware doesn't exist yet.
        """
        from core.context import get_current_org_id, set_current_org_id
        from core.middleware import TenantMiddleware

        middleware = TenantMiddleware(self._get_response_mock)

        # Simulate previous request's context
        set_current_org_id(self.org_b.id)

        # New request with different user
        request = self.factory.get('/api/some-endpoint/')
        request.user = self.user_a

        middleware.process_request(request)

        # Should be org_a, not org_b
        self.assertEqual(get_current_org_id(), self.org_a.id)
