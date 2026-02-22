"""Tests for hr views."""
import pytest
from django.test import TestCase
from datetime import date, timedelta
from rest_framework.test import APIClient
from core.models import Assignment, EmployeeProfile, Client, Project, LegalEntity, Org, User
from django.urls import reverse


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


@pytest.mark.django_db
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
