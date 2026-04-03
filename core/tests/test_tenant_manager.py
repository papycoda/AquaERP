"""
Tests for TenantManager - automatic tenant-scoped queries.

TDD Approach: These tests are written BEFORE the implementation exists.
Run them first to verify they fail correctly, then implement core/managers.py.
"""
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.test import TestCase

from core.models import Department, LegalEntity, Org


class TenantManagerTests(TestCase):
    """Test TenantManager automatic org filtering behavior."""

    def setUp(self):
        """Set up test data with two orgs to verify isolation."""
        self.user_model = get_user_model()

        # Create two separate organizations
        self.org_a = Org.objects.create(name='Org A')
        self.org_b = Org.objects.create(name='Org B')

        # Create legal entities and departments for each org
        self.entity_a = LegalEntity.objects.create(org=self.org_a, name='Entity A', code='ENTA')
        self.entity_b = LegalEntity.objects.create(org=self.org_b, name='Entity B', code='ENTB')

        self.dept_a = Department.objects.create(org=self.org_a, legal_entity=self.entity_a, name='Dept A')
        self.dept_b = Department.objects.create(org=self.org_b, legal_entity=self.entity_b, name='Dept B')

    def test_manager_filters_by_org_when_context_is_set(self):
        """
        RED: Verify TenantManager filters by org_id when tenant context is set.
        When org_a context is set, only org_a departments should be visible.
        This will fail because TenantManager doesn't exist yet.
        """
        from core.context import set_current_org_id
        from core.managers import TenantManager

        # Set context to org_a
        set_current_org_id(self.org_a.id)

        # Query should only return dept_a
        departments = Department.objects.all()
        dept_ids = {d.id for d in departments}

        self.assertEqual(len(departments), 1, "Should only see departments for current org")
        self.assertIn(self.dept_a.id, dept_ids, "Should see org_a department")
        self.assertNotIn(self.dept_b.id, dept_ids, "Should NOT see org_b department")

    def test_manager_returns_all_when_no_context_is_set(self):
        """
        RED: Verify TenantManager returns all records when no tenant context is set.
        This allows admin operations and migrations to work without filtering.
        This will fail because TenantManager doesn't exist yet.
        """
        from core.context import clear_tenant_context
        from core.managers import TenantManager

        # Clear any existing context
        clear_tenant_context()

        # Query should return both departments
        departments = Department.objects.all()

        self.assertEqual(len(departments), 2, "Should see all departments when no context is set")

    def test_manager_filters_by_specific_org(self):
        """
        RED: Verify TenantManager correctly filters to the specified org.
        Switching from org_a to org_b should change the visible results.
        This will fail because TenantManager doesn't exist yet.
        """
        from core.context import clear_tenant_context, set_current_org_id

        # First query with org_a context
        set_current_org_id(self.org_a.id)
        depts_a = list(Department.objects.all())
        self.assertEqual(len(depts_a), 1, "Should see only org_a departments")
        self.assertEqual(depts_a[0].id, self.dept_a.id)

        # Switch to org_b context
        clear_tenant_context()
        set_current_org_id(self.org_b.id)
        depts_b = list(Department.objects.all())
        self.assertEqual(len(depts_b), 1, "Should see only org_b departments")
        self.assertEqual(depts_b[0].id, self.dept_b.id)

    def test_manager_works_with_filter(self):
        """
        RED: Verify TenantManager works correctly when combined with additional filters.
        This will fail because TenantManager doesn't exist yet.
        """
        from core.context import set_current_org_id

        set_current_org_id(self.org_a.id)

        # Create another department in org_a
        dept_a2 = Department.objects.create(
            org=self.org_a,
            legal_entity=self.entity_a,
            name='Dept A2'
        )

        # Filter by name should work in addition to org filtering
        departments = Department.objects.filter(name='Dept A2')
        self.assertEqual(len(departments), 1, "Should find the matching department")
        self.assertEqual(departments.first().id, dept_a2.id)

    def test_manager_has_org_field_detection(self):
        """
        RED: Verify TenantManager._has_org_field correctly detects org field.
        Models with 'org' field should be filtered; models without should not.
        This will fail because TenantManager doesn't exist yet.
        """
        from core.managers import TenantManager

        # Department has org field
        dept_manager = Department.objects
        self.assertTrue(
            dept_manager._has_org_field(),
            "Department should have org field"
        )

    def test_manager_respects_additional_query_methods(self):
        """
        RED: Verify TenantManager doesn't break standard QuerySet methods.
        Methods like count(), get(), first(), exclude() should still work.
        This will fail because TenantManager doesn't exist yet.
        """
        from core.context import set_current_org_id

        set_current_org_id(self.org_a.id)

        # count() should work
        count = Department.objects.count()
        self.assertEqual(count, 1, "count() should work with TenantManager")

        # first() should work
        first = Department.objects.first()
        self.assertIsNotNone(first, "first() should work with TenantManager")
        self.assertEqual(first.id, self.dept_a.id)

        # filter() + exclude() should work
        results = Department.objects.filter(name='Dept A').exclude(name='Dept B')
        self.assertEqual(len(results), 1, "filter() + exclude() should work")
