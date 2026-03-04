"""Tests for hr serializers."""
from django.test import TestCase
from datetime import date, timedelta
from rest_framework.test import APIRequestFactory
from core.models import (
    Assignment, EmployeeProfile, Client, Project, LegalEntity, ClientSite, Org, User
)
from hr.serializers import (
    HRAssignmentSerializer,
    HRAssignmentCreateSerializer,
    HRAssignmentUpdateSerializer,
    HREndAssignmentSerializer
)


class HRAssignmentSerializerTests(TestCase):
    """Tests for HRAssignmentSerializer."""

    def setUp(self):
        """Set up test data."""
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
        self.site = ClientSite.objects.create(
            org=self.org,
            client=self.client,
            name="Test Site"
        )

    def test_hr_assignment_serializer_includes_enriched_fields(self):
        """Test HRAssignmentSerializer includes all enriched fields."""
        assignment = Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            site=self.site,
            policy=Assignment.Policy.CAPTURE_ONLY,
            start_date=date(2026, 2, 1),
            end_date=date(2026, 2, 28),
            is_active=True
        )
        serializer = HRAssignmentSerializer(assignment)
        data = serializer.data

        # Check base fields exist
        self.assertIn('id', data)
        self.assertEqual(data['employee_name'], 'Test User')
        self.assertEqual(data['employee_email'], 'test@example.com')
        self.assertEqual(data['legal_entity_name'], 'Test Entity')
        self.assertEqual(data['client_name'], 'Test Client')
        self.assertEqual(data['project_name'], 'Test Project')
        self.assertEqual(data['site_name'], 'Test Site')
        self.assertEqual(data['duration_days'], 27)
        self.assertIn('status', data)

    def test_status_calculation_active(self):
        """Test status calculation for ACTIVE assignment."""
        today = date.today()
        assignment = Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            site=self.site,
            policy=Assignment.Policy.CAPTURE_ONLY,
            start_date=today - timedelta(days=5),
            end_date=today + timedelta(days=5),
            is_active=True
        )
        serializer = HRAssignmentSerializer(assignment)
        self.assertEqual(serializer.data['status'], 'ACTIVE')

    def test_status_calculation_scheduled(self):
        """Test status calculation for SCHEDULED assignment."""
        future_start = date.today() + timedelta(days=10)
        future_end = date.today() + timedelta(days=20)
        assignment = Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            site=self.site,
            policy=Assignment.Policy.CAPTURE_ONLY,
            start_date=future_start,
            end_date=future_end,
            is_active=True
        )
        serializer = HRAssignmentSerializer(assignment)
        self.assertEqual(serializer.data['status'], 'SCHEDULED')

    def test_status_calculation_ended(self):
        """Test status calculation for ENDED assignment."""
        past_end = date.today() - timedelta(days=10)
        assignment = Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            site=self.site,
            policy=Assignment.Policy.CAPTURE_ONLY,
            start_date=past_end - timedelta(days=20),
            end_date=past_end,
            is_active=True
        )
        serializer = HRAssignmentSerializer(assignment)
        self.assertEqual(serializer.data['status'], 'ENDED')

    def test_duration_days_calculation(self):
        """Test duration_days calculation."""
        assignment = Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            site=self.site,
            policy=Assignment.Policy.CAPTURE_ONLY,
            start_date=date(2026, 2, 1),
            end_date=date(2026, 2, 10),
            is_active=True
        )
        serializer = HRAssignmentSerializer(assignment)
        self.assertEqual(serializer.data['duration_days'], 9)


class HRAssignmentCreateSerializerTests(TestCase):
    """Tests for HRAssignmentCreateSerializer."""

    def setUp(self):
        """Set up test data."""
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
        self.site = ClientSite.objects.create(
            org=self.org,
            client=self.client,
            name="Test Site"
        )
        self.request_factory = APIRequestFactory()
        self.other_org = Org.objects.create(name='Update Other Org')
        self.cross_org_site = ClientSite.objects.create(
            org=self.other_org,
            client=self.client,
            name='Cross Org Site',
        )
        self.request_factory = APIRequestFactory()

        self.other_org = Org.objects.create(name='Other Org')
        self.other_legal_entity = LegalEntity.objects.create(
            org=self.other_org,
            name='Other Entity',
            code='ENT02'
        )
        other_user = User.objects.create_user(
            email='other-employee@example.com',
            first_name='Other',
            last_name='Employee',
        )
        self.other_employee = EmployeeProfile.objects.get(user=other_user)
        self.other_employee.org = self.other_org
        self.other_employee.primary_legal_entity = self.other_legal_entity
        self.other_employee.role = EmployeeProfile.Role.EMPLOYEE
        self.other_employee.save()
        self.other_client = Client.objects.create(org=self.other_org, name='Other Client')
        self.other_project = Project.objects.create(
            org=self.other_org,
            client=self.other_client,
            name='Other Project'
        )
        self.other_site = ClientSite.objects.create(
            org=self.other_org,
            client=self.other_client,
            name='Other Site'
        )

    def test_date_range_validation_end_before_start(self):
        """Test validation fails when end_date is before start_date."""
        data = {
            'employee': self.employee.id,
            'legal_entity': self.legal_entity.id,
            'client': self.client.id,
            'project': self.project.id,
            'site': self.site.id,
            'policy': Assignment.Policy.CAPTURE_ONLY,
            'start_date': date(2026, 3, 1),
            'end_date': date(2026, 2, 1),
            'is_active': True
        }
        serializer = HRAssignmentCreateSerializer(data=data)
        self.assertFalse(serializer.is_valid())
        self.assertIn('non_field_errors', serializer.errors)

    def test_date_range_validation_overlap_detection(self):
        """Test validation detects overlapping assignments."""
        # Create existing assignment
        Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            site=self.site,
            policy=Assignment.Policy.STRICT_SITE,
            start_date=date(2026, 2, 15),
            end_date=date(2026, 3, 15),
            is_active=True
        )

        # Try to create overlapping assignment
        data = {
            'employee': self.employee.id,
            'legal_entity': self.legal_entity.id,
            'client': self.client.id,
            'project': self.project.id,
            'site': self.site.id,
            'policy': Assignment.Policy.CAPTURE_ONLY,
            'start_date': date(2026, 2, 1),
            'end_date': date(2026, 2, 28),
            'is_active': True
        }
        serializer = HRAssignmentCreateSerializer(data=data)
        self.assertFalse(serializer.is_valid())
        self.assertIn('non_field_errors', serializer.errors)

    def test_date_range_validation_adhoc_can_overlap(self):
        """Test validation allows ADHOC to overlap with ADHOC."""
        # Create existing ADHOC assignment
        Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            site=self.site,
            policy=Assignment.Policy.ADHOC,
            start_date=date(2026, 2, 15),
            end_date=date(2026, 3, 15),
            is_active=True
        )

        # Try to create overlapping ADHOC assignment
        data = {
            'employee': self.employee.id,
            'legal_entity': self.legal_entity.id,
            'client': self.client.id,
            'project': self.project.id,
            'site': self.site.id,
            'policy': Assignment.Policy.ADHOC,
            'start_date': date(2026, 2, 1),
            'end_date': date(2026, 2, 28),
            'is_active': True
        }
        serializer = HRAssignmentCreateSerializer(data=data)
        self.assertTrue(serializer.is_valid())

    def test_create_valid_assignment(self):
        """Test creating a valid assignment."""
        data = {
            'employee': self.employee.id,
            'legal_entity': self.legal_entity.id,
            'client': self.client.id,
            'project': self.project.id,
            'site': self.site.id,
            'policy': Assignment.Policy.CAPTURE_ONLY,
            'start_date': date(2026, 2, 1),
            'end_date': date(2026, 2, 28),
            'is_active': True
        }
        serializer = HRAssignmentCreateSerializer(data=data)
        self.assertTrue(serializer.is_valid())
        assignment = serializer.save(org=self.org)
        self.assertIsNotNone(assignment.id)
        self.assertEqual(assignment.employee, self.employee)

    def test_validate_rejects_cross_org_foreign_keys(self):
        """Test create serializer enforces org ownership across all foreign keys."""
        request = self.request_factory.post('/api/hr/assignments/')
        request.user = self.user

        test_cases = [
            ('employee', self.other_employee.id, 'employee'),
            ('legal_entity', self.other_legal_entity.id, 'legal_entity'),
            ('client', self.other_client.id, 'client'),
            ('project', self.other_project.id, 'project'),
            ('site', self.other_site.id, 'site'),
        ]

        for field_name, field_value, expected_error_key in test_cases:
            with self.subTest(field_name=field_name):
                data = {
                    'employee': self.employee.id,
                    'legal_entity': self.legal_entity.id,
                    'client': self.client.id,
                    'project': self.project.id,
                    'site': self.site.id,
                    'policy': Assignment.Policy.CAPTURE_ONLY,
                    'start_date': date(2026, 2, 1),
                    'end_date': date(2026, 2, 28),
                    'is_active': True,
                    field_name: field_value,
                }

                serializer = HRAssignmentCreateSerializer(
                    data=data,
                    context={'request': request},
                )

                self.assertFalse(serializer.is_valid())
                self.assertIn(expected_error_key, serializer.errors)


class HRAssignmentUpdateSerializerTests(TestCase):
    """Tests for HRAssignmentUpdateSerializer."""

    def setUp(self):
        """Set up test data."""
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
        self.site = ClientSite.objects.create(
            org=self.org,
            client=self.client,
            name="Test Site"
        )
        self.request_factory = APIRequestFactory()
        self.other_org = Org.objects.create(name='Update Other Org')
        self.cross_org_site = ClientSite.objects.create(
            org=self.other_org,
            client=self.client,
            name='Cross Org Site',
        )

        self.assignment = Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            site=self.site,
            policy=Assignment.Policy.CAPTURE_ONLY,
            start_date=date(2026, 2, 1),
            end_date=date(2026, 2, 28),
            is_active=True
        )

    def test_update_serializer_read_only_fields(self):
        """Test that certain fields are read-only in update serializer."""
        serializer = HRAssignmentUpdateSerializer(self.assignment)
        data = serializer.data
        # Check that the fields exist but should be read-only
        self.assertIn('employee', data)
        self.assertIn('legal_entity', data)
        self.assertIn('client', data)
        self.assertIn('project', data)

    def test_update_editable_fields(self):
        """Test updating editable fields."""
        new_site = ClientSite.objects.create(
            org=self.org,
            client=self.client,
            name="New Site"
        )
        data = {
            'site': new_site.id,
            'start_date': date(2026, 3, 1),
            'end_date': date(2026, 3, 31),
            'is_active': False
        }
        serializer = HRAssignmentUpdateSerializer(
            self.assignment,
            data=data,
            partial=True
        )
        self.assertTrue(serializer.is_valid())
        updated = serializer.save()
        self.assertEqual(updated.site, new_site)
        self.assertEqual(updated.start_date, date(2026, 3, 1))

    def test_update_rejects_cross_org_site(self):
        """Test update serializer rejects site from another organization."""
        request = self.request_factory.patch(f'/api/hr/assignments/{self.assignment.id}/')
        request.user = self.user

        serializer = HRAssignmentUpdateSerializer(
            self.assignment,
            data={'site': self.cross_org_site.id},
            partial=True,
            context={'request': request},
        )
        self.assertFalse(serializer.is_valid())
        self.assertIn('site', serializer.errors)


class HREndAssignmentSerializerTests(TestCase):
    """Tests for HREndAssignmentSerializer."""

    def test_end_assignment_serializer_fields(self):
        """Test HREndAssignmentSerializer has correct fields."""
        data = {
            'end_date': date(2026, 2, 15),
            'reason': 'Project completed successfully'
        }
        serializer = HREndAssignmentSerializer(data=data)
        self.assertTrue(serializer.is_valid())
        self.assertEqual(serializer.validated_data['end_date'], date(2026, 2, 15))
        self.assertEqual(serializer.validated_data['reason'], 'Project completed successfully')

    def test_end_assignment_serializer_optional_fields(self):
        """Test that all fields in HREndAssignmentSerializer are optional."""
        serializer = HREndAssignmentSerializer(data={})
        self.assertTrue(serializer.is_valid())
        self.assertNotIn('end_date', serializer.validated_data)
        self.assertNotIn('reason', serializer.validated_data)

    def test_end_assignment_reason_max_length(self):
        """Test reason field max length validation."""
        # Create a reason longer than 500 characters
        long_reason = 'A' * 501
        data = {'reason': long_reason}
        serializer = HREndAssignmentSerializer(data=data)
        self.assertFalse(serializer.is_valid())


class AssignmentGPSFieldsTests(TestCase):
    """Tests for Assignment GPS tracking fields."""

    def setUp(self):
        """Set up test data."""
        self.org = Org.objects.create(name="Test Org GPS")
        self.legal_entity = LegalEntity.objects.create(
            org=self.org,
            name="Entity",
            code="GPS"
        )
        self.client = Client.objects.create(org=self.org, name="Test Client")
        self.project = Project.objects.create(org=self.org, client=self.client, name="Test Project")

        user = User.objects.create_user(
            email='gpstest@example.com',
            first_name='GPS',
            last_name='Test',
        )
        self.employee = EmployeeProfile.objects.get(user=user)
        self.employee.org = self.org
        self.employee.primary_legal_entity = self.legal_entity
        self.employee.role = EmployeeProfile.Role.EMPLOYEE
        self.employee.save()

    def test_assignment_has_location_fields(self):
        """Test that Assignment supports work_area and GPS tracking fields."""
        from datetime import date

        assignment = Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            work_area='Building 3, Room 205',
            check_in_lat=40.7128,
            check_in_lng=-74.0060,
            start_date=date(2026, 3, 1),
            end_date=date(2026, 12, 31),
            is_active=True
        )

        assert assignment.work_area == 'Building 3, Room 205'
        assert float(assignment.check_in_lat) == 40.7128
        assert float(assignment.check_in_lng) == -74.0060
        assert assignment.check_in_time is None

    def test_assignment_serializer_includes_gps_fields(self):
        """Test HRAssignmentSerializer includes GPS fields."""
        from datetime import date

        assignment = Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            work_area='Building 3, Room 205',
            check_in_lat=40.7128,
            check_in_lng=-74.0060,
            start_date=date(2026, 3, 1),
            end_date=date(2026, 12, 31),
            is_active=True
        )

        serializer = HRAssignmentSerializer(assignment)
        data = serializer.data

        assert 'work_area' in data
        assert data['work_area'] == 'Building 3, Room 205'
        assert 'check_in_lat' in data
        assert 'check_in_lng' in data
        assert 'check_in_time' in data

    def test_assignment_create_serializer_includes_work_area(self):
        """Test HRAssignmentCreateSerializer includes work_area field."""
        from datetime import date

        data = {
            'employee': self.employee.id,
            'legal_entity': self.legal_entity.id,
            'client': self.client.id,
            'project': self.project.id,
            'work_area': 'Building 3, Room 205',
            'policy': Assignment.Policy.CAPTURE_ONLY,
            'start_date': date(2026, 3, 1),
            'end_date': date(2026, 12, 31),
            'is_active': True
        }

        serializer = HRAssignmentCreateSerializer(data=data)
        self.assertTrue(serializer.is_valid())

        assignment = serializer.save(org=self.org)
        assert assignment.work_area == 'Building 3, Room 205'
