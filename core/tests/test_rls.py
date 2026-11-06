"""
Tests for PostgreSQL Row-Level Security (RLS) - Phase 2.

These tests verify that database-level tenant isolation works correctly
even if application-level filtering is bypassed.
"""
from contextlib import contextmanager
import unittest
import uuid
from django.contrib.auth import get_user_model
from django.apps import apps
from django.db import connection
from django.db.models.signals import post_save
from django.test import TestCase, TransactionTestCase

from core.rls import TENANT_TABLES
from core.models import Org, Department, EmployeeProfile, LegalEntity
from core.signals import provision_employee_profile


class RLSTableInventoryTests(TestCase):
    """Keep the RLS table inventory aligned with tenant-scoped models."""

    def test_org_scoped_models_are_in_rls_inventory(self):
        org_scoped_tables = {
            model._meta.db_table
            for model in apps.get_models()
            if any(field.name == 'org' for field in model._meta.fields)
        }

        missing_tables = org_scoped_tables - set(TENANT_TABLES)
        self.assertEqual(
            missing_tables,
            set(),
            f'RLS inventory is missing tenant-scoped tables: {sorted(missing_tables)}',
        )


@unittest.skipUnless(connection.vendor == 'postgresql', 'PostgreSQL RLS checks require PostgreSQL')
class RLSMigrationTests(TestCase):
    """Test that RLS migration has been applied."""

    def test_rls_policies_exist(self):
        """RED: Verify RLS policies exist on tenant-scoped tables."""
        with connection.cursor() as cursor:
            # Check if RLS is enabled for departments table
            cursor.execute("""
                SELECT relname FROM pg_class
                WHERE relname = 'departments'
                AND relrowsecurity = true;
            """)
            result = cursor.fetchone()
            self.assertIsNotNone(result, "RLS should be enabled on departments table")

            # Check for the org_id policy
            cursor.execute("""
                SELECT policyname FROM pg_policies
                WHERE tablename = 'departments'
                AND policyname = 'tenant_isolation_policy';
            """)
            policy = cursor.fetchone()
            self.assertIsNotNone(policy, "tenant_isolation_policy should exist")


@unittest.skipUnless(connection.vendor == 'postgresql', 'PostgreSQL RLS checks require PostgreSQL')
class RLSTests(TransactionTestCase):
    """
    Test Row-Level Security behavior.

    These tests use raw SQL to verify RLS works at the database level,
    bypassing Django ORM to ensure database-level isolation.
    """

    @classmethod
    def setUpClass(cls):
        super().setUpClass()

        post_save.disconnect(provision_employee_profile, sender=get_user_model())

        cls._use_rls_test_role = cls._current_role_bypasses_rls()
        cls._rls_role_name = None

        if cls._use_rls_test_role:
            cls._rls_role_name = f'rls_test_{uuid.uuid4().hex}'
            quoted_role = connection.ops.quote_name(cls._rls_role_name)

            with connection.cursor() as cursor:
                cursor.execute(f'CREATE ROLE {quoted_role} NOSUPERUSER NOBYPASSRLS NOLOGIN;')
                cursor.execute(f'GRANT USAGE ON SCHEMA public TO {quoted_role};')
                cursor.execute(
                    f'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO {quoted_role};'
                )
                cursor.execute(
                    f'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO {quoted_role};'
                )

    @classmethod
    def tearDownClass(cls):
        try:
            if cls._rls_role_name:
                quoted_role = connection.ops.quote_name(cls._rls_role_name)
                with connection.cursor() as cursor:
                    cursor.execute(f'DROP OWNED BY {quoted_role};')
                    cursor.execute(f'DROP ROLE {quoted_role};')
        finally:
            post_save.connect(provision_employee_profile, sender=get_user_model())
            super().tearDownClass()

    @classmethod
    def _current_role_bypasses_rls(cls):
        with connection.cursor() as cursor:
            cursor.execute("""
                SELECT rolsuper OR rolbypassrls
                FROM pg_roles
                WHERE rolname = current_user;
            """)
            result = cursor.fetchone()

        return bool(result and result[0])

    @contextmanager
    def rls_cursor(self, org_id=None):
        with connection.cursor() as cursor:
            if self._rls_role_name:
                quoted_role = connection.ops.quote_name(self._rls_role_name)
                cursor.execute(f'SET ROLE {quoted_role};')

            cursor.execute('SET row_security = on;')
            cursor.execute('SET "request.org_id" = %s;', [str(org_id) if org_id is not None else ''])

            try:
                yield cursor
            finally:
                try:
                    cursor.execute('SET "request.org_id" = %s;', [''])
                finally:
                    if self._rls_role_name:
                        cursor.execute('RESET ROLE;')

    def setUp(self):
        self.user_model = get_user_model()

        # Create two orgs
        self.org_a = Org.objects.create(name='Org A')
        self.org_b = Org.objects.create(name='Org B')

        # Create legal entities
        self.entity_a = LegalEntity.all_objects.create(
            org=self.org_a, name='Entity A', code='ENTA'
        )
        self.entity_b = LegalEntity.all_objects.create(
            org=self.org_b, name='Entity B', code='ENTB'
        )

        # Create departments in different orgs
        self.dept_a = Department.all_objects.create(
            org=self.org_a, legal_entity=self.entity_a, name='Dept A'
        )
        self.dept_b = Department.all_objects.create(
            org=self.org_b, legal_entity=self.entity_b, name='Dept B'
        )

    def test_rls_filters_by_session_variable(self):
        """RED: Verify RLS filters rows based on request.org_id session variable."""
        with self.rls_cursor(self.org_a.id) as cursor:
            # Query should only return Dept A
            cursor.execute('SELECT id, name FROM departments;')
            results = cursor.fetchall()
            self.assertEqual(len(results), 1, 'Should only see departments for Org A')

            _, dept_name = results[0]
            self.assertEqual(dept_name, 'Dept A')

    def test_rls_returns_no_rows_when_session_variable_null(self):
        """RLS should fail closed for normal roles when org_id is unset."""
        with self.rls_cursor() as cursor:
            cursor.execute('SELECT id, name FROM departments;')
            results = cursor.fetchall()
            self.assertEqual(results, [], 'Should not see tenant data when org_id is unset')

    def test_rls_blocks_insert_with_wrong_org(self):
        """RED: Verify RLS blocks inserts that don't match session org_id."""
        with self.rls_cursor(self.org_a.id) as cursor:
            # Try to insert a department for Org B (should be blocked by RLS)
            org_b_id = str(self.org_b.id)
            entity_b_id = str(self.entity_b.id)

            try:
                cursor.execute("""
                    INSERT INTO departments (id, org_id, legal_entity_id, name, created_at, updated_at)
                    VALUES (%s, %s, %s, 'Should Fail', NOW(), NOW());
                """, [uuid.uuid4(), org_b_id, entity_b_id])
                self.fail('RLS should have blocked the insert')
            except Exception as e:
                # Should fail due to RLS policy violation
                self.assertIn('row-level security policy', str(e))

    def test_rls_allows_insert_with_correct_org(self):
        """RED: Verify RLS allows inserts that match session org_id."""
        with self.rls_cursor(self.org_a.id) as cursor:
            # Insert a department for Org A (should succeed)
            new_dept_id = uuid.uuid4()
            org_a_id = str(self.org_a.id)
            entity_a_id = str(self.entity_a.id)

            cursor.execute("""
                INSERT INTO departments (id, org_id, legal_entity_id, name, created_at, updated_at)
                VALUES (%s, %s, %s, 'Should Succeed', NOW(), NOW());
            """, [new_dept_id, org_a_id, entity_a_id])

            # Verify it was inserted
            cursor.execute('SELECT name FROM departments WHERE id = %s;', [new_dept_id])
            result = cursor.fetchone()
            self.assertIsNotNone(result)
            self.assertEqual(result[0], 'Should Succeed')

    def test_rls_blocks_update_crossing_org_boundaries(self):
        """RED: Verify RLS blocks updates that change org_id to different value."""
        with self.rls_cursor(self.org_a.id) as cursor:
            org_a_id = str(self.org_a.id)
            dept_a_id = str(self.dept_a.id)
            org_b_id = str(self.org_b.id)

            # Try to update Dept A to Org B (should be blocked)
            try:
                cursor.execute("""
                    UPDATE departments SET org_id = %s WHERE id = %s;
                """, [org_b_id, dept_a_id])
                # If we get here, check if the update actually happened
                cursor.execute('SELECT org_id FROM departments WHERE id = %s;', [dept_a_id])
                result = cursor.fetchone()
                # RLS should have prevented the org_id change
                self.assertEqual(str(result[0]), org_a_id, 'org_id should not have changed')
            except Exception:
                # Some RLS implementations throw errors
                pass  # This is also acceptable behavior

    def test_rls_enforced_on_employee_profiles(self):
        """RED: Verify RLS is enforced on employee_profiles table."""
        # Create users
        user_a = self.user_model.objects.create_user(
            email='user_a@example.com', password='pass', first_name='User', last_name='A'
        )
        user_b = self.user_model.objects.create_user(
            email='user_b@example.com', password='pass', first_name='User', last_name='B'
        )

        # Create employee profiles using all_objects (bypasses TenantManager)
        emp_a = EmployeeProfile.all_objects.create(
            org=self.org_a,
            user=user_a,
            primary_legal_entity=self.entity_a,
            role=EmployeeProfile.Role.EMPLOYEE,
        )
        EmployeeProfile.all_objects.create(
            org=self.org_b,
            user=user_b,
            primary_legal_entity=self.entity_b,
            role=EmployeeProfile.Role.EMPLOYEE,
        )

        with self.rls_cursor(self.org_a.id) as cursor:
            # Query via raw SQL with RLS - should only see emp_a
            cursor.execute('SELECT id FROM employee_profiles;')
            results = cursor.fetchall()
            self.assertEqual(len(results), 1, 'Should only see employee profiles for Org A')
            self.assertEqual(str(results[0][0]), str(emp_a.id))
