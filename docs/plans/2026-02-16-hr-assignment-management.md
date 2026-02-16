# HR Assignment Management Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Enable HR administrators to create, manage, and safely end employee assignments to clients, projects, and sites with overlap validation and bulk operations.

**Architecture:** Approach A - Add HR-specific assignment views/serializers in the `hr/` module, reusing the existing `Assignment` model from `core/models.py`. Endpoints will be under `/api/hr/work/assignments/`.

**Tech Stack:** Django REST Framework, React (TypeScript), existing codebase patterns

---

## Task 1: Create Validation Module

**Files:**
- Create: `hr/validators.py`
- Test: `hr/tests/test_validators.py`

**Step 1: Write the failing test**

Create `hr/tests/test_validators.py`:

```python
"""Tests for hr validators."""
from django.test import TestCase
from datetime import date
from core.models import Assignment, EmployeeProfile, Client, Project, LegalEntity, ClientSite, Org, User
from hr.validators import validate_assignment_overlap

class AssignmentOverlapValidationTests(TestCase):
    def setUp(self):
        self.org = Org.objects.create(name="Test Org")
        self.user = User.objects.create_user(
            email="test@example.com",
            first_name="Test",
            last_name="User"
        )
        self.employee = EmployeeProfile.objects.create(
            user=self.user,
            org=self.org,
            role="EMPLOYEE"
        )
        self.legal_entity = LegalEntity.objects.create(
            org=self.org,
            name="Test Entity",
            code="ENT01"
        )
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
```

**Step 2: Run test to verify it fails**

Run: `python manage.py test hr.tests.test_validators`
Expected: FAIL with "No module named 'hr.validators'"

**Step 3: Write minimal implementation**

Create `hr/validators.py`:

```python
"""Validation functions for HR module."""
from datetime import date
from django.db.models import Q
from core.models import Assignment


def validate_assignment_overlap(employee, start_date, end_date, policy, exclude_id=None):
    """
    Check for overlapping assignments.

    Rules:
    - ADHOC can overlap with any ADHOC
    - CAPTURE_ONLY and STRICT_SITE cannot overlap each other

    Returns list of conflicting assignments.
    """
    if not start_date or not end_date:
        return []

    # Build query for overlapping assignments
    overlapping = Assignment.objects.filter(
        employee=employee,
        is_active=True
    ).filter(
        # Overlap condition: (start1 <= end2) AND (end1 >= start2)
        Q(start_date__lte=end_date) & Q(end_date__gte=start_date)
    )

    if exclude_id:
        overlapping = overlapping.exclude(id=exclude_id)

    conflicts = []
    for assignment in overlapping:
        # ADHOC can overlap with ADHOC
        if policy == Assignment.Policy.ADHOC and assignment.policy == Assignment.Policy.ADHOC:
            continue

        conflicts.append(assignment)

    return conflicts
```

**Step 4: Run test to verify it passes**

Run: `python manage.py test hr.tests.test_validators`
Expected: All tests PASS

**Step 5: Commit**

```bash
git add hr/validators.py hr/tests/test_validators.py
git commit -m "feat(hr): add assignment overlap validation"
```

---

## Task 2: Create HR Assignment Serializers

**Files:**
- Modify: `hr/serializers.py`

**Step 1: Write the failing test**

Add to `hr/tests/test_serializers.py`:

```python
"""Tests for hr serializers."""
from django.test import TestCase
from datetime import date
from core.models import Assignment, EmployeeProfile, Client, Project, LegalEntity, Org, User, Department
from hr.serializers import HRAssignmentSerializer, HRAssignmentCreateSerializer

class HRAssignmentSerializerTests(TestCase):
    def setUp(self):
        self.org = Org.objects.create(name="Test Org")
        self.user = User.objects.create_user(
            email="test@example.com",
            first_name="John",
            last_name="Doe"
        )
        self.employee = EmployeeProfile.objects.create(
            user=self.user,
            org=self.org,
            role="EMPLOYEE"
        )
        self.legal_entity = LegalEntity.objects.create(
            org=self.org,
            name="Test Entity",
            code="ENT01"
        )
        self.client = Client.objects.create(
            org=self.org,
            name="Test Client"
        )
        self.project = Project.objects.create(
            org=self.org,
            client=self.client,
            name="Test Project"
        )

    def test_hr_assignment_serializer_includes_enriched_fields(self):
        assignment = Assignment.objects.create(
            org=self.org,
            employee=self.employee,
            legal_entity=self.legal_entity,
            client=self.client,
            project=self.project,
            policy=Assignment.Policy.CAPTURE_ONLY,
            start_date=date(2026, 1, 1),
            end_date=date(2026, 12, 31),
            is_active=True
        )
        serializer = HRAssignmentSerializer(assignment)
        data = serializer.data
        self.assertIn('employee_name', data)
        self.assertIn('employee_email', data)
        self.assertIn('legal_entity_name', data)
        self.assertIn('client_name', data)
        self.assertIn('project_name', data)
        self.assertEqual(data['employee_name'], 'John Doe')
        self.assertEqual(data['status'], 'ACTIVE')

    def test_hr_assignment_create_serializer_validates_dates(self):
        data = {
            'employee': str(self.employee.id),
            'legal_entity': str(self.legal_entity.id),
            'client': str(self.client.id),
            'project': str(self.project.id),
            'policy': 'CAPTURE_ONLY',
            'start_date': '2026-01-01',
            'end_date': '2025-12-31',  # End before start
            'is_active': True
        }
        serializer = HRAssignmentCreateSerializer(data=data)
        self.assertFalse(serializer.is_valid())
        self.assertIn('end_date', serializer.errors)
```

**Step 2: Run test to verify it fails**

Run: `python manage.py test hr.tests.test_serializers`
Expected: FAIL with "HRAssignmentSerializer not defined"

**Step 3: Write minimal implementation**

Add to `hr/serializers.py` (after `HRLeaveBalanceAdjustSerializer`):

```python
from rest_framework import serializers
from datetime import date
from core.models import Assignment
from core.serializers import AssignmentSerializer


class HRAssignmentSerializer(AssignmentSerializer):
    """Extended serializer for HR assignment management with enriched display fields."""
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)
    employee_email = serializers.CharField(source='employee.user.email', read_only=True)
    legal_entity_name = serializers.CharField(source='legal_entity.name', read_only=True)
    client_name = serializers.CharField(source='client.name', read_only=True)
    project_name = serializers.CharField(source='project.name', read_only=True)
    site_name = serializers.CharField(source='site.name', read_only=True, allow_null=True)
    duration_days = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()

    class Meta(AssignmentSerializer.Meta):
        fields = AssignmentSerializer.Meta.fields + [
            'employee_name', 'employee_email', 'legal_entity_name',
            'site_name', 'duration_days', 'status'
        ]

    def get_duration_days(self, obj):
        """Calculate duration in days."""
        if obj.start_date and obj.end_date:
            return (obj.end_date - obj.start_date).days + 1
        return None

    def get_status(self, obj):
        """Calculate status based on dates and is_active."""
        if not obj.is_active:
            return 'ENDED'
        if obj.start_date and obj.start_date > date.today():
            return 'SCHEDULED'
        return 'ACTIVE'


class HRAssignmentCreateSerializer(serializers.ModelSerializer):
    """Serializer for creating/updating assignments with validation."""
    from .validators import validate_assignment_overlap

    class Meta:
        model = Assignment
        fields = [
            'employee', 'legal_entity', 'client', 'project', 'site',
            'policy', 'start_date', 'end_date', 'is_active'
        ]

    def validate(self, attrs):
        start_date = attrs.get('start_date')
        end_date = attrs.get('end_date')

        # Validate date range
        if start_date and end_date and end_date < start_date:
            raise serializers.ValidationError({
                'end_date': 'end_date must be on or after start_date'
            })

        # Validate overlaps (skip for updates to self via instance)
        from hr.validators import validate_assignment_overlap
        employee = attrs.get('employee')
        policy = attrs.get('policy')

        if self.instance:
            exclude_id = self.instance.id
            # Use provided values or existing values
            employee = employee or self.instance.employee
            policy = policy or self.instance.policy
            start_date = start_date or self.instance.start_date
            end_date = end_date or self.instance.end_date
        else:
            exclude_id = None

        if employee and start_date and end_date and policy:
            conflicts = validate_assignment_overlap(
                employee=employee,
                start_date=start_date,
                end_date=end_date,
                policy=policy,
                exclude_id=exclude_id
            )
            if conflicts:
                raise serializers.ValidationError({
                    'non_field_errors': f'Assignment overlaps with {len(conflicts)} existing assignment(s)'
                })

        return attrs


class HRAssignmentUpdateSerializer(HRAssignmentCreateSerializer):
    """Serializer for updating assignments - all fields optional."""
    employee = serializers.PrimaryKeyRelatedField(read_only=True)
    legal_entity = serializers.PrimaryKeyRelatedField(read_only=True)
    client = serializers.PrimaryKeyRelatedField(read_only=True)
    project = serializers.PrimaryKeyRelatedField(read_only=True)

    class Meta(HRAssignmentCreateSerializer.Meta):
        fields = ['policy', 'start_date', 'end_date', 'is_active']


class HREndAssignmentSerializer(serializers.Serializer):
    """Serializer for ending an assignment."""
    end_date = serializers.DateField(required=False, allow_null=True)
    reason = serializers.CharField(required=False, allow_blank=True, max_length=500)
```

**Step 4: Run test to verify it passes**

Run: `python manage.py test hr.tests.test_serializers`
Expected: All tests PASS

**Step 5: Commit**

```bash
git add hr/serializers.py hr/tests/test_serializers.py
git commit -m "feat(hr): add HR assignment serializers"
```

---

## Task 3: Create HR Assignment Views

**Files:**
- Modify: `hr/views.py`
- Test: `hr/tests/test_views.py`

**Step 1: Write the failing test**

Create `hr/tests/test_views.py`:

```python
"""Tests for hr views."""
from django.test import TestCase
from rest_framework.test import APIClient
from datetime import date
from core.models import Assignment, EmployeeProfile, Client, Project, LegalEntity, Org, User
from hr.serializers import HRAssignmentSerializer


class HRAssignmentViewTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.org = Org.objects.create(name="Test Org")
        self.user = User.objects.create_user(
            email="hr@example.com",
            first_name="HR",
            last_name="Admin",
            is_staff=True
        )
        self.employee = EmployeeProfile.objects.create(
            user=self.user,
            org=self.org,
            role="ADMIN"
        )
        self.staff_user = User.objects.create_user(
            email="staff@example.com",
            first_name="Staff",
            last_name="Member"
        )
        self.staff = EmployeeProfile.objects.create(
            user=self.staff_user,
            org=self.org,
            role="EMPLOYEE"
        )
        self.legal_entity = LegalEntity.objects.create(
            org=self.org,
            name="Test Entity",
            code="ENT01"
        )
        self.client_obj = Client.objects.create(
            org=self.org,
            name="Test Client"
        )
        self.project = Project.objects.create(
            org=self.org,
            client=self.client_obj,
            name="Test Project"
        )
        self.client.force_authenticate(user=self.user)

    def test_list_assignments_returns_empty_list(self):
        response = self.client.get('/api/hr/work/assignments/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['count'], 0)

    def test_create_assignment_success(self):
        data = {
            'employee': str(self.staff.id),
            'legal_entity': str(self.legal_entity.id),
            'client': str(self.client_obj.id),
            'project': str(self.project.id),
            'policy': 'CAPTURE_ONLY',
            'start_date': '2026-01-01',
            'end_date': '2026-12-31',
            'is_active': True
        }
        response = self.client.post('/api/hr/work/assignments/', data, format='json')
        self.assertEqual(response.status_code, 201)
        self.assertEqual(Assignment.objects.count(), 1)

    def test_end_assignment_success(self):
        assignment = Assignment.objects.create(
            org=self.org,
            employee=self.staff,
            legal_entity=self.legal_entity,
            client=self.client_obj,
            project=self.project,
            policy=Assignment.Policy.CAPTURE_ONLY,
            start_date=date(2026, 1, 1),
            is_active=True
        )
        response = self.client.post(f'/api/hr/work/assignments/{assignment.id}/end/')
        self.assertEqual(response.status_code, 200)
        assignment.refresh_from_db()
        self.assertFalse(assignment.is_active)
```

**Step 2: Run test to verify it fails**

Run: `python manage.py test hr.tests.test_views`
Expected: FAIL with 404 or endpoint not found

**Step 3: Write minimal implementation**

Add to `hr/views.py`:

```python
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema
from django.utils import timezone
from datetime import date

from core.models import Assignment
from core.permissions import IsOrgAdmin, IsManagerOrAdmin
from .serializers import (
    HRAssignmentSerializer,
    HRAssignmentCreateSerializer,
    HRAssignmentUpdateSerializer,
    HREndAssignmentSerializer,
)
from .validators import validate_assignment_overlap


class HRAssignmentListView(generics.ListCreateAPIView):
    """
    List and create assignments for HR management.
    """
    permission_classes = [IsAuthenticated, IsManagerOrAdmin]

    def get_serializer_class(self):
        if self.request.method == 'POST':
            return HRAssignmentCreateSerializer
        return HRAssignmentSerializer

    @extend_schema(
        summary='List all assignments (HR)',
        description='Retrieve all assignments in the organization with filters'
    )
    def get_queryset(self):
        employee = self.request.user.employee_profile
        queryset = Assignment.objects.filter(org=employee.org).select_related(
            'employee__user', 'legal_entity', 'client', 'project', 'site'
        ).order_by('-created_at')

        # Employee filter
        employee_id = self.request.query_params.get('employee_id')
        if employee_id:
            queryset = queryset.filter(employee_id=employee_id)

        # Client filter
        client_id = self.request.query_params.get('client_id')
        if client_id:
            queryset = queryset.filter(client_id=client_id)

        # Project filter
        project_id = self.request.query_params.get('project_id')
        if project_id:
            queryset = queryset.filter(project_id=project_id)

        # Status filter (active/inactive)
        is_active = self.request.query_params.get('is_active')
        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() == 'true')

        # Search by employee name
        search = self.request.query_params.get('search', '').strip()
        if search:
            queryset = queryset.filter(
                employee__user__first_name__icontains=search
            ) | queryset.filter(
                employee__user__last_name__icontains=search
            )

        return queryset

    @extend_schema(
        summary='Create assignment (HR)',
        description='Create a new assignment with overlap validation'
    )
    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        assignment = serializer.save()
        return Response(
            HRAssignmentSerializer(assignment).data,
            status=status.HTTP_201_CREATED
        )


class HRAssignmentDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    Retrieve, update or delete an assignment (HR Admin only).
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = HRAssignmentSerializer
    lookup_field = 'id'
    queryset = Assignment.objects.all()

    def get_serializer_class(self):
        if self.request.method in ['PUT', 'PATCH']:
            return HRAssignmentUpdateSerializer
        return HRAssignmentSerializer

    @extend_schema(
        summary='Get assignment details',
        description='Retrieve detailed information about an assignment'
    )
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)

    @extend_schema(
        summary='Update assignment',
        description='Update an assignment (HR Admin only)'
    )
    def patch(self, request, *args, **kwargs):
        return super().patch(request, *args, **kwargs)

    @extend_schema(
        summary='Delete assignment',
        description='Delete an assignment (HR Admin only)'
    )
    def delete(self, request, *args, **kwargs):
        return super().delete(request, *args, **kwargs)


class HREndAssignmentView(generics.GenericAPIView):
    """
    Safely end an assignment (HR Admin only).
    """
    permission_classes = [IsAuthenticated, IsOrgAdmin]
    serializer_class = HREndAssignmentSerializer
    queryset = Assignment.objects.all()

    @extend_schema(
        summary='End assignment',
        description='Safely end an assignment by setting is_active=False'
    )
    def post(self, request, id):
        from audit.services import log_action

        hr_employee = request.user.employee_profile

        try:
            assignment = Assignment.objects.get(id=id, org=hr_employee.org)
        except Assignment.DoesNotExist:
            return Response(
                {'error': 'Assignment not found'},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        end_date = serializer.validated_data.get('end_date')
        reason = serializer.validated_data.get('reason', '')

        # Store old state for audit
        old_is_active = assignment.is_active
        old_end_date = assignment.end_date

        # Update assignment
        assignment.is_active = False
        if end_date:
            assignment.end_date = end_date
        assignment.save()

        # Create audit log
        log_action(
            org=hr_employee.org,
            actor=hr_employee,
            action='end_assignment',
            entity_type='Assignment',
            entity_id=assignment.id,
            before={
                'is_active': str(old_is_active),
                'end_date': str(old_end_date) if old_end_date else None
            },
            after={
                'is_active': 'False',
                'end_date': str(assignment.end_date),
                'reason': reason
            }
        )

        return Response(
            HRAssignmentSerializer(assignment).data,
            status=status.HTTP_200_OK
        )
```

**Step 4: Run test to verify it passes**

Run: `python manage.py test hr.tests.test_views`
Expected: All tests PASS

**Step 5: Commit**

```bash
git add hr/views.py hr/tests/test_views.py
git commit -m "feat(hr): add HR assignment views"
```

---

## Task 4: Add URL Routes

**Files:**
- Modify: `hr/urls.py`
- Test: `hr/tests/test_urls.py`

**Step 1: Write the failing test**

Create `hr/tests/test_urls.py`:

```python
"""Tests for hr URL routing."""
from django.test import TestCase
from django.urls import reverse


class HRUrlsTests(TestCase):
    def test_hr_assignments_list_url_resolves(self):
        url = reverse('hr_assignments_list')
        self.assertEqual(url, '/api/hr/work/assignments/')

    def test_hr_assignments_detail_url_resolves(self):
        # Test that URL pattern accepts UUID
        url = '/api/hr/work/assignments/123e4567-e89b-12d3-a456-426614174000/'
        response = self.client.get(url)
        # Should not be 404 (might be 401 or 403 depending on auth)
        self.assertNotEqual(response.status_code, 404)

    def test_hr_assignments_end_url_resolves(self):
        url = '/api/hr/work/assignments/123e4567-e89b-12d3-a456-426614174000/end/'
        response = self.client.post(url)
        self.assertNotEqual(response.status_code, 404)
```

**Step 2: Run test to verify it fails**

Run: `python manage.py test hr.tests.test_urls`
Expected: FAIL with "No reverse match for 'hr_assignments_list'"

**Step 3: Write minimal implementation**

Modify `hr/urls.py`:

```python
"""URL configuration for HR module."""
from django.urls import path
from . import views

urlpatterns = [
    # People Management
    path('people/', views.HRPeopleListView.as_view(), name='hr_people_list'),
    path('people/<uuid:id>/', views.HRPeopleDetailView.as_view(), name='hr_people_detail'),

    # Leave Type Management (HR Admin)
    path('leave/types/', views.HRLeaveTypeListView.as_view(), name='hr_leave_types_list'),
    path('leave/types/create/', views.HRLeaveTypeCreateView.as_view(), name='hr_leave_type_create'),
    path('leave/types/<uuid:id>/', views.HRLeaveTypeDetailView.as_view(), name='hr_leave_type_detail'),

    # Leave Balance Management (HR)
    path('leave/balances/', views.HRLeaveBalanceListView.as_view(), name='hr_leave_balances_list'),
    path('leave/balances/<uuid:id>/', views.HRLeaveBalanceDetailView.as_view(), name='hr_leave_balance_detail'),
    path('leave/balances/<uuid:id>/adjust/', views.HRLeaveBalanceAdjustView.as_view(), name='hr_leave_balance_adjust'),

    # Leave Requests (HR view - all org requests)
    path('leave/requests/', views.HRLeaveRequestListView.as_view(), name='hr_leave_requests_list'),

    # Work Assignments (HR)
    path('work/assignments/', views.HRAssignmentListView.as_view(), name='hr_assignments_list'),
    path('work/assignments/<uuid:id>/', views.HRAssignmentDetailView.as_view(), name='hr_assignments_detail'),
    path('work/assignments/<uuid:id>/end/', views.HREndAssignmentView.as_view(), name='hr_assignments_end'),
]
```

**Step 4: Run test to verify it passes**

Run: `python manage.py test hr.tests.test_urls`
Expected: All tests PASS

**Step 5: Commit**

```bash
git add hr/urls.py hr/tests/test_urls.py
git commit -m "feat(hr): add work assignment URL routes"
```

---

## Task 5: Verify Backend Endpoints Work

**Files:**
- Test: Manual verification

**Step 1: Start Django server**

```bash
python manage.py runserver
```

**Step 2: Test list endpoint**

Run:
```bash
curl -X GET http://127.0.0.1:8000/api/hr/work/assignments/ \
  -H "Authorization: Bearer YOUR_TOKEN"
```

Expected: 200 with `{"count": 0, "next": null, "previous": null, "results": []}`

**Step 3: Test create endpoint**

Run:
```bash
curl -X POST http://127.0.0.1:8000/api/hr/work/assignments/ \
  -H "Content-Type: application/json" \
  -d '{"employee": "UUID", "legal_entity": "UUID", "client": "UUID", "project": "UUID", "policy": "CAPTURE_ONLY", "is_active": true}'
```

Expected: 201 with created assignment data

**Step 4: Commit any fixes**

If any issues found and fixed:

```bash
git add hr/
git commit -m "fix(hr): address endpoint issues found during testing"
```

---

## Task 6: Create Frontend Hook

**Files:**
- Create: `frontend/src/hooks/hrAssignments.ts`

**Step 1: Write the hook**

Create `frontend/src/hooks/hrAssignments.ts`:

```typescript
/** Hooks for HR Assignment Management operations. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../api/client';
import type {
  Assignment,
  AssignmentCreateInput,
  AssignmentUpdateInput,
  PaginatedResponse
} from '../types';

const ASSIGNMENTS_BASE = '/hr/work/assignments';

/** List all assignments with optional filters. */
export function useHrAssignments(filters?: {
  employee_id?: string;
  client_id?: string;
  project_id?: string;
  is_active?: boolean;
  search?: string;
}) {
  const params = new URLSearchParams();
  if (filters?.employee_id) params.set('employee_id', filters.employee_id);
  if (filters?.client_id) params.set('client_id', filters.client_id);
  if (filters?.project_id) params.set('project_id', filters.project_id);
  if (filters?.is_active !== undefined) params.set('is_active', String(filters.is_active));
  if (filters?.search) params.set('search', filters.search);

  return useQuery<PaginatedResponse<Assignment>>({
    queryKey: ['hr', 'assignments', filters],
    queryFn: async () => {
      const response = await apiClient.get(`${ASSIGNMENTS_BASE}?${params}`);
      return response.data;
    }
  });
}

/** Create a new assignment. */
export function useHrCreateAssignment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: AssignmentCreateInput) => {
      const response = await apiClient.post(ASSIGNMENTS_BASE, data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr', 'assignments'] });
    }
  });
}

/** Update an existing assignment. */
export function useHrUpdateAssignment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...data }: AssignmentUpdateInput & { id: string }) => {
      const response = await apiClient.patch(`${ASSIGNMENTS_BASE}/${id}`, data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr', 'assignments'] });
    }
  });
}

/** End an assignment (set is_active=False). */
export function useHrEndAssignment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, end_date, reason }: {
      id: string;
      end_date?: string;
      reason?: string;
    }) => {
      const response = await apiClient.post(`${ASSIGNMENTS_BASE}/${id}/end`, {
        end_date,
        reason
      });
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr', 'assignments'] });
    }
  });
}

/** Delete an assignment. */
export function useHrDeleteAssignment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient.delete(`${ASSIGNMENTS_BASE}/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['hr', 'assignments'] });
    }
  });
}
```

**Step 2: Add types to types file**

Modify `frontend/src/types/index.ts` (add to existing types):

```typescript
// Assignment types
export interface Assignment {
  id: string;
  org: string;
  employee: string;
  employee_name: string;
  employee_email: string;
  legal_entity: string;
  legal_entity_name: string;
  client: string;
  client_name: string;
  project: string;
  project_name: string;
  site: string | null;
  site_name: string | null;
  policy: 'CAPTURE_ONLY' | 'STRICT_SITE' | 'ADHOC';
  start_date: string | null;
  end_date: string | null;
  is_active: boolean;
  duration_days: number | null;
  status: 'ACTIVE' | 'SCHEDULED' | 'ENDED';
  created_at: string;
  updated_at: string;
}

export interface AssignmentCreateInput {
  employee: string;
  legal_entity: string;
  client: string;
  project: string;
  site?: string | null;
  policy: Assignment['policy'];
  start_date?: string | null;
  end_date?: string | null;
  is_active?: boolean;
}

export interface AssignmentUpdateInput {
  policy?: Assignment['policy'];
  start_date?: string | null;
  end_date?: string | null;
  is_active?: boolean;
}
```

**Step 3: Commit**

```bash
git add frontend/src/hooks/hrAssignments.ts frontend/src/types/index.ts
git commit -m "feat(hr): add frontend assignment hooks and types"
```

---

## Task 7: Update Frontend Page

**Files:**
- Modify: `frontend/src/pages/hr/HRWorkAssignmentsPage.tsx`

**Step 1: Replace placeholder content**

Replace entire content of `frontend/src/pages/hr/HRWorkAssignmentsPage.tsx`:

```typescript
/**
 * HR Work Assignments Page - Full Implementation
 */

import { useState, useMemo } from 'react';
import { Card, Button, Input, Modal, Select, Badge, Drawer } from '../../components/common';
import {
  useHrAssignments,
  useHrCreateAssignment,
  useHrUpdateAssignment,
  useHrEndAssignment,
  useHrDeleteAssignment
} from '../../hooks/hrAssignments';
import { getApiError } from '../../api/client';
import { useToast } from '../../components/common/Toast';
import type { Assignment, AssignmentCreateInput } from '../../types';

const POLICY_OPTIONS = [
  { value: 'CAPTURE_ONLY', label: 'Capture Only' },
  { value: 'STRICT_SITE', label: 'Strict Site (Geofence)' },
  { value: 'ADHOC', label: 'Ad-hoc' }
];

export function HRWorkAssignmentsPage() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedAssignment, setSelectedAssignment] = useState<Assignment | null>(null);
  const [isEditDrawerOpen, setIsEditDrawerOpen] = useState(false);

  const { data, isLoading } = useHrAssignments({
    search: search || undefined,
    is_active: statusFilter === 'all' ? undefined : statusFilter === 'active'
  });

  const createMutation = useHrCreateAssignment();
  const updateMutation = useHrUpdateAssignment();
  const endMutation = useHrEndAssignment();
  const deleteMutation = useHrDeleteAssignment();

  const assignments = data?.data || [];

  const handleEnd = async (id: string) => {
    if (!confirm('Are you sure you want to end this assignment?')) return;
    try {
      await endMutation.mutateAsync({ id });
      toast.success('Assignment ended successfully');
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this assignment?')) return;
    try {
      await deleteMutation.mutateAsync(id);
      toast.success('Assignment deleted');
    } catch (err) {
      toast.error(getApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Work Assignments</h1>
          <p className="text-gray-500">Assign employees to projects, entities, and site policies.</p>
        </div>
        <Button onClick={() => setIsCreateModalOpen(true)}>
          Create Assignment
        </Button>
      </div>

      <Card title="Filters">
        <div className="flex gap-3">
          <Input
            placeholder="Search by employee name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1"
          />
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All Status' },
              { value: 'active', label: 'Active Only' },
              { value: 'inactive', label: 'Ended' }
            ]}
          />
        </div>
      </Card>

      <Card title={`Assignments (${assignments.length})`}>
        {isLoading ? (
          <p className="py-8 text-center text-gray-500">Loading...</p>
        ) : assignments.length === 0 ? (
          <p className="py-8 text-center text-gray-500">No assignments found.</p>
        ) : (
          <div className="space-y-2">
            {assignments.map((assignment) => (
              <AssignmentCard
                key={assignment.id}
                assignment={assignment}
                onEdit={() => {
                  setSelectedAssignment(assignment);
                  setIsEditDrawerOpen(true);
                }}
                onEnd={() => handleEnd(assignment.id)}
                onDelete={() => handleDelete(assignment.id)}
              />
            ))}
          </div>
        )}
      </Card>

      {isCreateModalOpen && (
        <AssignmentFormModal
          onClose={() => setIsCreateModalOpen(false)}
          onSubmit={async (data) => {
            try {
              await createMutation.mutateAsync(data);
              toast.success('Assignment created');
              setIsCreateModalOpen(false);
            } catch (err) {
              toast.error(getApiError(err));
            }
          }}
        />
      )}

      {isEditDrawerOpen && selectedAssignment && (
        <EditAssignmentDrawer
          assignment={selectedAssignment}
          onClose={() => {
            setIsEditDrawerOpen(false);
            setSelectedAssignment(null);
          }}
          onSave={async (data) => {
            try {
              await updateMutation.mutateAsync({ id: selectedAssignment.id, ...data });
              toast.success('Assignment updated');
              setIsEditDrawerOpen(false);
            } catch (err) {
              toast.error(getApiError(err));
            }
          }}
        />
      )}
    </div>
  );
}

function AssignmentCard({
  assignment,
  onEdit,
  onEnd,
  onDelete
}: {
  assignment: Assignment;
  onEdit: () => void;
  onEnd: () => void;
  onDelete: () => void;
}) {
  const statusVariant = assignment.status === 'ACTIVE' ? 'green'
    : assignment.status === 'SCHEDULED' ? 'blue'
    : 'gray';

  const policyVariant = assignment.policy === 'STRICT_SITE' ? 'orange'
    : assignment.policy === 'CAPTURE_ONLY' ? 'blue'
    : 'gray';

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-gray-900">{assignment.employee_name}</h3>
            <Badge variant={statusVariant}>{assignment.status}</Badge>
          </div>
          <p className="mt-1 text-sm text-gray-600">
            {assignment.client_name} → {assignment.project_name}
            {assignment.site_name && ` → ${assignment.site_name}`}
          </p>
          <div className="mt-2 flex items-center gap-4 text-xs text-gray-500">
            <span>
              {assignment.start_date || 'No start'} – {assignment.end_date || 'No end'}
              {assignment.duration_days && ` (${assignment.duration_days} days)`}
            </span>
            <Badge variant={policyVariant}>{assignment.policy}</Badge>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={onEdit}>
            Edit
          </Button>
          {assignment.is_active && (
            <Button variant="ghost" size="sm" onClick={onEnd}>
              End
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={onDelete}>
            Delete
          </Button>
        </div>
      </div>
    </div>
  );
}

// Placeholder for form components - to be implemented with actual data fetching
function AssignmentFormModal({ onClose, onSubmit }: { onClose: () => void; onSubmit: (data: AssignmentCreateInput) => Promise<void> }) {
  const [employee, setEmployee] = useState('');
  const [legalEntity, setLegalEntity] = useState('');
  const [client, setClient] = useState('');
  const [project, setProject] = useState('');
  const [policy, setPolicy] = useState<Assignment['policy']>('CAPTURE_ONLY');

  const handleSubmit = async () => {
    if (!employee || !legalEntity || !client || !project) {
      alert('Please fill all required fields');
      return;
    }
    await onSubmit({
      employee,
      legal_entity: legalEntity,
      client,
      project,
      policy,
      is_active: true
    });
  };

  return (
    <Modal onClose={onClose} title="Create Assignment" footer={
      <>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button onClick={handleSubmit}>Create</Button>
      </>
    }>
      <div className="space-y-4">
        <Input label="Employee ID" value={employee} onChange={e => setEmployee(e.target.value)} />
        <Input label="Legal Entity ID" value={legalEntity} onChange={e => setLegalEntity(e.target.value)} />
        <Input label="Client ID" value={client} onChange={e => setClient(e.target.value)} />
        <Input label="Project ID" value={project} onChange={e => setProject(e.target.value)} />
        <Select label="Policy" value={policy} onChange={e => setPolicy(e.target.value as any)} options={POLICY_OPTIONS} />
      </div>
    </Modal>
  );
}

function EditAssignmentDrawer({ assignment, onClose, onSave }: {
  assignment: Assignment;
  onClose: () => void;
  onSave: (data: Partial<Assignment>) => Promise<void>;
}) {
  const [policy, setPolicy] = useState(assignment.policy);
  const [isActive, setIsActive] = useState(assignment.is_active);

  return (
    <Drawer onClose={onClose} title="Edit Assignment" footer={
      <>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button onClick={() => onSave({ policy, is_active: isActive })}>Save</Button>
      </>
    }>
      <div className="space-y-4">
        <div className="rounded-lg bg-gray-50 p-3 text-sm">
          <p className="font-medium">{assignment.employee_name}</p>
          <p className="text-gray-600">{assignment.project_name}</p>
        </div>
        <Select label="Policy" value={policy} onChange={e => setPolicy(e.target.value as any)} options={POLICY_OPTIONS} />
        <Select label="Status" value={isActive ? 'true' : 'false'} onChange={e => setIsActive(e.target.value === 'true')} options={[
          { value: 'true', label: 'Active' },
          { value: 'false', label: 'Inactive' }
        ]} />
      </div>
    </Drawer>
  );
}
```

**Step 2: Commit**

```bash
git add frontend/src/pages/hr/HRWorkAssignmentsPage.tsx
git commit -m "feat(hr): implement HR Work Assignments page"
```

---

## Task 8: Full Integration Test

**Files:**
- Test: Manual browser test

**Step 1: Start both servers**

Terminal 1:
```bash
python manage.py runserver
```

Terminal 2:
```bash
cd frontend && npm run dev
```

**Step 2: Test the full flow**

1. Navigate to `http://localhost:3000/app/hr/work/assignments`
2. Verify page loads without "Not available" banner
3. Click "Create Assignment" button
4. Fill form (use IDs from existing data) and submit
5. Verify assignment appears in list
6. Click "Edit" on assignment
7. Change policy and save
8. Click "End" and confirm
9. Verify status changes to "ENDED"

**Step 3: Fix any issues and commit**

If any issues found:

```bash
git add .
git commit -m "fix(hr): address integration test issues"
```

---

## Task 9: Final Cleanup

**Files:**
- Various

**Step 1: Remove NotAvailableBanner imports**

Remove unused `NotAvailableBanner` imports from updated files.

**Step 2: Run all tests**

```bash
python manage.py test hr
```

**Step 3: Final commit**

```bash
git add .
git commit -m "feat(hr): complete assignment management implementation"
```

---

## Success Criteria

- [ ] All unit tests pass
- [ ] All integration tests pass
- [ ] Frontend page loads without placeholder
- [ ] Can create, read, update, end, and delete assignments
- [ ] Overlap validation works correctly
- [ ] Audit logs are created on assignment end
- [ ] No breaking changes to existing functionality
