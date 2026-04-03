"""
Tests for SuperuserAdminSite - admin interface locked to superusers only.

TDD Approach: These tests verify that only superusers can access /admin/.
"""
from django.contrib.admin import site as default_admin_site
from django.contrib.auth import get_user_model
from django.test import TestCase, RequestFactory, Client
from django.urls import reverse
from rest_framework import status

from core.admin import admin_site


class AdminSecurityTests(TestCase):
    """Test SuperuserAdminSite restricts access to superusers only."""

    @classmethod
    def setUpTestData(cls):
        cls.user_model = get_user_model()
        cls.factory = RequestFactory()

        # Create test users
        cls.superuser = cls.user_model.objects.create_superuser(
            email='admin@example.com',
            password='Admin123!',
            first_name='Super',
            last_name='User',
        )

        cls.regular_user = cls.user_model.objects.create_user(
            email='user@example.com',
            password='User123!',
            first_name='Regular',
            last_name='User',
        )

        cls.staff_user = cls.user_model.objects.create_user(
            email='staff@example.com',
            password='Staff123!',
            first_name='Staff',
            last_name='User',
            is_staff=True,
        )

    def test_superuser_has_permission_to_custom_admin_site(self):
        """RED: Verify superuser has permission to access SuperuserAdminSite."""
        request = self.factory.get('/admin/')
        request.user = self.superuser
        self.assertTrue(admin_site.has_permission(request))

    def test_regular_user_does_not_have_permission(self):
        """RED: Verify regular user (non-staff) does not have permission."""
        request = self.factory.get('/admin/')
        request.user = self.regular_user
        self.assertFalse(admin_site.has_permission(request))

    def test_staff_user_does_not_have_permission(self):
        """RED: Verify staff user (non-superuser) does not have permission."""
        request = self.factory.get('/admin/')
        request.user = self.staff_user
        self.assertFalse(admin_site.has_permission(request))

    def test_custom_admin_site_name(self):
        """RED: Verify custom admin site has a distinct name."""
        self.assertEqual(admin_site.name, 'Superuser Admin')

    def test_models_registered_with_custom_admin_site(self):
        """RED: Verify core models are registered with custom admin site."""
        from core.models import Org, User, EmployeeProfile

        # Check models are registered with custom admin_site
        self.assertIn(Org, admin_site._registry)
        self.assertIn(User, admin_site._registry)
        self.assertIn(EmployeeProfile, admin_site._registry)

    def test_models_not_registered_with_default_admin_site(self):
        """RED: Verify core models are NOT registered with default admin site."""
        from core.models import (
            Assignment,
            Client,
            ClientSite,
            Department,
            EmployeeProfile,
            LegalEntity,
            Org,
            Project,
            Task,
            User,
        )

        core_models = [
            Org,
            LegalEntity,
            Department,
            User,
            EmployeeProfile,
            Client,
            Project,
            Task,
            ClientSite,
            Assignment,
        ]

        for model in core_models:
            self.assertNotIn(model, default_admin_site._registry)


class AdminSecurityIntegrationTests(TestCase):
    """Integration tests for admin URL access control."""

    @classmethod
    def setUpTestData(cls):
        cls.user_model = get_user_model()

        cls.superuser = cls.user_model.objects.create_superuser(
            email='admin@example.com',
            password='Admin123!',
            first_name='Super',
            last_name='User',
        )

        cls.staff_user = cls.user_model.objects.create_user(
            email='staff@example.com',
            password='Staff123!',
            first_name='Staff',
            last_name='User',
            is_staff=True,
        )

    def test_admin_url_redirects_non_superuser_to_login(self):
        """RED: Non-superuser staff user is redirected to login when accessing /admin/."""
        client = Client()
        client.force_login(self.staff_user)
        response = client.get('/admin/')
        # Should redirect to login page
        self.assertEqual(response.status_code, status.HTTP_302_FOUND)
        self.assertIn('/login/', response.url)

    def test_admin_url_accessible_to_superuser(self):
        """RED: Superuser can access /admin/ and gets the admin index page."""
        client = Client()
        client.force_login(self.superuser)
        response = client.get('/admin/')
        # Should get the admin index page
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn(b'Site administration', response.content)
