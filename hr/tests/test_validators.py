"""Tests for hr validators."""
from django.test import TestCase
from datetime import date
from core.models import Assignment, EmployeeProfile, Client, Project, LegalEntity, Org, User
from hr.validators import validate_assignment_overlap

class AssignmentOverlapValidationTests(TestCase):
    def setUp(self):
        self.org = Org.objects.create(name="Test Org")
        self.legal_entity = LegalEntity.objects.create(
            org=self.org,
            name="Test Entity",
            code="ENT01"
        )
        self.user = User.objects.create_user(
            email='test@example.com',
            first_name='Test',
            last_name='User',
        )
        # User post_save signal auto-provisions EmployeeProfile.
        self.employee = EmployeeProfile.objects.get(user=self.user)
        self.employee.org = self.org
        self.employee.primary_legal_entity = self.legal_entity
        self.employee.role = EmployeeProfile.Role.EMPLOYEE
        self.employee.save()
        Assignment.objects.filter(employee=self.employee).delete()
        self.client = Client.objects.create(
            org=self.org,
            name="Test Client"
        )
        self.project = Project.objects.create(
            org=self.org,
            client=self.client,
            name="Test Project"
        )

    def test_no_overlap_when_no_existing_assignments(self):
        conflicts = validate_assignment_overlap(
            employee=self.employee,
            start_date=date(2026, 2, 1),
            end_date=date(2026, 2, 28),
            policy=Assignment.Policy.CAPTURE_ONLY
        )
        self.assertEqual(conflicts, [])

    def test_overlap_detected_for_capture_only_conflict(self):
        Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            policy=Assignment.Policy.STRICT_SITE,
            start_date=date(2026, 2, 15),
            end_date=date(2026, 3, 15),
            is_active=True
        )
        conflicts = validate_assignment_overlap(
            employee=self.employee,
            start_date=date(2026, 2, 1),
            end_date=date(2026, 2, 28),
            policy=Assignment.Policy.CAPTURE_ONLY
        )
        self.assertEqual(len(conflicts), 1)

    def test_adhoc_can_overlap_with_adhoc(self):
        Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            policy=Assignment.Policy.ADHOC,
            start_date=date(2026, 2, 15),
            end_date=date(2026, 3, 15),
            is_active=True
        )
        conflicts = validate_assignment_overlap(
            employee=self.employee,
            start_date=date(2026, 2, 1),
            end_date=date(2026, 2, 28),
            policy=Assignment.Policy.ADHOC
        )
        self.assertEqual(conflicts, [])

    def test_exclude_id_param_excludes_assignment_from_check(self):
        existing = Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            policy=Assignment.Policy.STRICT_SITE,
            start_date=date(2026, 2, 1),
            end_date=date(2026, 2, 28),
            is_active=True
        )
        conflicts = validate_assignment_overlap(
            employee=self.employee,
            start_date=date(2026, 2, 1),
            end_date=date(2026, 2, 28),
            policy=Assignment.Policy.CAPTURE_ONLY,
            exclude_id=existing.id
        )
        self.assertEqual(conflicts, [])
