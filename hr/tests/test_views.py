"""Tests for hr views."""
import pytest
from django.test import TestCase
from datetime import date, timedelta
from django.core import mail
from django.test.utils import override_settings
from rest_framework.test import APIClient
from core.models import Assignment, EmployeeProfile, Client, Project, LegalEntity, Org, User
from django.urls import reverse
from hr.models import WeeklyFlight, UserInviteToken
from leave.models import LeaveType


class HRAssignmentViewTests(TestCase):
    """Tests for HR Assignment views."""

    def setUp(self):
        """Set up test data."""
        self.org = Org.objects.create(name="Test Org")
        self.legal_entity = LegalEntity.objects.create(
            org=self.org,
            name="Test Entity",
            code="ENT01"
        )
        # Create admin user
        self.admin_user = User.objects.create_user(
            email='admin@example.com',
            first_name='Admin',
            last_name='User',
            password='testpass123'
        )
        self.admin = EmployeeProfile.objects.get(user=self.admin_user)
        self.admin.org = self.org
        self.admin.primary_legal_entity = self.legal_entity
        self.admin.role = EmployeeProfile.Role.ADMIN
        self.admin.save()

        # Create manager user
        self.manager_user = User.objects.create_user(
            email='manager@example.com',
            first_name='Manager',
            last_name='User',
            password='testpass123'
        )
        self.manager = EmployeeProfile.objects.get(user=self.manager_user)
        self.manager.org = self.org
        self.manager.primary_legal_entity = self.legal_entity
        self.manager.role = EmployeeProfile.Role.MANAGER
        self.manager.save()

        # Create regular employee
        self.employee_user = User.objects.create_user(
            email='employee@example.com',
            first_name='Employee',
            last_name='User',
            password='testpass123'
        )
        self.employee = EmployeeProfile.objects.get(user=self.employee_user)
        self.employee.org = self.org
        self.employee.primary_legal_entity = self.legal_entity
        self.employee.role = EmployeeProfile.Role.EMPLOYEE
        self.employee.manager = self.manager
        self.employee.save()
        # Clear any existing assignments for the test org
        Assignment.objects.filter(org=self.org).delete()

        self.client = Client.objects.create(
            org=self.org,
            name="Test Client"
        )
        self.project = Project.objects.create(
            org=self.org,
            client=self.client,
            name="Test Project"
        )

        self.api_client = APIClient()

    def test_list_assignments_returns_empty_list(self):
        """Test that listing assignments returns empty list when no assignments exist."""
        self.api_client.force_authenticate(user=self.admin_user)
        response = self.api_client.get('/api/hr/assignments/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['results'] if 'results' in response.data else response.data, [])

    def test_create_assignment_success(self):
        """Test creating a new assignment successfully."""
        self.api_client.force_authenticate(user=self.admin_user)

        payload = {
            'employee': str(self.employee.id),
            'legal_entity': str(self.legal_entity.id),
            'client': str(self.client.id),
            'project': str(self.project.id),
            'policy': Assignment.Policy.CAPTURE_ONLY,
            'start_date': '2026-02-01',
            'end_date': '2026-02-28',
            'is_active': True
        }

        response = self.api_client.post('/api/hr/assignments/', payload, format='json')

        self.assertEqual(response.status_code, 201)
        self.assertIn('id', response.data)
        self.assertEqual(str(response.data['employee']), str(self.employee.id))
        self.assertEqual(response.data['policy'], Assignment.Policy.CAPTURE_ONLY)
        self.assertEqual(response.data['is_active'], True)

        # Verify assignment was created in DB
        assignment = Assignment.objects.get(id=response.data['id'])
        self.assertEqual(assignment.employee, self.employee)

    def test_create_assignment_rejects_cross_org_foreign_keys(self):
        """Test that assignment create endpoint rejects cross-org references."""
        other_org = Org.objects.create(name='Other Org')
        other_legal_entity = LegalEntity.objects.create(
            org=other_org,
            name='Other Entity',
            code='ENT02',
        )
        other_user = User.objects.create_user(
            email='other.employee@example.com',
            first_name='Other',
            last_name='Employee',
            password='testpass123'
        )
        other_employee = EmployeeProfile.objects.get(user=other_user)
        other_employee.org = other_org
        other_employee.primary_legal_entity = other_legal_entity
        other_employee.role = EmployeeProfile.Role.EMPLOYEE
        other_employee.save()

        self.api_client.force_authenticate(user=self.admin_user)
        payload = {
            'employee': str(other_employee.id),
            'legal_entity': str(self.legal_entity.id),
            'client': str(self.client.id),
            'project': str(self.project.id),
            'policy': Assignment.Policy.CAPTURE_ONLY,
            'start_date': '2026-02-01',
            'end_date': '2026-02-28',
            'is_active': True,
        }

        response = self.api_client.post('/api/hr/assignments/', payload, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('employee', response.data)

    def test_end_assignment_success(self):
        """Test ending an assignment successfully."""
        # Create an active assignment
        assignment = Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            policy=Assignment.Policy.CAPTURE_ONLY,
            start_date=date.today(),
            end_date=date.today() + timedelta(days=30),
            is_active=True
        )

        self.api_client.force_authenticate(user=self.admin_user)

        payload = {
            'end_date': str(date.today()),
            'reason': 'Project completed'
        }

        response = self.api_client.post(f'/api/hr/assignments/{assignment.id}/end/', payload, format='json')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['is_active'], False)

        # Verify assignment was updated in DB
        assignment.refresh_from_db()
        self.assertEqual(assignment.is_active, False)

    def test_list_assignments_filters_by_employee(self):
        """Test that listing assignments can be filtered by employee_id."""
        # Create assignment for self.employee
        Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            policy=Assignment.Policy.CAPTURE_ONLY,
            start_date=date.today(),
            end_date=date.today() + timedelta(days=30),
            is_active=True
        )

        # Create another employee and assignment
        other_user = User.objects.create_user(
            email='other@example.com',
            first_name='Other',
            last_name='Employee',
        )
        other_employee = EmployeeProfile.objects.get(user=other_user)
        other_employee.org = self.org
        other_employee.primary_legal_entity = self.legal_entity
        other_employee.save()

        Assignment.objects.create(
            org=self.org,
            employee=other_employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            policy=Assignment.Policy.ADHOC,
            start_date=date.today(),
            end_date=date.today() + timedelta(days=30),
            is_active=True
        )

        self.api_client.force_authenticate(user=self.admin_user)

        # Filter by employee_id
        response = self.api_client.get(f'/api/hr/assignments/?employee_id={self.employee.id}')

        self.assertEqual(response.status_code, 200)
        results = response.data.get('results', response.data) if isinstance(response.data, dict) else response.data
        self.assertEqual(len(results), 1)
        self.assertEqual(str(results[0]['employee']), str(self.employee.id))

    def test_list_assignments_filters_by_is_active(self):
        """Test that listing assignments can be filtered by is_active."""
        # Create active assignment
        Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            policy=Assignment.Policy.CAPTURE_ONLY,
            start_date=date.today(),
            end_date=date.today() + timedelta(days=30),
            is_active=True
        )

        # Create inactive assignment
        Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            policy=Assignment.Policy.STRICT_SITE,
            start_date=date.today() - timedelta(days=60),
            end_date=date.today() - timedelta(days=30),
            is_active=False
        )

        self.api_client.force_authenticate(user=self.admin_user)

        # Filter for active only
        response = self.api_client.get('/api/hr/assignments/?is_active=true')

        self.assertEqual(response.status_code, 200)
        results = response.data.get('results', response.data) if isinstance(response.data, dict) else response.data
        self.assertEqual(len(results), 1)
        self.assertTrue(results[0]['is_active'])

    def test_get_assignment_detail_success(self):
        """Test retrieving a specific assignment."""
        assignment = Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            policy=Assignment.Policy.CAPTURE_ONLY,
            start_date=date.today(),
            end_date=date.today() + timedelta(days=30),
            is_active=True
        )

        self.api_client.force_authenticate(user=self.admin_user)

        response = self.api_client.get(f'/api/hr/assignments/{assignment.id}/')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(str(response.data['id']), str(assignment.id))

    def test_update_assignment_success(self):
        """Test updating an assignment."""
        assignment = Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            policy=Assignment.Policy.CAPTURE_ONLY,
            start_date=date.today(),
            end_date=date.today() + timedelta(days=30),
            is_active=True
        )

        self.api_client.force_authenticate(user=self.admin_user)

        payload = {
            'policy': Assignment.Policy.STRICT_SITE,
            'is_active': False
        }

        response = self.api_client.patch(f'/api/hr/assignments/{assignment.id}/', payload, format='json')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['policy'], Assignment.Policy.STRICT_SITE)

        # Verify update in DB
        assignment.refresh_from_db()
        self.assertEqual(assignment.policy, Assignment.Policy.STRICT_SITE)

    def test_delete_assignment_success(self):
        """Test deleting an assignment."""
        assignment = Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            policy=Assignment.Policy.CAPTURE_ONLY,
            start_date=date.today(),
            end_date=date.today() + timedelta(days=30),
            is_active=True
        )

        self.api_client.force_authenticate(user=self.admin_user)

        response = self.api_client.delete(f'/api/hr/assignments/{assignment.id}/')

        self.assertEqual(response.status_code, 204)

        # Verify deletion in DB
        self.assertFalse(Assignment.objects.filter(id=assignment.id).exists())

    def test_manager_can_list_assignments(self):
        """Test that managers can list assignments."""
        self.api_client.force_authenticate(user=self.manager_user)
        response = self.api_client.get('/api/hr/assignments/')
        self.assertEqual(response.status_code, 200)

    def test_employee_cannot_list_assignments(self):
        """Test that regular employees cannot list assignments."""
        self.api_client.force_authenticate(user=self.employee_user)
        response = self.api_client.get('/api/hr/assignments/')
        self.assertEqual(response.status_code, 403)

    def test_employee_cannot_create_assignment(self):
        """Test that regular employees cannot create assignments."""
        self.api_client.force_authenticate(user=self.employee_user)

        payload = {
            'employee': str(self.employee.id),
            'legal_entity': str(self.legal_entity.id),
            'client': str(self.client.id),
            'project': str(self.project.id),
            'policy': Assignment.Policy.CAPTURE_ONLY,
        }

        response = self.api_client.post('/api/hr/assignments/', payload, format='json')
        self.assertEqual(response.status_code, 403)

    def test_employee_cannot_end_assignment(self):
        """Test that regular employees cannot end assignments."""
        assignment = Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            policy=Assignment.Policy.CAPTURE_ONLY,
            start_date=date.today(),
            end_date=date.today() + timedelta(days=30),
            is_active=True
        )

        self.api_client.force_authenticate(user=self.employee_user)

        response = self.api_client.post(f'/api/hr/assignments/{assignment.id}/end/', {})
        self.assertEqual(response.status_code, 403)

    def test_manager_cannot_end_assignment(self):
        """Test that managers cannot end assignments (only admins)."""
        assignment = Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            policy=Assignment.Policy.CAPTURE_ONLY,
            start_date=date.today(),
            end_date=date.today() + timedelta(days=30),
            is_active=True
        )

        self.api_client.force_authenticate(user=self.manager_user)

        response = self.api_client.post(f'/api/hr/assignments/{assignment.id}/end/', {})
        self.assertEqual(response.status_code, 403)


@pytest.mark.django_db
def test_employee_has_is_it_staff_field():
    """Test that EmployeeProfile has is_it_staff field with default False."""
    from core.models import EmployeeProfile, User, Org, LegalEntity

    # Create test data with unique names
    org = Org.objects.create(name='Test Org IT Staff')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='ENTIT')

    user = User.objects.create_user(
        email='itteststaff@example.com',
        first_name='ITTest',
        last_name='User',
        password='testpass123'
    )

    # EmployeeProfile is auto-created by signal, get it instead of creating
    profile = EmployeeProfile.objects.get(user=user)
    profile.org = org
    profile.primary_legal_entity = legal_entity
    profile.role = EmployeeProfile.Role.EMPLOYEE
    profile.save()

    assert hasattr(profile, 'is_it_staff')
    assert profile.is_it_staff is False  # Default value


@pytest.mark.django_db
def test_employee_can_be_set_as_it_staff():
    """Test that an employee can be marked as IT staff."""
    from core.models import EmployeeProfile, User, Org, LegalEntity

    org = Org.objects.create(name='Test Org IT Staff 2')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='ENTIT2')

    user = User.objects.create_user(
        email='itstaffuser@example.com',
        first_name='ITStaff',
        last_name='User',
        password='testpass123'
    )

    # EmployeeProfile is auto-created by signal, get it instead of creating
    profile = EmployeeProfile.objects.get(user=user)
    profile.org = org
    profile.primary_legal_entity = legal_entity
    profile.role = EmployeeProfile.Role.EMPLOYEE
    profile.is_it_staff = True
    profile.save()

    # Refresh from DB to verify
    profile.refresh_from_db()
    assert profile.is_it_staff is True


@pytest.mark.django_db
def test_is_it_staff_permission_allows_it_user():
    """Test that IsITStaff permission allows users with is_it_staff=True."""
    from rest_framework.test import APIRequestFactory
    from core.permissions import IsITStaff

    factory = APIRequestFactory()
    request = factory.get('/api/test/')

    # Create IT user
    org = Org.objects.create(name='Test Org IT Perm')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='ITENT')
    user = User.objects.create_user(
        email='itperm@example.com',
        first_name='IT',
        last_name='Perm',
        password='testpass123'
    )
    profile = EmployeeProfile.objects.get(user=user)
    profile.org = org
    profile.primary_legal_entity = legal_entity
    profile.role = EmployeeProfile.Role.EMPLOYEE
    profile.is_it_staff = True
    profile.save()
    request.user = user

    permission = IsITStaff()
    assert permission.has_permission(request, None) is True


@pytest.mark.django_db
def test_is_it_staff_permission_denies_non_it_user():
    """Test that IsITStaff permission denies users with is_it_staff=False."""
    from rest_framework.test import APIRequestFactory
    from core.permissions import IsITStaff

    factory = APIRequestFactory()
    request = factory.get('/api/test/')

    # Create HR admin user (not IT)
    org = Org.objects.create(name='Test Org HR Perm')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='HRENT')
    user = User.objects.create_user(
        email='hrperm@example.com',
        first_name='HR',
        last_name='Perm',
        password='testpass123'
    )
    profile = EmployeeProfile.objects.get(user=user)
    profile.org = org
    profile.primary_legal_entity = legal_entity
    profile.role = EmployeeProfile.Role.ADMIN
    profile.is_it_staff = False
    profile.save()
    request.user = user

    permission = IsITStaff()
    assert permission.has_permission(request, None) is False


@pytest.mark.django_db
def test_it_staff_can_list_hr_legal_entities():
    """IT staff should be able to fetch legal entities for provisioning form dropdowns."""
    client = APIClient()

    org = Org.objects.create(name='Test Org Legal Entities IT')
    entity_a = LegalEntity.objects.create(org=org, name='Entity A', code='ENTA1')
    entity_b = LegalEntity.objects.create(org=org, name='Entity B', code='ENTB1')

    other_org = Org.objects.create(name='Other Org Legal Entities IT')
    other_entity = LegalEntity.objects.create(org=other_org, name='Other Entity', code='ENTO1')

    it_user = User.objects.create_user(
        email='itlegalentities@test.com',
        first_name='IT',
        last_name='Entities',
        password='it123'
    )
    it_profile = EmployeeProfile.objects.get(user=it_user)
    it_profile.org = org
    it_profile.primary_legal_entity = entity_a
    it_profile.role = EmployeeProfile.Role.EMPLOYEE
    it_profile.is_it_staff = True
    it_profile.save()

    client.force_authenticate(user=it_user)
    response = client.get('/api/hr/legal-entities/')

    assert response.status_code == 200
    results = response.data.get('results', response.data) if isinstance(response.data, dict) else response.data
    returned_ids = {row['id'] for row in results}

    assert str(entity_a.id) in returned_ids
    assert str(entity_b.id) in returned_ids
    assert str(other_entity.id) not in returned_ids


@pytest.mark.django_db
def test_non_it_employee_cannot_list_hr_legal_entities():
    """Regular employees (without IT flag) should still be denied."""
    client = APIClient()

    org = Org.objects.create(name='Test Org Legal Entities Employee')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='ENTE1')

    employee_user = User.objects.create_user(
        email='employeelegalentities@test.com',
        first_name='Regular',
        last_name='Employee',
        password='emp123'
    )
    employee_profile = EmployeeProfile.objects.get(user=employee_user)
    employee_profile.org = org
    employee_profile.primary_legal_entity = legal_entity
    employee_profile.role = EmployeeProfile.Role.EMPLOYEE
    employee_profile.is_it_staff = False
    employee_profile.save()

    client.force_authenticate(user=employee_user)
    response = client.get('/api/hr/legal-entities/')

    assert response.status_code == 403


@pytest.mark.django_db
def test_bulk_create_assignments_as_admin():
    """Test that HR admin can bulk create assignments."""
    client = APIClient()

    # Setup
    org = Org.objects.create(name='Test Org Bulk')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='ENTBULK')
    client_obj = Client.objects.create(org=org, name='Test Client')
    project = Project.objects.create(org=org, client=client_obj, name='Test Project')

    # Create admin user
    admin_user = User.objects.create_user(
        email='adminbulk@test.com',
        first_name='Admin',
        last_name='Bulk',
        password='admin123'
    )
    admin_profile = EmployeeProfile.objects.get(user=admin_user)
    admin_profile.org = org
    admin_profile.primary_legal_entity = legal_entity
    admin_profile.role = EmployeeProfile.Role.ADMIN
    admin_profile.save()

    # Create employees
    employees = []
    for i in range(3):
        user = User.objects.create_user(
            email=f'empbulk{i}@test.com',
            first_name=f'Emp{i}',
            last_name='User',
            password='emp123'
        )
        profile = EmployeeProfile.objects.get(user=user)
        profile.org = org
        profile.primary_legal_entity = legal_entity
        profile.role = EmployeeProfile.Role.EMPLOYEE
        profile.save()
        employees.append(profile)

    client.force_authenticate(user=admin_user)

    # Make request
    response = client.post(
        '/api/hr/assignments/bulk/',
        {
            'employee_ids': [str(e.id) for e in employees],
            'client_id': str(client_obj.id),
            'project_id': str(project.id),
            'work_area': 'Building 3',
            'start_date': '2025-03-01',
            'end_date': '2025-12-31',
            'policy': 'STRICT_SITE'
        },
        format='json'
    )

    assert response.status_code == 201
    assert 'created' in response.data
    assert len(response.data['created']) == 3

    # Verify assignments were created
    assert Assignment.objects.filter(
        employee_id__in=[e.id for e in employees],
        project=project
    ).count() == 3


@pytest.mark.django_db
@override_settings(
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend',
    FRONTEND_BASE_URL='http://localhost:5173'
)
def test_hr_creates_active_user():
    """Test that HR user creation results in ACTIVE status."""
    client = APIClient()

    org = Org.objects.create(name='Test Org HR Prov')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='ENTHR')

    # Create HR admin
    admin = User.objects.create_user(
        email='hrprov@test.com',
        first_name='HR',
        last_name='Admin',
        password='admin123'
    )
    admin_profile = EmployeeProfile.objects.get(user=admin)
    admin_profile.org = org
    admin_profile.primary_legal_entity = legal_entity
    admin_profile.role = EmployeeProfile.Role.ADMIN
    admin_profile.is_it_staff = False
    admin_profile.save()

    client.force_authenticate(user=admin)

    response = client.post(
        '/api/hr/provisioning/create/',
        {
            'email': 'newprovhr@test.com',
            'first_name': 'New',
            'last_name': 'User',
            'legal_entity_id': str(legal_entity.id),
            'role': 'EMPLOYEE'
        },
        format='json'
    )

    assert response.status_code == 201
    assert response.data['status'] == 'ACTIVE'
    assert response.data['employee_email'] == 'newprovhr@test.com'
    assert response.data.get('invite_sent') is True

    created_user = User.objects.get(email='newprovhr@test.com')
    created_profile = EmployeeProfile.objects.get(user=created_user)
    created_invite = UserInviteToken.objects.filter(user=created_user)
    assert created_user.is_active is False
    assert created_profile.is_active is False
    assert created_invite.count() == 1
    assert len(mail.outbox) == 1
    assert mail.outbox[0].to == ['newprovhr@test.com']


@pytest.mark.django_db
def test_hr_creates_user_with_birth_date():
    """Test that birth_date is saved during provisioning create."""
    client = APIClient()

    org = Org.objects.create(name='Test Org HR DOB')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='ENTDOB')

    # Create HR admin
    admin = User.objects.create_user(
        email='hrdob@test.com',
        first_name='HR',
        last_name='Admin',
        password='admin123'
    )
    admin_profile = EmployeeProfile.objects.get(user=admin)
    admin_profile.org = org
    admin_profile.primary_legal_entity = legal_entity
    admin_profile.role = EmployeeProfile.Role.ADMIN
    admin_profile.is_it_staff = False
    admin_profile.save()

    client.force_authenticate(user=admin)

    response = client.post(
        '/api/hr/provisioning/create/',
        {
            'email': 'newdob@test.com',
            'first_name': 'New',
            'last_name': 'Dob',
            'birth_date': '1992-06-15',
            'legal_entity_id': str(legal_entity.id),
            'role': 'EMPLOYEE'
        },
        format='json'
    )

    assert response.status_code == 201
    created_user = User.objects.get(email='newdob@test.com')
    assert created_user.birth_date.isoformat() == '1992-06-15'


@pytest.mark.django_db
def test_it_creates_pending_user():
    """Test that IT user creation results in PENDING_HR status."""
    client = APIClient()

    org = Org.objects.create(name='Test Org IT Prov')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='ENTIT')

    # Create IT user
    it_user = User.objects.create_user(
        email='itprov@test.com',
        first_name='IT',
        last_name='User',
        password='it123'
    )
    it_profile = EmployeeProfile.objects.get(user=it_user)
    it_profile.org = org
    it_profile.primary_legal_entity = legal_entity
    it_profile.role = EmployeeProfile.Role.EMPLOYEE
    it_profile.is_it_staff = True
    it_profile.save()

    client.force_authenticate(user=it_user)

    response = client.post(
        '/api/hr/provisioning/create/',
        {
            'email': 'newprovit@test.com',
            'first_name': 'New',
            'last_name': 'User',
            'legal_entity_id': str(legal_entity.id),
            'role': 'EMPLOYEE'
        },
        format='json'
    )

    assert response.status_code == 201
    assert response.data['status'] == 'PENDING_HR'
    created_user = User.objects.get(email='newprovit@test.com')
    created_profile = EmployeeProfile.objects.get(user=created_user)
    assert created_user.is_active is False
    assert created_profile.is_active is False
    assert UserInviteToken.objects.filter(user=created_user).count() == 0


@pytest.mark.django_db
@override_settings(
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend',
    FRONTEND_BASE_URL='http://localhost:5173'
)
def test_hr_can_approve_it_request():
    """Test that HR admin can approve IT-created user."""
    client = APIClient()

    org = Org.objects.create(name='Test Org Approve')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='APP')

    # Create IT user
    it_user = User.objects.create_user(
        email='itapprove@test.com',
        first_name='IT',
        last_name='User',
        password='it123'
    )
    it_profile = EmployeeProfile.objects.get(user=it_user)
    it_profile.org = org
    it_profile.primary_legal_entity = legal_entity
    it_profile.role = EmployeeProfile.Role.EMPLOYEE
    it_profile.is_it_staff = True
    it_profile.save()

    # Create HR admin
    hr_admin = User.objects.create_user(
        email='hrapprove@test.com',
        first_name='HR',
        last_name='Admin',
        password='admin123'
    )
    hr_profile = EmployeeProfile.objects.get(user=hr_admin)
    hr_profile.org = org
    hr_profile.primary_legal_entity = legal_entity
    hr_profile.role = EmployeeProfile.Role.ADMIN
    hr_profile.save()

    client.force_authenticate(user=it_user)
    create_response = client.post(
        '/api/hr/provisioning/create/',
        {
            'email': 'newapprove@test.com',
            'first_name': 'New',
            'last_name': 'User',
            'legal_entity_id': str(legal_entity.id),
            'role': 'EMPLOYEE'
        },
        format='json'
    )
    provisioning_id = create_response.data['id']

    # HR approves
    client.force_authenticate(user=hr_admin)
    approve_response = client.post(
        f'/api/hr/provisioning/{provisioning_id}/approve/',
        {},
        format='json'
    )

    assert approve_response.status_code == 200
    assert approve_response.data['status'] == 'ACTIVE'
    assert approve_response.data.get('invite_sent') is True

    created_user = User.objects.get(email='newapprove@test.com')
    created_profile = EmployeeProfile.objects.get(user=created_user)
    assert created_user.is_active is False
    assert created_profile.is_active is False
    assert UserInviteToken.objects.filter(user=created_user).count() == 1
    assert len(mail.outbox) == 1


@pytest.mark.django_db
def test_set_password_endpoint_activates_user_from_invite():
    """Setting password with valid invite token should activate account and profile."""
    from hr.services import create_set_password_invite

    client = APIClient()

    org = Org.objects.create(name='Test Org Set Password')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='SETPW')

    user = User.objects.create_user(
        email='setpassword@test.com',
        first_name='Set',
        last_name='Password',
        password='temporary123',
        is_active=False
    )
    profile = EmployeeProfile.objects.get(user=user)
    profile.org = org
    profile.primary_legal_entity = legal_entity
    profile.role = EmployeeProfile.Role.EMPLOYEE
    profile.is_active = False
    profile.save()

    invite, raw_token = create_set_password_invite(user=user, created_by=None)

    response = client.post(
        '/api/auth/set-password/',
        {
            'token': raw_token,
            'password': 'NewStrongPass123!',
            'password2': 'NewStrongPass123!'
        },
        format='json'
    )

    assert response.status_code == 200

    user.refresh_from_db()
    profile.refresh_from_db()
    invite.refresh_from_db()

    assert user.is_active is True
    assert profile.is_active is True
    assert invite.used_at is not None

    login_response = client.post(
        '/api/auth/login/',
        {'email': user.email, 'password': 'NewStrongPass123!'},
        format='json'
    )
    assert login_response.status_code == 200
    assert 'token' in login_response.data


@pytest.mark.django_db
def test_set_password_endpoint_rejects_invalid_or_used_token():
    """Set-password endpoint should reject invalid and already-used tokens."""
    from hr.services import create_set_password_invite

    client = APIClient()

    org = Org.objects.create(name='Test Org Bad Token')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='BADTK')

    user = User.objects.create_user(
        email='badtoken@test.com',
        first_name='Bad',
        last_name='Token',
        password='temporary123',
        is_active=False
    )
    profile = EmployeeProfile.objects.get(user=user)
    profile.org = org
    profile.primary_legal_entity = legal_entity
    profile.role = EmployeeProfile.Role.EMPLOYEE
    profile.is_active = False
    profile.save()

    invalid_response = client.post(
        '/api/auth/set-password/',
        {
            'token': 'not-a-valid-token',
            'password': 'NewStrongPass123!',
            'password2': 'NewStrongPass123!'
        },
        format='json'
    )
    assert invalid_response.status_code == 400

    _, raw_token = create_set_password_invite(user=user, created_by=None)
    first_use = client.post(
        '/api/auth/set-password/',
        {
            'token': raw_token,
            'password': 'AnotherStrongPass123!',
            'password2': 'AnotherStrongPass123!'
        },
        format='json'
    )
    assert first_use.status_code == 200

    reused = client.post(
        '/api/auth/set-password/',
        {
            'token': raw_token,
            'password': 'SomeOtherPass123!',
            'password2': 'SomeOtherPass123!'
        },
        format='json'
    )
    assert reused.status_code == 400


@pytest.mark.django_db
@override_settings(
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend',
    FRONTEND_BASE_URL='http://localhost:5173'
)
def test_hr_admin_can_resend_invite_for_active_provisioning():
    """HR admin should be able to resend invite for approved provisioning requests."""
    from hr.models import UserProvisioning

    client = APIClient()

    org = Org.objects.create(name='Test Org Resend Invite')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='RSINV')

    hr_user = User.objects.create_user(
        email='hrresend@test.com',
        first_name='HR',
        last_name='Resend',
        password='hr123'
    )
    hr_profile = EmployeeProfile.objects.get(user=hr_user)
    hr_profile.org = org
    hr_profile.primary_legal_entity = legal_entity
    hr_profile.role = EmployeeProfile.Role.ADMIN
    hr_profile.save()

    created_user = User.objects.create_user(
        email='resend.user@test.com',
        first_name='Resend',
        last_name='User',
        password='temp123',
        is_active=False
    )
    created_profile = EmployeeProfile.objects.get(user=created_user)
    created_profile.org = org
    created_profile.primary_legal_entity = legal_entity
    created_profile.role = EmployeeProfile.Role.EMPLOYEE
    created_profile.is_active = False
    created_profile.save()

    provisioning = UserProvisioning.objects.create(
        org=org,
        requested_by=hr_profile,
        employee_profile=created_profile,
        status=UserProvisioning.Status.ACTIVE,
        approved_by=hr_profile
    )

    client.force_authenticate(user=hr_user)
    response = client.post(f'/api/hr/provisioning/{provisioning.id}/resend-invite/', {}, format='json')
    assert response.status_code == 200
    assert response.data['message'] == 'Invite sent successfully'
    assert UserInviteToken.objects.filter(user=created_user).count() == 1
    assert len(mail.outbox) == 1


@pytest.mark.django_db
def test_it_staff_cannot_resend_invite():
    """IT staff should not access resend-invite endpoint."""
    from hr.models import UserProvisioning

    client = APIClient()

    org = Org.objects.create(name='Test Org Resend Denied')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='RSDNY')

    it_user = User.objects.create_user(
        email='itresend@test.com',
        first_name='IT',
        last_name='Resend',
        password='it123'
    )
    it_profile = EmployeeProfile.objects.get(user=it_user)
    it_profile.org = org
    it_profile.primary_legal_entity = legal_entity
    it_profile.role = EmployeeProfile.Role.EMPLOYEE
    it_profile.is_it_staff = True
    it_profile.save()

    owner = User.objects.create_user(
        email='owner.resend@test.com',
        first_name='Owner',
        last_name='Resend',
        password='temp123',
        is_active=False
    )
    owner_profile = EmployeeProfile.objects.get(user=owner)
    owner_profile.org = org
    owner_profile.primary_legal_entity = legal_entity
    owner_profile.role = EmployeeProfile.Role.EMPLOYEE
    owner_profile.is_active = False
    owner_profile.save()

    provisioning = UserProvisioning.objects.create(
        org=org,
        requested_by=owner_profile,
        employee_profile=owner_profile,
        status=UserProvisioning.Status.ACTIVE,
        approved_by=None
    )

    client.force_authenticate(user=it_user)
    response = client.post(f'/api/hr/provisioning/{provisioning.id}/resend-invite/', {}, format='json')
    assert response.status_code == 403


@pytest.mark.django_db
def test_it_staff_can_view_status_of_users_they_created():
    """IT should be able to list their own provisioning requests across statuses."""
    from hr.models import UserProvisioning

    client = APIClient()

    org = Org.objects.create(name='Test Org Provisioning Mine')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='MINE')

    it_user = User.objects.create_user(
        email='itmine@test.com',
        first_name='IT',
        last_name='Mine',
        password='it123'
    )
    it_profile = EmployeeProfile.objects.get(user=it_user)
    it_profile.org = org
    it_profile.primary_legal_entity = legal_entity
    it_profile.role = EmployeeProfile.Role.EMPLOYEE
    it_profile.is_it_staff = True
    it_profile.save()

    other_it_user = User.objects.create_user(
        email='itothermine@test.com',
        first_name='Other',
        last_name='IT',
        password='it123'
    )
    other_it_profile = EmployeeProfile.objects.get(user=other_it_user)
    other_it_profile.org = org
    other_it_profile.primary_legal_entity = legal_entity
    other_it_profile.role = EmployeeProfile.Role.EMPLOYEE
    other_it_profile.is_it_staff = True
    other_it_profile.save()

    pending_user = User.objects.create_user(
        email='mine.pending@test.com',
        first_name='Mine',
        last_name='Pending',
        password='u123'
    )
    pending_profile = EmployeeProfile.objects.get(user=pending_user)
    pending_profile.org = org
    pending_profile.primary_legal_entity = legal_entity
    pending_profile.save()

    active_user = User.objects.create_user(
        email='mine.active@test.com',
        first_name='Mine',
        last_name='Active',
        password='u123'
    )
    active_profile = EmployeeProfile.objects.get(user=active_user)
    active_profile.org = org
    active_profile.primary_legal_entity = legal_entity
    active_profile.save()

    rejected_user = User.objects.create_user(
        email='mine.rejected@test.com',
        first_name='Mine',
        last_name='Rejected',
        password='u123'
    )
    rejected_profile = EmployeeProfile.objects.get(user=rejected_user)
    rejected_profile.org = org
    rejected_profile.primary_legal_entity = legal_entity
    rejected_profile.save()

    foreign_user = User.objects.create_user(
        email='mine.foreign@test.com',
        first_name='Foreign',
        last_name='Request',
        password='u123'
    )
    foreign_profile = EmployeeProfile.objects.get(user=foreign_user)
    foreign_profile.org = org
    foreign_profile.primary_legal_entity = legal_entity
    foreign_profile.save()

    pending_record = UserProvisioning.objects.create(
        org=org,
        requested_by=it_profile,
        employee_profile=pending_profile,
        status=UserProvisioning.Status.PENDING_HR
    )
    active_record = UserProvisioning.objects.create(
        org=org,
        requested_by=it_profile,
        employee_profile=active_profile,
        status=UserProvisioning.Status.ACTIVE
    )
    rejected_record = UserProvisioning.objects.create(
        org=org,
        requested_by=it_profile,
        employee_profile=rejected_profile,
        status=UserProvisioning.Status.REJECTED
    )
    UserProvisioning.objects.create(
        org=org,
        requested_by=other_it_profile,
        employee_profile=foreign_profile,
        status=UserProvisioning.Status.PENDING_HR
    )

    client.force_authenticate(user=it_user)
    response = client.get('/api/hr/provisioning/my-requests/')
    assert response.status_code == 200

    rows = response.data.get('results', response.data) if isinstance(response.data, dict) else response.data
    row_ids = {row['id'] for row in rows}
    assert str(pending_record.id) in row_ids
    assert str(active_record.id) in row_ids
    assert str(rejected_record.id) in row_ids
    assert len(row_ids) == 3

    active_only = client.get('/api/hr/provisioning/my-requests/?status=ACTIVE')
    assert active_only.status_code == 200
    active_rows = (
        active_only.data.get('results', active_only.data)
        if isinstance(active_only.data, dict)
        else active_only.data
    )
    assert len(active_rows) == 1
    assert active_rows[0]['id'] == str(active_record.id)


@pytest.mark.django_db
def test_it_staff_cannot_view_hr_pending_approval_queue():
    """IT should not access the HR-wide pending approval queue."""
    client = APIClient()

    org = Org.objects.create(name='Test Org Provisioning Pending Queue')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='PENDQ')

    it_user = User.objects.create_user(
        email='itqueue@test.com',
        first_name='IT',
        last_name='Queue',
        password='it123'
    )
    it_profile = EmployeeProfile.objects.get(user=it_user)
    it_profile.org = org
    it_profile.primary_legal_entity = legal_entity
    it_profile.role = EmployeeProfile.Role.EMPLOYEE
    it_profile.is_it_staff = True
    it_profile.save()

    client.force_authenticate(user=it_user)
    response = client.get('/api/hr/provisioning/pending/')
    assert response.status_code == 403


@pytest.mark.django_db
def test_hr_pending_queue_supports_status_filters():
    """HR pending queue should support status filtering and ALL view."""
    from hr.models import UserProvisioning

    client = APIClient()

    org = Org.objects.create(name='Test Org Provisioning Status Filter')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='PSTAT')

    admin_user = User.objects.create_user(
        email='hrfilterpending@test.com',
        first_name='HR',
        last_name='Filter',
        password='admin123'
    )
    admin_profile = EmployeeProfile.objects.get(user=admin_user)
    admin_profile.org = org
    admin_profile.primary_legal_entity = legal_entity
    admin_profile.role = EmployeeProfile.Role.ADMIN
    admin_profile.save()

    pending_user = User.objects.create_user(
        email='pending.filter@test.com',
        first_name='Pending',
        last_name='Filter',
        password='tmp123'
    )
    pending_profile = EmployeeProfile.objects.get(user=pending_user)
    pending_profile.org = org
    pending_profile.primary_legal_entity = legal_entity
    pending_profile.is_active = False
    pending_profile.save()

    active_user = User.objects.create_user(
        email='active.filter@test.com',
        first_name='Active',
        last_name='Filter',
        password='tmp123'
    )
    active_profile = EmployeeProfile.objects.get(user=active_user)
    active_profile.org = org
    active_profile.primary_legal_entity = legal_entity
    active_profile.is_active = False
    active_profile.save()

    pending_record = UserProvisioning.objects.create(
        org=org,
        requested_by=admin_profile,
        employee_profile=pending_profile,
        status=UserProvisioning.Status.PENDING_HR
    )
    active_record = UserProvisioning.objects.create(
        org=org,
        requested_by=admin_profile,
        employee_profile=active_profile,
        status=UserProvisioning.Status.ACTIVE
    )

    client.force_authenticate(user=admin_user)

    default_response = client.get('/api/hr/provisioning/pending/')
    assert default_response.status_code == 200
    default_rows = (
        default_response.data.get('results', default_response.data)
        if isinstance(default_response.data, dict)
        else default_response.data
    )
    assert [row['id'] for row in default_rows] == [str(pending_record.id)]

    active_only = client.get('/api/hr/provisioning/pending/?status=ACTIVE')
    assert active_only.status_code == 200
    active_rows = (
        active_only.data.get('results', active_only.data)
        if isinstance(active_only.data, dict)
        else active_only.data
    )
    assert [row['id'] for row in active_rows] == [str(active_record.id)]

    all_rows_response = client.get('/api/hr/provisioning/pending/?status=ALL')
    assert all_rows_response.status_code == 200
    all_rows = (
        all_rows_response.data.get('results', all_rows_response.data)
        if isinstance(all_rows_response.data, dict)
        else all_rows_response.data
    )
    row_ids = {row['id'] for row in all_rows}
    assert row_ids == {str(pending_record.id), str(active_record.id)}


@pytest.mark.django_db
def test_staff_directory_hr_admin_access():
    """Test that HR admin can access staff directory."""
    client = APIClient()

    org = Org.objects.create(name='Test Org Staff Dir')
    entity1 = LegalEntity.objects.create(org=org, name='Entity 1', code='ENT1')
    entity2 = LegalEntity.objects.create(org=org, name='Entity 2', code='ENT2')

    # Create HR admin
    admin = User.objects.create_user(
        email='hrstaff@test.com',
        first_name='HR',
        last_name='Admin',
        password='admin123'
    )
    admin_profile = EmployeeProfile.objects.get(user=admin)
    admin_profile.org = org
    admin_profile.primary_legal_entity = entity1
    admin_profile.role = EmployeeProfile.Role.ADMIN
    admin_profile.save()

    # Create employees in different legal entities
    emp1_user = User.objects.create_user(
        email='emp1@test.com',
        first_name='John',
        last_name='Doe',
        password='pass123'
    )
    emp1 = EmployeeProfile.objects.get(user=emp1_user)
    emp1.org = org
    emp1.primary_legal_entity = entity1
    emp1.role = EmployeeProfile.Role.EMPLOYEE
    emp1.save()

    emp2_user = User.objects.create_user(
        email='emp2@test.com',
        first_name='Jane',
        last_name='Smith',
        password='pass123'
    )
    emp2 = EmployeeProfile.objects.get(user=emp2_user)
    emp2.org = org
    emp2.primary_legal_entity = entity2
    emp2.role = EmployeeProfile.Role.EMPLOYEE
    emp2.save()

    client.force_authenticate(user=admin)

    response = client.get('/api/hr/staff-directory/')

    assert response.status_code == 200
    results = response.data.get('results', response.data) if isinstance(response.data, dict) else response.data
    assert len(results) >= 3  # At least HR admin + 2 employees


@pytest.mark.django_db
def test_staff_directory_manager_denied():
    """Test that managers cannot access staff directory (HR admin only)."""
    client = APIClient()

    org = Org.objects.create(name='Test Org Staff Deny')
    entity = LegalEntity.objects.create(org=org, name='Entity', code='ENT')

    # Create manager
    manager = User.objects.create_user(
        email='mgrstaff@test.com',
        first_name='Manager',
        last_name='User',
        password='mgr123'
    )
    manager_profile = EmployeeProfile.objects.get(user=manager)
    manager_profile.org = org
    manager_profile.primary_legal_entity = entity
    manager_profile.role = EmployeeProfile.Role.MANAGER
    manager_profile.save()

    client.force_authenticate(user=manager)

    response = client.get('/api/hr/staff-directory/')

    assert response.status_code == 403


@pytest.mark.django_db
def test_staff_directory_legal_entity_filter():
    """Test that legal entity filter works in staff directory."""
    client = APIClient()

    org = Org.objects.create(name='Test Org Filter')
    entity1 = LegalEntity.objects.create(org=org, name='Entity 1', code='ENTF1')
    entity2 = LegalEntity.objects.create(org=org, name='Entity 2', code='ENTF2')

    # Create HR admin
    admin = User.objects.create_user(
        email='hrfilter@test.com',
        first_name='HR',
        last_name='Filter',
        password='admin123'
    )
    admin_profile = EmployeeProfile.objects.get(user=admin)
    admin_profile.org = org
    admin_profile.primary_legal_entity = entity1
    admin_profile.role = EmployeeProfile.Role.ADMIN
    admin_profile.save()

    # Create employees in different legal entities
    emp1_user = User.objects.create_user(
        email='emp1f@test.com',
        first_name='Entity1',
        last_name='Employee',
        password='pass123'
    )
    emp1 = EmployeeProfile.objects.get(user=emp1_user)
    emp1.org = org
    emp1.primary_legal_entity = entity1
    emp1.role = EmployeeProfile.Role.EMPLOYEE
    emp1.save()

    emp2_user = User.objects.create_user(
        email='emp2f@test.com',
        first_name='Entity2',
        last_name='Employee',
        password='pass123'
    )
    emp2 = EmployeeProfile.objects.get(user=emp2_user)
    emp2.org = org
    emp2.primary_legal_entity = entity2
    emp2.role = EmployeeProfile.Role.EMPLOYEE
    emp2.save()

    client.force_authenticate(user=admin)

    # Filter by entity1
    response = client.get(f'/api/hr/staff-directory/?legal_entity={entity1.id}')

    assert response.status_code == 200
    results = response.data.get('results', response.data) if isinstance(response.data, dict) else response.data
    entity1_ids = [r['id'] for r in results]
    # Convert to string for comparison (API returns strings)
    assert str(emp1.id) in entity1_ids or emp1.id in entity1_ids
    assert str(emp2.id) not in entity1_ids and emp2.id not in entity1_ids


@pytest.mark.django_db
def test_staff_directory_update_employee():
    """Test that HR admin can update employee via staff directory."""
    client = APIClient()

    org = Org.objects.create(name='Test Org Update')
    entity = LegalEntity.objects.create(org=org, name='Entity', code='ENTU')

    # Create HR admin
    admin = User.objects.create_user(
        email='hrupdate@test.com',
        first_name='HR',
        last_name='Update',
        password='admin123'
    )
    admin_profile = EmployeeProfile.objects.get(user=admin)
    admin_profile.org = org
    admin_profile.primary_legal_entity = entity
    admin_profile.role = EmployeeProfile.Role.ADMIN
    admin_profile.save()

    # Create employee
    emp_user = User.objects.create_user(
        email='empupdate@test.com',
        first_name='Original',
        last_name='Name',
        password='pass123'
    )
    emp = EmployeeProfile.objects.get(user=emp_user)
    emp.org = org
    emp.primary_legal_entity = entity
    emp.role = EmployeeProfile.Role.EMPLOYEE
    emp.save()

    client.force_authenticate(user=admin)

    # Update employee
    response = client.patch(
        f'/api/hr/staff-directory/{emp.id}/',
        {'role': 'MANAGER'},
        format='json'
    )

    assert response.status_code == 200
    assert response.data['role'] == 'MANAGER'

    # Verify update in DB
    emp.refresh_from_db()
    assert emp.role == EmployeeProfile.Role.MANAGER


class HRLeaveTypeDetailSecurityTests(TestCase):
    """Security tests for HR leave type detail endpoint."""

    def setUp(self):
        self.api_client = APIClient()

        self.org = Org.objects.create(name='Leave Org A')
        self.legal_entity = LegalEntity.objects.create(
            org=self.org,
            name='Leave Entity A',
            code='LEA'
        )
        self.admin_user = User.objects.create_user(
            email='leave-admin-a@example.com',
            first_name='Leave',
            last_name='AdminA',
            password='admin123'
        )
        self.admin = EmployeeProfile.objects.get(user=self.admin_user)
        self.admin.org = self.org
        self.admin.primary_legal_entity = self.legal_entity
        self.admin.role = EmployeeProfile.Role.ADMIN
        self.admin.save()

        self.other_org = Org.objects.create(name='Leave Org B')
        self.other_legal_entity = LegalEntity.objects.create(
            org=self.other_org,
            name='Leave Entity B',
            code='LEB'
        )
        self.other_admin_user = User.objects.create_user(
            email='leave-admin-b@example.com',
            first_name='Leave',
            last_name='AdminB',
            password='admin123'
        )
        self.other_admin = EmployeeProfile.objects.get(user=self.other_admin_user)
        self.other_admin.org = self.other_org
        self.other_admin.primary_legal_entity = self.other_legal_entity
        self.other_admin.role = EmployeeProfile.Role.ADMIN
        self.other_admin.save()

        self.other_leave_type = LeaveType.objects.create(
            org=self.other_org,
            name='Compassionate',
            default_allowance_days=5,
        )

    def test_leave_type_detail_is_scoped_to_requester_org(self):
        """Org admins must not access leave types from another organization."""
        self.api_client.force_authenticate(user=self.admin_user)
        response = self.api_client.get(f'/api/hr/leave/types/{self.other_leave_type.id}/')
        self.assertEqual(response.status_code, 404)


class WeeklyFlightViewTests(TestCase):
    """Tests for weekly flight endpoints."""

    def setUp(self):
        self.api_client = APIClient()

        self.org = Org.objects.create(name='Flight Org A')
        self.legal_entity = LegalEntity.objects.create(
            org=self.org,
            name='Entity A',
            code='ENTA'
        )
        self.admin_user = User.objects.create_user(
            email='flight-admin-a@example.com',
            first_name='Flight',
            last_name='AdminA',
            password='admin123'
        )
        self.admin = EmployeeProfile.objects.get(user=self.admin_user)
        self.admin.org = self.org
        self.admin.primary_legal_entity = self.legal_entity
        self.admin.role = EmployeeProfile.Role.ADMIN
        self.admin.save()

        self.employee_user = User.objects.create_user(
            email='flight-employee-a@example.com',
            first_name='Alpha',
            last_name='Employee',
            password='emp123'
        )
        self.employee = EmployeeProfile.objects.get(user=self.employee_user)
        self.employee.org = self.org
        self.employee.primary_legal_entity = self.legal_entity
        self.employee.role = EmployeeProfile.Role.EMPLOYEE
        self.employee.save()

        self.other_org = Org.objects.create(name='Flight Org B')
        self.other_legal_entity = LegalEntity.objects.create(
            org=self.other_org,
            name='Entity B',
            code='ENTB'
        )
        self.other_admin_user = User.objects.create_user(
            email='flight-admin-b@example.com',
            first_name='Flight',
            last_name='AdminB',
            password='admin123'
        )
        self.other_admin = EmployeeProfile.objects.get(user=self.other_admin_user)
        self.other_admin.org = self.other_org
        self.other_admin.primary_legal_entity = self.other_legal_entity
        self.other_admin.role = EmployeeProfile.Role.ADMIN
        self.other_admin.save()

        self.other_employee_user = User.objects.create_user(
            email='flight-employee-b@example.com',
            first_name='Beta',
            last_name='Employee',
            password='emp123'
        )
        self.other_employee = EmployeeProfile.objects.get(user=self.other_employee_user)
        self.other_employee.org = self.other_org
        self.other_employee.primary_legal_entity = self.other_legal_entity
        self.other_employee.role = EmployeeProfile.Role.EMPLOYEE
        self.other_employee.save()

        self.week_start = date(2026, 2, 23)  # Monday
        self.org_a_flight = WeeklyFlight.objects.create(
            org=self.org,
            week_start=self.week_start,
            employee=self.employee,
            employee_name=self.employee.user.get_full_name(),
            destination='Lagos',
            cost='100000.00',
        )
        self.org_b_flight = WeeklyFlight.objects.create(
            org=self.other_org,
            week_start=self.week_start,
            employee=self.other_employee,
            employee_name=self.other_employee.user.get_full_name(),
            destination='Abuja',
            cost='120000.00',
        )

    def test_flight_detail_is_scoped_to_requester_org(self):
        """Test org admins cannot access another org's flight detail."""
        self.api_client.force_authenticate(user=self.admin_user)
        response = self.api_client.get(f'/api/hr/flights/{self.org_b_flight.id}/')
        self.assertEqual(response.status_code, 404)

    def test_create_flight_sets_org_and_employee_name(self):
        """Test POST /api/hr/flights/ sets required model fields."""
        self.api_client.force_authenticate(user=self.admin_user)
        payload = {
            'week_start': self.week_start.isoformat(),
            'employee': str(self.employee.id),
            'destination': 'Port Harcourt',
            'cost': '50000.00',
        }

        response = self.api_client.post('/api/hr/flights/', payload, format='json')
        self.assertEqual(response.status_code, 201)
        self.assertIn('id', response.data)

        created = WeeklyFlight.objects.get(id=response.data['id'])
        self.assertEqual(created.org, self.org)
        self.assertEqual(created.employee, self.employee)
        self.assertEqual(created.employee_name, self.employee.user.get_full_name())
        self.assertEqual(created.week_start, self.week_start)

    def test_create_flight_rejects_cross_org_employee(self):
        """Test POST /api/hr/flights/ rejects employee from another org."""
        self.api_client.force_authenticate(user=self.admin_user)
        payload = {
            'week_start': self.week_start.isoformat(),
            'employee': str(self.other_employee.id),
            'destination': 'Kano',
            'cost': '35000.00',
        }

        response = self.api_client.post('/api/hr/flights/', payload, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('employee', response.data)
