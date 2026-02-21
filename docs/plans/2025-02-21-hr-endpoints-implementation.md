# HR Endpoints Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Add cross-org staff directory, bulk assignment creation with GPS tracking, and HR/IT collaborative user provisioning workflows.

**Architecture:** Extend existing HR module with new models (UserProvisioning), permission class (IsITStaff), and API endpoints. All changes follow existing Django REST Framework patterns and reuse the audit app for logging.

**Tech Stack:** Django 4.2, Django REST Framework 3.14, PostgreSQL, drf-spectacular for OpenAPI docs

---

## Task 1: Add `is_it_staff` Field to EmployeeProfile

**Files:**
- Modify: `core/models.py:102-134` (EmployeeProfile model)
- Create: `core/migrations/000X_add_is_it_staff.py` (schema migration)
- Create: `core/migrations/000Y_set_david_as_it_staff.py` (data migration)
- Test: `hr/tests/test_views.py` (add test for is_it_staff filtering)

**Step 1: Add field to model**

Open `core/models.py` and add the `is_it_staff` field after line 125 (after `role` field):

```python
is_it_staff = models.BooleanField(default=False)
```

**Step 2: Create schema migration**

Run: `python manage.py makemigrations core`

Expected: New migration file created like `core/migrations/000X_add_is_it_staff.py`

**Step 3: Create data migration for David**

Run: `python manage.py makemigrations core --empty --name set_david_as_it_staff`

This creates `core/migrations/000Y_set_david_as_it_staff.py`. Edit it:

```python
from django.db import migrations

def set_david_as_it_staff(apps, schema_editor):
    """Set is_it_staff=True for David (admin@yemisub.com)."""
    User = apps.get_model('core', 'User')
    EmployeeProfile = apps.get_model('core', 'EmployeeProfile')

    try:
        david = User.objects.filter(email='admin@yemisub.com').first()
        if david and hasattr(david, 'employee_profile'):
            david.employee_profile.is_it_staff = True
            david.employee_profile.save()
    except Exception:
        # Fail silently if David doesn't exist in test environments
        pass

def reverse_set_david_as_it_staff(apps, schema_editor):
    """Reverse: Set is_it_staff=False for David."""
    User = apps.get_model('core', 'User')
    EmployeeProfile = apps.get_model('core', 'EmployeeProfile')

    try:
        david = User.objects.filter(email='admin@yemisub.com').first()
        if david and hasattr(david, 'employee_profile'):
            david.employee_profile.is_it_staff = False
            david.employee_profile.save()
    except Exception:
        pass

class Migration(migrations.Migration):

    dependencies = [
        ('core', '000X_add_is_it_staff'),  # Replace with actual migration number
    ]

    operations = [
        migrations.RunPython(set_david_as_it_staff, reverse_set_david_as_it_staff),
    ]
```

**Step 4: Run migrations**

Run: `python manage.py migrate core`

Expected: Output shows migrations applied successfully

**Step 5: Write test for is_it_staff field**

Add to `hr/tests/test_views.py`:

```python
def test_employee_has_is_it_staff_field(db):
    """Test that EmployeeProfile has is_it_staff field with default False."""
    from core.models import EmployeeProfile, User
    from django.contrib.auth import get_user_model

    User = get_user_model()
    user = User.objects.create_user(
        email='test@example.com',
        first_name='Test',
        last_name='User',
        password='testpass123'
    )
    # Get org from existing employee or create
    org = EmployeeProfile.objects.first().org if EmployeeProfile.objects.exists() else None
    if not org:
        from core.models import Org
        org = Org.objects.create(name='Test Org')

    profile = EmployeeProfile.objects.create(
        user=user,
        org=org,
        primary_legal_entity=EmployeeProfile.objects.first().primary_legal_entity if EmployeeProfile.objects.exists() else None,
        role=EmployeeProfile.Role.EMPLOYEE
    )

    assert hasattr(profile, 'is_it_staff')
    assert profile.is_it_staff is False  # Default value
```

**Step 6: Run test**

Run: `pytest hr/tests/test_views.py::test_employee_has_is_it_staff_field -v`

Expected: PASS

**Step 7: Commit**

```bash
git add core/models.py core/migrations/
git commit -m "feat(core): add is_it_staff field to EmployeeProfile"
```

---

## Task 2: Create IsITStaff Permission Class

**Files:**
- Modify: `core/permissions.py` (add new permission class at end)
- Test: `hr/tests/test_views.py` (add permission tests)

**Step 1: Add IsITStaff permission class**

Add to the end of `core/permissions.py`:

```python
class IsITStaff(permissions.BasePermission):
    """
    Permission to check if user is IT staff (is_it_staff=True).
    Used for user provisioning workflows where IT can create users pending HR approval.
    """

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False

        employee = get_fresh_employee_profile(request.user)
        if not employee:
            return False

        return getattr(employee, 'is_it_staff', False)
```

**Step 2: Write test for IsITStaff permission**

Add to `hr/tests/test_views.py`:

```python
import pytest
from rest_framework.test import APIRequestFactory
from core.permissions import IsITStaff
from core.models import EmployeeProfile, User, Org

@pytest.mark.django_db
def test_is_it_staff_permission_allows_it_user():
    """Test that IsITStaff permission allows users with is_it_staff=True."""
    factory = APIRequestFactory()
    request = factory.get('/api/test/')

    # Create IT user
    org = Org.objects.create(name='Test Org')
    from core.models import LegalEntity, Department
    legal_entity = LegalEntity.objects.create(org=org, name='Test Entity', code='TEST')
    user = User.objects.create_user(
        email='it@example.com',
        first_name='IT',
        last_name='User',
        password='testpass123'
    )
    profile = EmployeeProfile.objects.create(
        user=user,
        org=org,
        primary_legal_entity=legal_entity,
        role=EmployeeProfile.Role.EMPLOYEE,
        is_it_staff=True
    )
    request.user = user

    permission = IsITStaff()
    assert permission.has_permission(request, None) is True

@pytest.mark.django_db
def test_is_it_staff_permission_denies_non_it_user():
    """Test that IsITStaff permission denies users with is_it_staff=False."""
    factory = APIRequestFactory()
    request = factory.get('/api/test/')

    org = Org.objects.create(name='Test Org')
    from core.models import LegalEntity
    legal_entity = LegalEntity.objects.create(org=org, name='Test Entity', code='TEST')
    user = User.objects.create_user(
        email='hr@example.com',
        first_name='HR',
        last_name='User',
        password='testpass123'
    )
    profile = EmployeeProfile.objects.create(
        user=user,
        org=org,
        primary_legal_entity=legal_entity,
        role=EmployeeProfile.Role.ADMIN,
        is_it_staff=False
    )
    request.user = user

    permission = IsITStaff()
    assert permission.has_permission(request, None) is False
```

**Step 3: Run tests**

Run: `pytest hr/tests/test_views.py::test_is_it_staff_permission -v`

Expected: Both tests PASS

**Step 4: Commit**

```bash
git add core/permissions.py hr/tests/test_views.py
git commit -m "feat(core): add IsITStaff permission class"
```

---

## Task 3: Add Assignment Location Fields

**Files:**
- Modify: `core/models.py:187-210` (Assignment model)
- Create: `core/migrations/000Z_add_assignment_location_fields.py`
- Modify: `hr/serializers.py` (update Assignment serializers)
- Test: `hr/tests/test_serializers.py`

**Step 1: Add fields to Assignment model**

Open `core/models.py` and add after line 202 (after `is_active` field):

```python
# Work location tracking
work_area = models.CharField(max_length=255, null=True, blank=True)
check_in_lat = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
check_in_lng = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
check_in_time = models.DateTimeField(null=True, blank=True)
```

**Step 2: Create migration**

Run: `python manage.py makemigrations core`

Expected: New migration `core/migrations/000Z_add_assignment_location_fields.py`

**Step 3: Run migration**

Run: `python manage.py migrate core`

**Step 4: Update serializers**

Open `hr/serializers.py` and update the `HRAssignmentSerializer` Meta class to include new fields (around line 189):

```python
class HRAssignmentSerializer(AssignmentSerializer):
    """Extended serializer for HR assignment management with enriched fields."""
    employee_email = serializers.CharField(source='employee.user.email', read_only=True)
    legal_entity_name = serializers.CharField(source='legal_entity.name', read_only=True)

    duration_days = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()

    class Meta(AssignmentSerializer.Meta):
        fields = AssignmentSerializer.Meta.fields + [
            'employee_email', 'legal_entity_name', 'duration_days', 'status',
            'work_area', 'check_in_lat', 'check_in_lng', 'check_in_time'
        ]
```

Also update `HRAssignmentCreateSerializer` Meta class fields (around line 230):

```python
class Meta:
    model = Assignment
    fields = [
        'employee', 'legal_entity', 'client', 'project', 'site',
        'policy', 'start_date', 'end_date', 'is_active',
        'work_area'  # Add work_area for bulk creation
    ]
```

**Step 5: Write test for new fields**

Add to `hr/tests/test_serializers.py`:

```python
@pytest.mark.django_db
def test_assignment_has_location_fields():
    """Test that Assignment supports work_area and GPS tracking fields."""
    from core.models import Assignment, EmployeeProfile, User, Org, Client, Project, LegalEntity
    from datetime import date

    org = Org.objects.create(name='Test Org')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='ENT')
    client = Client.objects.create(org=org, name='Test Client')
    project = Project.objects.create(org=org, client=client, name='Test Project')

    user = User.objects.create_user(
        email='test@example.com',
        first_name='Test',
        last_name='User',
        password='pass123'
    )
    employee = EmployeeProfile.objects.create(
        user=user,
        org=org,
        primary_legal_entity=legal_entity,
        role=EmployeeProfile.Role.EMPLOYEE
    )

    assignment = Assignment.objects.create(
        org=org,
        employee=employee,
        legal_entity=legal_entity,
        client=client,
        project=project,
        work_area='Building 3, Room 205',
        check_in_lat=40.7128,
        check_in_lng=-74.0060
    )

    assert assignment.work_area == 'Building 3, Room 205'
    assert float(assignment.check_in_lat) == 40.7128
    assert float(assignment.check_in_lng) == -74.0060
```

**Step 6: Run tests**

Run: `pytest hr/tests/test_serializers.py::test_assignment_has_location_fields -v`

Expected: PASS

**Step 7: Commit**

```bash
git add core/models.py core/migrations/ hr/serializers.py hr/tests/test_serializers.py
git commit -m "feat(assignments): add work_area and GPS tracking fields"
```

---

## Task 4: Create Bulk Assignment Endpoint

**Files:**
- Modify: `hr/serializers.py` (add bulk serializer)
- Modify: `hr/views.py` (add bulk view)
- Modify: `hr/urls.py` (add bulk route)
- Test: `hr/tests/test_views.py`

**Step 1: Add bulk assignment serializer**

Add to the end of `hr/serializers.py`:

```python
class HRAssignmentBulkCreateSerializer(serializers.Serializer):
    """Serializer for bulk creating assignments."""
    employee_ids = serializers.ListField(
        child=serializers.UUIDField(),
        min_length=1,
        max_length=50,
        help_text="List of employee IDs to assign"
    )
    client_id = serializers.UUIDField(help_text="Client ID for the assignment")
    project_id = serializers.UUIDField(help_text="Project ID for the assignment")
    site_id = serializers.UUIDField(required=False, allow_null=True, help_text="Optional site ID")
    work_area = serializers.CharField(required=False, allow_null=True, allow_blank=True, max_length=255)
    start_date = serializers.DateField(required=False, allow_null=True)
    end_date = serializers.DateField(required=False, allow_null=True)
    policy = serializers.ChoiceField(
        choices=Assignment.Policy.choices,
        default=Assignment.Policy.CAPTURE_ONLY
    )

    def validate_employee_ids(self, value):
        """Validate that all employee IDs exist and belong to the org."""
        request = self.context.get('request')
        if not request:
            raise serializers.ValidationError("Request context not available")

        org = request.user.employee_profile.org
        existing_ids = set(
            EmployeeProfile.objects.filter(
                id__in=value,
                org=org
            ).values_list('id', flat=True)
        )

        invalid_ids = set(value) - existing_ids
        if invalid_ids:
            raise serializers.ValidationError(
                f"Invalid employee IDs: {[str(i) for i in invalid_ids]}"
            )

        return value

    def validate(self, attrs):
        """Validate end_date >= start_date."""
        start_date = attrs.get('start_date')
        end_date = attrs.get('end_date')

        if start_date and end_date and end_date < start_date:
            raise serializers.ValidationError({
                'end_date': 'End date cannot be before start date.'
            })

        return attrs


class HRAssignmentBulkResponseSerializer(serializers.Serializer):
    """Serializer for bulk assignment creation response."""
    created = serializers.ListField(child=serializers.UUIDField())
    failed = serializers.ListField(
        child=serializers.DictField(),
        required=False,
        allow_empty=True
    )
```

**Step 2: Add bulk assignment view**

Add to the end of `hr/views.py`:

```python
class HRAssignmentBulkCreateView(generics.GenericAPIView):
    """
    Bulk create assignments for multiple employees (HR Admin only).
    Creates the same assignment for multiple employees in a single transaction.
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = HRAssignmentBulkCreateSerializer

    @extend_schema(
        summary='Bulk create assignments',
        description='Create the same assignment for multiple employees (HR Admin only)',
        responses={201: HRAssignmentBulkResponseSerializer}
    )
    def post(self, request, *args, **kwargs):
        """Bulk create assignments with transaction support."""
        from django.db import transaction
        from core.models import Client, Project, ClientSite

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data
        org = request.user.employee_profile.org

        # Validate client and project exist
        try:
            client = Client.objects.get(id=data['client_id'], org=org)
        except Client.DoesNotExist:
            return Response(
                {'error': 'Client not found'},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            project = Project.objects.get(id=data['project_id'], org=org, client=client)
        except Project.DoesNotExist:
            return Response(
                {'error': 'Project not found or does not belong to the specified client'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Validate site if provided
        site = None
        if data.get('site_id'):
            try:
                site = ClientSite.objects.get(id=data['site_id'], org=org, client=client)
            except ClientSite.DoesNotExist:
                return Response(
                    {'error': 'Site not found or does not belong to the specified client'},
                    status=status.HTTP_400_BAD_REQUEST
                )

        employee_ids = data['employee_ids']
        created_ids = []

        try:
            with transaction.atomic():
                for employee_id in employee_ids:
                    assignment = Assignment.objects.create(
                        org=org,
                        employee_id=employee_id,
                        legal_entity_id=request.user.employee_profile.primary_legal_entity_id,
                        client=client,
                        project=project,
                        site=site,
                        work_area=data.get('work_area'),
                        start_date=data.get('start_date'),
                        end_date=data.get('end_date'),
                        policy=data.get('policy', Assignment.Policy.CAPTURE_ONLY),
                        is_active=True
                    )
                    created_ids.append(assignment.id)

        except Exception as e:
            return Response(
                {'error': f'Failed to create assignments: {str(e)}'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

        # Return created assignment IDs
        response_serializer = HRAssignmentBulkResponseSerializer({
            'created': created_ids,
            'failed': []
        })
        return Response(
            response_serializer.data,
            status=status.HTTP_201_CREATED
        )
```

Also update the imports at the top of `hr/views.py` to include the new serializers:

```python
from .serializers import (
    HRPeopleSerializer,
    HRPeopleUpdateSerializer,
    HRLeaveTypeSerializer,
    HRLeaveBalanceDetailSerializer,
    HRLeaveBalanceAdjustSerializer,
    HRAssignmentSerializer,
    HRAssignmentCreateSerializer,
    HRAssignmentUpdateSerializer,
    HREndAssignmentSerializer,
    HRAssignmentBulkCreateSerializer,
    HRAssignmentBulkResponseSerializer,
)
```

**Step 3: Add URL route**

Add to `hr/urls.py` after the assignments routes (around line 27):

```python
# Bulk Assignment Management
path('assignments/bulk/', views.HRAssignmentBulkCreateView.as_view(), name='hr_assignment_bulk_create'),
```

**Step 4: Write test for bulk assignment**

Add to `hr/tests/test_views.py`:

```python
import pytest
from rest_framework.test import APIClient
from core.models import Assignment, EmployeeProfile, User, Org, Client, Project, LegalEntity

@pytest.mark.django_db
def test_bulk_create_assignments_as_admin():
    """Test that HR admin can bulk create assignments."""
    client = APIClient()

    # Setup
    org = Org.objects.create(name='Test Org')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='ENT')
    client_obj = Client.objects.create(org=org, name='Test Client')
    project = Project.objects.create(org=org, client=client_obj, name='Test Project')

    # Create admin user
    admin_user = User.objects.create_user(
        email='admin@test.com',
        first_name='Admin',
        last_name='User',
        password='admin123'
    )
    admin_profile = EmployeeProfile.objects.create(
        user=admin_user,
        org=org,
        primary_legal_entity=legal_entity,
        role=EmployeeProfile.Role.ADMIN
    )

    # Create employees
    employees = []
    for i in range(3):
        user = User.objects.create_user(
            email=f'employee{i}@test.com',
            first_name=f'Emp{i}',
            last_name='User',
            password='emp123'
        )
        employees.append(EmployeeProfile.objects.create(
            user=user,
            org=org,
            primary_legal_entity=legal_entity,
            role=EmployeeProfile.Role.EMPLOYEE
        ))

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
```

**Step 5: Run tests**

Run: `pytest hr/tests/test_views.py::test_bulk_create_assignments_as_admin -v`

Expected: PASS

**Step 6: Commit**

```bash
git add hr/serializers.py hr/views.py hr/urls.py hr/tests/test_views.py
git commit -m "feat(hr): add bulk assignment creation endpoint"
```

---

## Task 5: Create UserProvisioning Model

**Files:**
- Create: `hr/models.py` (new file with UserProvisioning model)
- Create: `hr/migrations/0001_initial.py` (UserProvisioning migration)
- Test: `hr/tests/test_models.py` (new file)

**Step 1: Create hr/models.py**

Create new file `hr/models.py`:

```python
"""Models for HR module."""
from django.db import models
from core.models import AbstractBaseModel, EmployeeProfile


class UserProvisioning(AbstractBaseModel):
    """
    User provisioning request for HR/IT collaborative user creation.

    When IT creates a user, the request goes to PENDING_HR status.
    When HR creates a user, the request goes directly to ACTIVE status.
    """
    class Status(models.TextChoices):
        PENDING_HR = 'PENDING_HR', 'Pending HR Approval'
        ACTIVE = 'ACTIVE', 'Active'
        REJECTED = 'REJECTED', 'Rejected'

    requested_by = models.ForeignKey(
        EmployeeProfile,
        on_delete=models.CASCADE,
        related_name='provisioning_requests'
    )
    employee_profile = models.OneToOneField(
        EmployeeProfile,
        on_delete=models.CASCADE,
        related_name='provisioning'
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING_HR
    )
    approved_by = models.ForeignKey(
        EmployeeProfile,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='approved_provisionings'
    )
    notes = models.TextField(blank=True)
    approved_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"{self.employee_profile.user.email} - {self.status}"

    class Meta:
        db_table = 'user_provisioning'
        verbose_name = 'User Provisioning'
        verbose_name_plural = 'User Provisioning'
```

**Step 2: Create migration**

Run: `python manage.py makemigrations hr`

Expected: Creates `hr/migrations/0001_initial.py`

**Step 3: Run migration**

Run: `python manage.py migrate hr`

**Step 4: Write model tests**

Create new file `hr/tests/test_models.py`:

```python
import pytest
from hr.models import UserProvisioning
from core.models import EmployeeProfile, User, Org, LegalEntity

@pytest.mark.django_db
def test_user_provisioning_status_pending():
    """Test that new UserProvisioning defaults to PENDING_HR."""
    org = Org.objects.create(name='Test Org')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='ENT')

    # Create requester (IT staff)
    requester = User.objects.create_user(
        email='it@test.com',
        first_name='IT',
        last_name='User',
        password='pass123'
    )
    requester_profile = EmployeeProfile.objects.create(
        user=requester,
        org=org,
        primary_legal_entity=legal_entity,
        role=EmployeeProfile.Role.EMPLOYEE,
        is_it_staff=True
    )

    # Create employee profile
    employee = User.objects.create_user(
        email='new@test.com',
        first_name='New',
        last_name='User',
        password='pass123'
    )
    employee_profile = EmployeeProfile.objects.create(
        user=employee,
        org=org,
        primary_legal_entity=legal_entity,
        role=EmployeeProfile.Role.EMPLOYEE
    )

    provisioning = UserProvisioning.objects.create(
        org=org,
        requested_by=requester_profile,
        employee_profile=employee_profile,
        status=UserProvisioning.Status.PENDING_HR
    )

    assert provisioning.status == UserProvisioning.Status.PENDING_HR
    assert str(provisioning) == f"{employee.email} - {provisioning.status}"
```

**Step 5: Run tests**

Run: `pytest hr/tests/test_models.py -v`

Expected: PASS

**Step 6: Commit**

```bash
git add hr/models.py hr/migrations/ hr/tests/test_models.py
git commit -m "feat(hr): add UserProvisioning model"
```

---

## Task 6: Create User Provisioning Views and Serializers

**Files:**
- Modify: `hr/serializers.py` (add provisioning serializers)
- Modify: `hr/views.py` (add provisioning views)
- Modify: `hr/urls.py` (add provisioning routes)
- Test: `hr/tests/test_views.py`

**Step 1: Add provisioning serializers**

Add to the end of `hr/serializers.py`:

```python
# User Provisioning serializers
from hr.models import UserProvisioning

class UserProvisioningSerializer(serializers.ModelSerializer):
    """Serializer for UserProvisioning model."""
    requested_by_name = serializers.CharField(source='requested_by.user.get_full_name', read_only=True)
    employee_name = serializers.CharField(source='employee_profile.user.get_full_name', read_only=True)
    employee_email = serializers.CharField(source='employee_profile.user.email', read_only=True)
    approved_by_name = serializers.CharField(source='approved_by.user.get_full_name', read_only=True, allow_null=True)

    class Meta:
        model = UserProvisioning
        fields = [
            'id', 'status', 'requested_by', 'requested_by_name',
            'employee_profile', 'employee_name', 'employee_email',
            'approved_by', 'approved_by_name', 'notes', 'approved_at',
            'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'approved_by', 'approved_at', 'created_at', 'updated_at']


class CreateUserRequestSerializer(serializers.Serializer):
    """Serializer for creating user provisioning requests."""
    email = serializers.EmailField(required=True, help_text="User's email address")
    first_name = serializers.CharField(required=True, max_length=150)
    last_name = serializers.CharField(required=True, max_length=150)
    department_id = serializers.UUIDField(required=False, allow_null=True)
    legal_entity_id = serializers.UUIDField(required=True)
    role = serializers.ChoiceField(
        choices=EmployeeProfile.Role.choices,
        default=EmployeeProfile.Role.EMPLOYEE
    )
    is_it_staff = serializers.BooleanField(default=False)
    notes = serializers.CharField(required=False, allow_blank=True, max_length=500)

    def validate_email(self, value):
        """Validate email is not already in use."""
    User = get_user_model()
        if User.objects.filter(email=value.lower()).exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return value.lower()

    def validate_legal_entity_id(self, value):
        """Validate legal_entity belongs to the org."""
        request = self.context.get('request')
        if not request:
            raise serializers.ValidationError("Request context not available")

        from core.models import LegalEntity
        org = request.user.employee_profile.org

        if not LegalEntity.objects.filter(id=value, org=org).exists():
            raise serializers.ValidationError("Legal entity not found in your organization.")

        return value

    def validate_department_id(self, value):
        """Validate department belongs to the org if provided."""
        if value is None:
            return value

        request = self.context.get('request')
        if not request:
            raise serializers.ValidationError("Request context not available")

        from core.models import Department
        org = request.user.employee_profile.org

        if not Department.objects.filter(id=value, org__org=org).exists():
            raise serializers.ValidationError("Department not found in your organization.")

        return value


class ProvisioningApproveSerializer(serializers.Serializer):
    """Serializer for approving a provisioning request."""
    notes = serializers.CharField(required=False, allow_blank=True, max_length=500)
```

**Step 2: Add provisioning views**

Add to the end of `hr/views.py`:

```python
# Import at top
from hr.models import UserProvisioning
from django.contrib.auth import get_user_model
from django.utils import timezone

class ProvisioningCreateView(generics.GenericAPIView):
    """
    Create a new user provisioning request (HR/IT staff).
    - HR users: Creates active user directly
    - IT users: Creates pending user requiring HR approval
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]
    serializer_class = CreateUserRequestSerializer

    @extend_schema(
        summary='Create user provisioning request',
        description='Create a new user (HR creates active, IT creates pending approval)',
        responses={201: UserProvisioningSerializer}
    )
    def post(self, request, *args, **kwargs):
        """Create user and provisioning record."""
        from audit.services import log_action

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data
        requester = request.user.employee_profile
        org = requester.org

        # Determine status based on requester role
        from core.permissions import IsITStaff
        is_it = requester.is_it_staff

        # Create User
        User = get_user_model()
        user = User.objects.create_user(
            email=data['email'],
            first_name=data['first_name'],
            last_name=data['last_name'],
            password=User.objects.make_random_password()  # User will set via email link
        )

        # Create EmployeeProfile
        from core.models import LegalEntity, Department
        legal_entity = LegalEntity.objects.get(id=data['legal_entity_id'])
        department = None
        if data.get('department_id'):
            department = Department.objects.get(id=data['department_id'])

        employee_profile = EmployeeProfile.objects.create(
            user=user,
            org=org,
            primary_legal_entity=legal_entity,
            department=department,
            role=data.get('role', EmployeeProfile.Role.EMPLOYEE),
            is_it_staff=data.get('is_it_staff', False),
            is_active=is_it is False  # Active immediately for HR, pending for IT
        )

        # Determine status
        if is_it:
            status = UserProvisioning.Status.PENDING_HR
            employee_profile.is_active = False
            employee_profile.save()
        else:
            status = UserProvisioning.Status.ACTIVE

        # Create provisioning record
        provisioning = UserProvisioning.objects.create(
            org=org,
            requested_by=requester,
            employee_profile=employee_profile,
            status=status,
            notes=data.get('notes', ''),
            approved_by=None if is_it else requester,
            approved_at=timezone.now() if not is_it else None
        )

        # Audit log
        log_action(
            org=org,
            actor=requester,
            action='create_user_provisioning',
            entity_type='UserProvisioning',
            entity_id=provisioning.id,
            before={},
            after={
                'email': user.email,
                'role': employee_profile.role,
                'status': status,
                'created_by_it': is_it
            }
        )

        response_serializer = UserProvisioningSerializer(provisioning)
        return Response(
            response_serializer.data,
            status=status.HTTP_201_CREATED
        )


class ProvisioningPendingListView(generics.ListAPIView):
    """
    List pending provisioning requests for HR approval.
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = UserProvisioningSerializer

    @extend_schema(
        summary='List pending provisioning requests',
        description='List all pending HR approval requests'
    )
    def get_queryset(self):
        employee = self.request.user.employee_profile
        return UserProvisioning.objects.filter(
            org=employee.org,
            status=UserProvisioning.Status.PENDING_HR
        ).select_related(
            'requested_by__user',
            'employee_profile__user'
        ).order_by('-created_at')


class ProvisioningApproveView(generics.GenericAPIView):
    """
    Approve or reject a provisioning request (HR Admin only).
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = ProvisioningApproveSerializer

    @extend_schema(
        summary='Approve provisioning request',
        description='Approve a pending user provisioning request'
    )
    def post(self, request, id):
        """Approve a provisioning request."""
        from audit.services import log_action

        hr_employee = request.user.employee_profile

        try:
            provisioning = UserProvisioning.objects.get(
                id=id,
                org=hr_employee.org,
                status=UserProvisioning.Status.PENDING_HR
            )
        except UserProvisioning.DoesNotExist:
            return Response(
                {'error': 'Pending provisioning request not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        # Update status
        provisioning.status = UserProvisioning.Status.ACTIVE
        provisioning.approved_by = hr_employee
        provisioning.approved_at = timezone.now()
        provisioning.save()

        # Activate employee
        provisioning.employee_profile.is_active = True
        provisioning.employee_profile.save()

        # Audit log
        log_action(
            org=hr_employee.org,
            actor=hr_employee,
            action='approve_user_provisioning',
            entity_type='UserProvisioning',
            entity_id=provisioning.id,
            before={'status': UserProvisioning.Status.PENDING_HR},
            after={'status': UserProvisioning.Status.ACTIVE}
        )

        response_serializer = UserProvisioningSerializer(provisioning)
        return Response(response_serializer.data)


class ProvisioningRejectView(generics.GenericAPIView):
    """
    Reject a provisioning request (HR Admin only).
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = ProvisioningApproveSerializer

    @extend_schema(
        summary='Reject provisioning request',
        description='Reject a pending user provisioning request'
    )
    def post(self, request, id):
        """Reject a provisioning request."""
        from audit.services import log_action

        hr_employee = request.user.employee_profile

        try:
            provisioning = UserProvisioning.objects.get(
                id=id,
                org=hr_employee.org,
                status=UserProvisioning.Status.PENDING_HR
            )
        except UserProvisioning.DoesNotExist:
            return Response(
                {'error': 'Pending provisioning request not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        # Update status
        old_status = provisioning.status
        provisioning.status = UserProvisioning.Status.REJECTED
        provisioning.notes += f"\n\nRejection reason: {serializer.validated_data.get('notes', 'No reason provided')}"
        provisioning.save()

        # Deactivate employee
        provisioning.employee_profile.is_active = False
        provisioning.employee_profile.save()

        # Audit log
        log_action(
            org=hr_employee.org,
            actor=hr_employee,
            action='reject_user_provisioning',
            entity_type='UserProvisioning',
            entity_id=provisioning.id,
            before={'status': old_status},
            after={'status': UserProvisioning.Status.REJECTED}
        )

        response_serializer = UserProvisioningSerializer(provisioning)
        return Response(response_serializer.data)
```

Update imports at top of `hr/views.py`:

```python
from .serializers import (
    # ... existing imports ...
    HRAssignmentBulkCreateSerializer,
    HRAssignmentBulkResponseSerializer,
    UserProvisioningSerializer,
    CreateUserRequestSerializer,
    ProvisioningApproveSerializer,
)
```

**Step 3: Add URL routes**

Add to `hr/urls.py`:

```python
# User Provisioning (HR + IT workflow)
path('provisioning/create/', views.ProvisioningCreateView.as_view(), name='hr_provisioning_create'),
path('provisioning/pending/', views.ProvisioningPendingListView.as_view(), name='hr_provisioning_pending'),
path('provisioning/<uuid:id>/approve/', views.ProvisioningApproveView.as_view(), name='hr_provisioning_approve'),
path('provisioning/<uuid:id>/reject/', views.ProvisioningRejectView.as_view(), name='hr_provisioning_reject'),
```

**Step 4: Write tests**

Add to `hr/tests/test_views.py`:

```python
@pytest.mark.django_db
def test_hr_creates_active_user():
    """Test that HR user creation results in ACTIVE status."""
    client = APIClient()

    org = Org.objects.create(name='Test Org')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='ENT')

    # Create HR admin
    admin = User.objects.create_user(
        email='hr@test.com',
        first_name='HR',
        last_name='Admin',
        password='admin123'
    )
    admin_profile = EmployeeProfile.objects.create(
        user=admin,
        org=org,
        primary_legal_entity=legal_entity,
        role=EmployeeProfile.Role.ADMIN,
        is_it_staff=False
    )

    client.force_authenticate(user=admin)

    response = client.post(
        '/api/hr/provisioning/create/',
        {
            'email': 'newuser@test.com',
            'first_name': 'New',
            'last_name': 'User',
            'legal_entity_id': str(legal_entity.id),
            'role': 'EMPLOYEE'
        },
        format='json'
    )

    assert response.status_code == 201
    assert response.data['status'] == 'ACTIVE'
    assert response.data['employee_email'] == 'newuser@test.com'


@pytest.mark.django_db
def test_it_creates_pending_user():
    """Test that IT user creation results in PENDING_HR status."""
    client = APIClient()

    org = Org.objects.create(name='Test Org')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='ENT')

    # Create IT user
    it_user = User.objects.create_user(
        email='it@test.com',
        first_name='IT',
        last_name='User',
        password='it123'
    )
    it_profile = EmployeeProfile.objects.create(
        user=it_user,
        org=org,
        primary_legal_entity=legal_entity,
        role=EmployeeProfile.Role.EMPLOYEE,
        is_it_staff=True
    )

    client.force_authenticate(user=it_user)

    response = client.post(
        '/api/hr/provisioning/create/',
        {
            'email': 'newuser@test.com',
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

    org = Org.objects.create(name='Test Org')
    legal_entity = LegalEntity.objects.create(org=org, name='Entity', code='ENT')

    # Create IT user
    it_user = User.objects.create_user(
        email='it@test.com',
        first_name='IT',
        last_name='User',
        password='it123'
    )
    it_profile = EmployeeProfile.objects.create(
        user=it_user,
        org=org,
        primary_legal_entity=legal_entity,
        role=EmployeeProfile.Role.EMPLOYEE,
        is_it_staff=True
    )

    # Create HR admin
    hr_admin = User.objects.create_user(
        email='hr@test.com',
        first_name='HR',
        last_name='Admin',
        password='admin123'
    )
    hr_profile = EmployeeProfile.objects.create(
        user=hr_admin,
        org=org,
        primary_legal_entity=legal_entity,
        role=EmployeeProfile.Role.ADMIN
    )

    # IT creates user (pending)
    client.force_authenticate(user=it_user)
    create_response = client.post(
        '/api/hr/provisioning/create/',
        {
            'email': 'newuser@test.com',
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
```

**Step 5: Run tests**

Run: `pytest hr/tests/test_views.py::test_hr_creates_active_user hr/tests/test_views.py::test_it_creates_pending_user hr/tests/test_views.py::test_hr_can_approve_it_request -v`

Expected: All PASS

**Step 6: Commit**

```bash
git add hr/serializers.py hr/views.py hr/urls.py hr/tests/test_views.py
git commit -m "feat(hr): add user provisioning workflow endpoints"
```

---

## Task 7: Create Staff Directory API

**Files:**
- Modify: `hr/views.py` (add staff directory view)
- Modify: `hr/urls.py` (add staff directory routes)
- Test: `hr/tests/test_views.py`

**Step 1: Add staff directory view**

Add to `hr/views.py`:

```python
class StaffDirectoryListView(generics.ListAPIView):
    """
    Cross-organization staff directory for HR Admins.
    Shows employees across all legal entities within the organization.
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = HRPeopleSerializer

    @extend_schema(
        summary='Staff directory (cross-org)',
        description='List all employees across all legal entities (HR Admin only)'
    )
    def get_queryset(self):
        employee = self.request.user.employee_profile
        queryset = EmployeeProfile.objects.filter(
            org=employee.org
        ).select_related(
            'user', 'department', 'primary_legal_entity', 'manager__user'
        ).order_by('user__first_name', 'user__last_name', 'id')

        # Search parameter
        search = self.request.query_params.get('search', '').strip()
        if search:
            queryset = queryset.filter(
                Q(user__first_name__icontains=search) |
                Q(user__last_name__icontains=search) |
                Q(user__email__icontains=search)
            )

        # Legal entity filter
        legal_entity = self.request.query_params.get('legal_entity')
        if legal_entity:
            queryset = queryset.filter(primary_legal_entity_id=legal_entity)

        # Department filter
        department = self.request.query_params.get('department')
        if department:
            queryset = queryset.filter(department_id=department)

        # Role filter
        role = self.request.query_params.get('role')
        if role:
            queryset = queryset.filter(role=role)

        # Active status filter
        is_active = self.request.query_params.get('is_active')
        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() == 'true')

        return queryset


class StaffDirectoryDetailView(generics.RetrieveUpdateAPIView):
    """
    Staff directory detail view with editing (HR Admin only).
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]

    @extend_schema(
        summary='Get staff directory entry',
        description='Get detailed staff directory entry'
    )
    def get(self, request, id):
        """Get person details by ID."""
        employee = request.user.employee_profile

        try:
            person = EmployeeProfile.objects.get(id=id, org=employee.org)
        except EmployeeProfile.DoesNotExist:
            return Response(
                {'error': 'Employee not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = HRPeopleSerializer(person)
        return Response(serializer.data)

    @extend_schema(
        summary='Update staff directory entry',
        description='Update employee profile (HR Admin only)'
    )
    def patch(self, request, id):
        """Update person details by ID."""
        employee = request.user.employee_profile

        try:
            person = EmployeeProfile.objects.get(id=id, org=employee.org)
        except EmployeeProfile.DoesNotExist:
            return Response(
                {'error': 'Employee not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = HRPeopleUpdateSerializer(person, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated_person = serializer.save()

        response_serializer = HRPeopleSerializer(updated_person)
        return Response(response_serializer.data)
```

**Step 2: Add URL routes**

Add to `hr/urls.py`:

```python
# Staff Directory (cross-org for HR Admin)
path('staff-directory/', views.StaffDirectoryListView.as_view(), name='hr_staff_directory'),
path('staff-directory/<uuid:id>/', views.StaffDirectoryDetailView.as_view(), name='hr_staff_directory_detail'),
```

**Step 3: Write tests**

Add to `hr/tests/test_views.py`:

```python
@pytest.mark.django_db
def test_staff_directory_cross_org_access():
    """Test that HR admin can see employees across all legal entities."""
    client = APIClient()

    org = Org.objects.create(name='Test Org')
    entity1 = LegalEntity.objects.create(org=org, name='Entity 1', code='ENT1')
    entity2 = LegalEntity.objects.create(org=org, name='Entity 2', code='ENT2')

    # Create HR admin
    admin = User.objects.create_user(
        email='hr@test.com',
        first_name='HR',
        last_name='Admin',
        password='admin123'
    )
    admin_profile = EmployeeProfile.objects.create(
        user=admin,
        org=org,
        primary_legal_entity=entity1,
        role=EmployeeProfile.Role.ADMIN
    )

    # Create employees in different legal entities
    emp1 = User.objects.create_user(
        email='emp1@test.com',
        first_name='Emp',
        last_name='One',
        password='emp123'
    )
    EmployeeProfile.objects.create(
        user=emp1,
        org=org,
        primary_legal_entity=entity1,
        role=EmployeeProfile.Role.EMPLOYEE
    )

    emp2 = User.objects.create_user(
        email='emp2@test.com',
        first_name='Emp',
        last_name='Two',
        password='emp123'
    )
    EmployeeProfile.objects.create(
        user=emp2,
        org=org,
        primary_legal_entity=entity2,
        role=EmployeeProfile.Role.EMPLOYEE
    )

    client.force_authenticate(user=admin)

    # Should see both employees across legal entities
    response = client.get('/api/hr/staff-directory/')

    assert response.status_code == 200
    # Count includes admin + 2 employees = 3
    assert len(response.data) >= 2


@pytest.mark.django_db
def test_staff_directory_filter_by_legal_entity():
    """Test filtering staff directory by legal entity."""
    client = APIClient()

    org = Org.objects.create(name='Test Org')
    entity1 = LegalEntity.objects.create(org=org, name='Entity 1', code='ENT1')
    entity2 = LegalEntity.objects.create(org=org, name='Entity 2', code='ENT2')

    # Create HR admin
    admin = User.objects.create_user(
        email='hr@test.com',
        first_name='HR',
        last_name='Admin',
        password='admin123'
    )
    admin_profile = EmployeeProfile.objects.create(
        user=admin,
        org=org,
        primary_legal_entity=entity1,
        role=EmployeeProfile.Role.ADMIN
    )

    # Create employees in different legal entities
    emp1 = User.objects.create_user(
        email='emp1@test.com',
        first_name='Emp',
        last_name='One',
        password='emp123'
    )
    EmployeeProfile.objects.create(
        user=emp1,
        org=org,
        primary_legal_entity=entity1,
        role=EmployeeProfile.Role.EMPLOYEE
    )

    emp2 = User.objects.create_user(
        email='emp2@test.com',
        first_name='Emp',
        last_name='Two',
        password='emp123'
    )
    EmployeeProfile.objects.create(
        user=emp2,
        org=org,
        primary_legal_entity=entity2,
        role=EmployeeProfile.Role.EMPLOYEE
    )

    client.force_authenticate(user=admin)

    # Filter by entity1
    response = client.get(f'/api/hr/staff-directory/?legal_entity={entity1.id}')

    assert response.status_code == 200
    # Should only see employees from entity1
    for emp in response.data:
        assert emp['primary_legal_entity'] == entity1.id or emp.get('legal_entity_name') == 'Entity 1'
```

**Step 4: Run tests**

Run: `pytest hr/tests/test_views.py::test_staff_directory_cross_org_access hr/tests/test_views.py::test_staff_directory_filter_by_legal_entity -v`

Expected: Both PASS

**Step 5: Commit**

```bash
git add hr/views.py hr/urls.py hr/tests/test_views.py
git commit -m "feat(hr): add cross-org staff directory API"
```

---

## Task 8: Frontend Type Updates

**Files:**
- Modify: `frontend/src/types/index.ts`

**Step 1: Add new TypeScript interfaces**

Add to `frontend/src/types/index.ts` (or at appropriate location):

```typescript
// Staff Directory Types
export interface StaffDirectoryFilters {
  search?: string;
  legal_entity?: string;
  department?: string;
  role?: 'EMPLOYEE' | 'MANAGER' | 'ADMIN';
  is_active?: boolean;
}

export interface StaffDirectoryEdit {
  first_name?: string;
  last_name?: string;
  email?: string;
  department?: string;
  manager?: string;
  role?: 'EMPLOYEE' | 'MANAGER' | 'ADMIN';
  primary_legal_entity?: string;
  is_active?: boolean;
}

// Assignment Bulk Types
export interface BulkAssignmentRequest {
  employee_ids: string[];
  client_id: string;
  project_id: string;
  site_id?: string;
  work_area?: string;
  start_date: string;
  end_date: string;
  policy: 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';
}

export interface BulkAssignmentResponse {
  created: string[];
  failed?: Array<{ id: string; error: string }>;
}

// Assignment GPS Types
export interface AssignmentGPSData {
  work_area?: string;
  check_in_lat?: number;
  check_in_lng?: number;
  check_in_time?: string;
}

// Provisioning Types
export interface ProvisioningRequest {
  id: string;
  status: 'PENDING_HR' | 'ACTIVE' | 'REJECTED';
  requested_by: string;
  requested_by_name: string;
  employee_profile: string;
  employee_name: string;
  employee_email: string;
  approved_by?: string;
  approved_by_name?: string;
  notes?: string;
  approved_at?: string;
  created_at: string;
  updated_at: string;
}

export interface CreateUserRequest {
  email: string;
  first_name: string;
  last_name: string;
  department_id?: string;
  legal_entity_id: string;
  role?: 'EMPLOYEE' | 'MANAGER' | 'ADMIN';
  is_it_staff?: boolean;
  notes?: string;
}

// Extend existing Assignment type with GPS fields
export interface AssignmentWithGPS extends Assignment {
  work_area?: string;
  check_in_lat?: number;
  check_in_lng?: number;
  check_in_time?: string;
}
```

**Step 2: Run TypeScript check**

Run: `cd frontend && npm run type-check`

Expected: No type errors

**Step 3: Commit**

```bash
git add frontend/src/types/index.ts
git commit -m "feat(frontend): add HR endpoints TypeScript types"
```

---

## Task 9: Update OpenAPI Schema

**Step 1: Regenerate OpenAPI schema**

Run: `python manage.py spectacular --color --file schema.yml`

**Step 2: Verify new endpoints in schema**

Check that the following endpoints are documented:
- `/api/hr/staff-directory/`
- `/api/hr/staff-directory/{id}/`
- `/api/hr/assignments/bulk/`
- `/api/hr/provisioning/create/`
- `/api/hr/provisioning/pending/`
- `/api/hr/provisioning/{id}/approve/`
- `/api/hr/provisioning/{id}/reject/`

**Step 3: Commit**

```bash
git add schema.yml
git commit -m "docs(api): update OpenAPI schema for HR endpoints"
```

---

## Task 10: Final Integration Test

**Step 1: Run full test suite**

Run: `pytest hr/tests/ -v`

Expected: All tests pass

**Step 2: Manual smoke test**

Run: `python manage.py runserver`

Test each endpoint:
1. `GET /api/hr/staff-directory/` - should list all employees
2. `POST /api/hr/assignments/bulk/` - should create multiple assignments
3. `POST /api/hr/provisioning/create/` - should create user (pending for IT, active for HR)
4. `GET /api/hr/provisioning/pending/` - should list pending requests
5. `POST /api/hr/provisioning/{id}/approve/` - should approve request

**Step 3: Final commit**

```bash
git commit --allow-empty -m "feat(hr): complete HR endpoints implementation"
```

---

## Summary

This implementation plan adds:

1. **IT Staff Identification** - `is_it_staff` boolean field on EmployeeProfile
2. **Assignment Enhancements** - `work_area`, GPS fields, bulk creation endpoint
3. **User Provisioning Workflow** - HR/IT collaborative user creation with approval
4. **Staff Directory API** - Cross-org search and editing for HR admins

**Total files to modify/create:**
- Modify: `core/models.py`, `core/permissions.py`
- Modify: `hr/models.py`, `hr/serializers.py`, `hr/views.py`, `hr/urls.py`
- Create: `hr/tests/test_models.py`
- Modify: `hr/tests/test_views.py`, `hr/tests/test_serializers.py`
- Modify: `frontend/src/types/index.ts`
- Create: Multiple migration files

**Estimated implementation time:** 2-3 hours following this plan step-by-step.
