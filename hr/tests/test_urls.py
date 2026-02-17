"""Tests for hr URL routing."""
from uuid import UUID
from django.test import TestCase
from django.urls import reverse, resolve
from hr.views import HRAssignmentListView, HRAssignmentDetailView, HREndAssignmentView


class HRUrlsTests(TestCase):
    """Test URL routing for HR module."""

    def test_hr_assignments_list_url_resolves(self):
        """Test that hr_assignments_list URL name resolves correctly."""
        url = reverse('hr_assignments_list')
        self.assertEqual(url, '/api/hr/assignments/')

    def test_hr_assignments_list_url_resolves_to_view(self):
        """Test that the URL resolves to the correct view."""
        url = '/api/hr/assignments/'
        resolved = resolve(url)
        self.assertEqual(resolved.func.view_class, HRAssignmentListView)

    def test_hr_assignments_detail_url_resolves(self):
        """Test that URL pattern accepts UUID."""
        url = '/api/hr/assignments/123e4567-e89b-12d3-a456-426614174000/'
        resolved = resolve(url)
        self.assertEqual(resolved.func.view_class, HRAssignmentDetailView)
        self.assertEqual(resolved.kwargs['id'], UUID('123e4567-e89b-12d3-a456-426614174000'))

    def test_hr_assignments_detail_url_not_404(self):
        """Test that URL pattern accepts UUID and does not return 404."""
        url = '/api/hr/assignments/123e4567-e89b-12d3-a456-426614174000/'
        response = self.client.get(url)
        # Should not be 404 (might be 401 or 403 depending on auth)
        self.assertNotEqual(response.status_code, 404)

    def test_hr_assignments_end_url_resolves(self):
        """Test that end assignment URL resolves correctly."""
        url = '/api/hr/assignments/123e4567-e89b-12d3-a456-426614174000/end/'
        resolved = resolve(url)
        self.assertEqual(resolved.func.view_class, HREndAssignmentView)
        self.assertEqual(resolved.kwargs['id'], UUID('123e4567-e89b-12d3-a456-426614174000'))

    def test_hr_assignments_end_url_not_404(self):
        """Test that end assignment URL does not return 404."""
        url = '/api/hr/assignments/123e4567-e89b-12d3-a456-426614174000/end/'
        response = self.client.post(url)
        self.assertNotEqual(response.status_code, 404)

    def test_hr_people_list_url_resolves(self):
        """Test that hr_people_list URL name resolves correctly."""
        url = reverse('hr_people_list')
        self.assertEqual(url, '/api/hr/people/')

    def test_hr_people_detail_url_resolves(self):
        """Test that hr_people_detail URL pattern accepts UUID."""
        url = '/api/hr/people/123e4567-e89b-12d3-a456-426614174000/'
        resolved = resolve(url)
        self.assertEqual(resolved.kwargs['id'], UUID('123e4567-e89b-12d3-a456-426614174000'))

    def test_hr_leave_types_list_url_resolves(self):
        """Test that hr_leave_types_list URL name resolves correctly."""
        url = reverse('hr_leave_types_list')
        self.assertEqual(url, '/api/hr/leave/types/')

    def test_hr_leave_balances_list_url_resolves(self):
        """Test that hr_leave_balances_list URL name resolves correctly."""
        url = reverse('hr_leave_balances_list')
        self.assertEqual(url, '/api/hr/leave/balances/')

    def test_hr_leave_requests_list_url_resolves(self):
        """Test that hr_leave_requests_list URL name resolves correctly."""
        url = reverse('hr_leave_requests_list')
        self.assertEqual(url, '/api/hr/leave/requests/')

    def test_hr_leave_balance_adjust_url_resolves(self):
        """Test that hr_leave_balance_adjust URL pattern accepts UUID."""
        url = '/api/hr/leave/balances/123e4567-e89b-12d3-a456-426614174000/adjust/'
        resolved = resolve(url)
        self.assertEqual(resolved.kwargs['id'], UUID('123e4567-e89b-12d3-a456-426614174000'))
