# Performance Appraisal Module Design

**Status:** Approved (after 2 review iterations)
**Date:** 2026-04-03
**Date:** 2026-04-03
**Author:** Claude Code + User Collaboration

## Change Log
- v2: Added explicit model definitions, serializer specs, edge cases, migration plan
- v1: Initial design

## Overview

A multi-tenant performance appraisal module for AquaERP that supports configurable review templates, appraisal cycles, self-review, manager review, optional secondary review, sign-off, development plans, and reporting.

## Domain Boundaries

### Configuration Layer (HR/Admin)
- Rating scales (`RatingScale`, `RatingScaleOption`)
- Templates (`PerformanceTemplate`, `PerformanceTemplateSection`, `PerformanceTemplateItem`)
- Template scopes (`PerformanceTemplateScope`)

### Runtime Layer (Transactional)
- Cycles (`PerformanceCycle`)
- Appraisals (`AppraisalRecord`)
- Reviewers (`AppraisalReviewerAssignment`)
- Responses (`AppraisalResponse`)
- Scores (`AppraisalSectionScore`)
- Sign-offs (`AppraisalSignoff`)
- Development plans (`DevelopmentPlan`)

### Reporting Layer (Read-Oriented)
- HR dashboard queries
- Manager dashboard queries
- Exports (CSV, PDF)

All models inherit from `AbstractBaseModel` for automatic `org` scoping.

## Architectural Decisions

### 1. Template Versioning with Enforced Immutability

**Decision:** Single `PerformanceTemplate` table with status flag + model-level save hook enforcement.

**Rationale:**
- Simpler than separate version tables for V1
- Save hook prevents accidental mutations of ACTIVE templates
- Clear `activated_at` and `activated_by` audit fields

**Implementation:**
```python
def save(self, *args, **kwargs):
    if self.pk and self.status == self.Status.ACTIVE:
        current = PerformanceTemplate.objects.get(pk=self.pk)
        if current.status == self.Status.ACTIVE:
            raise ValueError("Cannot modify an active template. Create a new version instead.")
    super().save(*args, **kwargs)
```

### 2. Explicit State Machine Service

**Decision:** All state transitions go through `AppraisalWorkflow` service with centralized validation.

**Rationale:**
- Single source of truth for valid transitions
- Consistent audit logging
- Permission validation in one place
- Easy to test and extend

**State Transitions:**
```
NOT_ASSIGNED → ASSIGNED → SELF_REVIEW → UNDER_REVIEW → READY → PENDING_SIGNOFF → PUBLISHED → ACKNOWLEDGED
      ↓             ↓           ↓              ↓             ↓                ↓              ↓
   LOCKED         LOCKED       LOCKED         LOCKED        LOCKED           LOCKED         LOCKED
                                                                               ↑
                                                                         REOPEN (to ASSIGNED)
```

**LOCKED State Triggers:**
- HR/Admin manually locks an appraisal (e.g., employee left company)
- Cycle is locked after `lock_date` passes
- Compliance requirement prevents further changes
- Can be reopened by HR/Admin via explicit transition back to ASSIGNED

**Reopening from LOCKED:**
- Only HR/Admin can reopen
- Resets status to ASSIGNED
- Clears `submitted_at` timestamps on reviewer assignments
- Requires reviewers to resubmit

### 3. Hybrid Scoring Model

**Decision:** Enum-based `scoring_model` + JSON `scoring_params` for flexibility.

**Scoring Models:**
- `PRIMARY_ONLY` - Primary reviewer drives score (default V1)
- `WEIGHTED_AVERAGE` - Combine reviewers with weights
- `AVERAGE_ALL` - All reviewers equally
- `SELF_PLUS_PRIMARY` - Self and primary combined

**Rationale:**
- Type-safe core decision via enum
- Flexible parameters via JSON
- Easy to add new models without migrations

### 4. Bulk-Optimized Template Resolution

**Decision:** Pre-compute department-to-template mapping during bulk assignment.

**Rationale:**
- Avoids N+1 queries when assigning 500+ employees
- Single query to fetch all templates and scopes
- Build resolution map in memory

### 5. Single Source of Truth for Reviewers

**Decision:** `AppraisalReviewerAssignment` is the canonical reviewer mapping.

**Rationale:**
- No duplicate reviewer fields across tables
- Supports variable reviewer roles (self, primary, secondary, dept head)
- Configurable contribution mode (official, advisory, none)
- Tracks status and due date per assignment

## Data Models

### Setup

**Create a new Django app:**
```bash
python manage.py startapp performance
```

Add to `INSTALLED_APPS` in `workops/settings.py`:
```python
INSTALLED_APPS = [
    ...
    'performance',
]
```

### Model Definitions

All models inherit from `AbstractBaseModel` (from `core.models`) which provides:
- `id` (UUID primary key)
- `org` (ForeignKey to Org)
- `created_at`, `updated_at`
- `TenantManager` for automatic org filtering
- `all_objects` manager that bypasses tenant filtering

#### Configuration Models

```python
# performance/models.py

from django.db import models
from core.models import AbstractBaseModel, EmployeeProfile, Department, Org


class RatingScale(AbstractBaseModel):
    """Reusable rating system (e.g., 1-5 scale, Exceeds/Meets/Below)."""
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=50)  # e.g., "1-5", "EXCEEDS_MEETS"
    min_value = models.DecimalField(max_digits=5, decimal_places=2)
    max_value = models.DecimalField(max_digits=5, decimal_places=2)
    normalized_to = models.DecimalField(max_digits=5, decimal_places=2, null=True,
                                        help_text="Target value for normalization (e.g., 100)")
    is_default = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        unique_together = [['org', 'code']]
        db_table = 'rating_scales'
        verbose_name = 'Rating Scale'
        verbose_name_plural = 'Rating Scales'


class RatingScaleOption(AbstractBaseModel):
    """Discrete labels for a scale (e.g., 5 = 'Exceeds Expectations')."""
    rating_scale = models.ForeignKey(RatingScale, on_delete=models.CASCADE,
                                     related_name='options')
    value = models.DecimalField(max_digits=5, decimal_places=2)
    label = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    sort_order = models.IntegerField(default=0)

    class Meta:
        unique_together = [['org', 'rating_scale', 'value']]
        db_table = 'rating_scale_options'
        verbose_name = 'Rating Scale Option'
        verbose_name_plural = 'Rating Scale Options'


class ScoringModel(models.TextChoices):
    """Strategies for combining reviewer scores into official score."""
    PRIMARY_ONLY = 'PRIMARY_ONLY', 'Primary Reviewer Only'
    WEIGHTED_AVERAGE = 'WEIGHTED_AVERAGE', 'Weighted Average'
    AVERAGE_ALL = 'AVERAGE_ALL', 'Average of All Reviewers'
    SELF_PLUS_PRIMARY = 'SELF_PLUS_PRIMARY', 'Self + Primary Average'


class PerformanceTemplate(AbstractBaseModel):
    """Performance review template. One row per version."""
    class Status(models.TextChoices):
        DRAFT = 'DRAFT', 'Draft'
        ACTIVE = 'ACTIVE', 'Active'
        ARCHIVED = 'ARCHIVED', 'Archived'

    name = models.CharField(max_length=255)
    code = models.CharField(max_length=50)
    version = models.IntegerField(default=1)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)

    # Scoring configuration
    scoring_model = models.CharField(max_length=30, choices=ScoringModel.choices,
                                    default=ScoringModel.PRIMARY_ONLY)
    scoring_params = models.JSONField(default=dict, blank=True,
                                      help_text="Model-specific params (weights, thresholds)")
    normalization_target = models.DecimalField(max_digits=5, decimal_places=2, null=True)

    # Sign-off policy (JSON: who needs to sign off, in what order)
    signoff_policy = models.JSONField(default=dict, blank=True)

    # Audit
    activated_at = models.DateTimeField(null=True, blank=True)
    activated_by = models.ForeignKey(EmployeeProfile, on_delete=models.SET_NULL,
                                     null=True, blank=True, related_name='activated_templates')

    class Meta:
        unique_together = [['org', 'code', 'version']]
        db_table = 'performance_templates'
        verbose_name = 'Performance Template'
        verbose_name_plural = 'Performance Templates'
        indexes = [
            models.Index(fields=['org', 'code', 'status']),  # Find active template by code
        ]

    def save(self, *args, **kwargs):
        # Enforce immutability of ACTIVE templates
        if self.pk and self.status == self.Status.ACTIVE:
            current = PerformanceTemplate.objects.get(pk=self.pk)
            if current.status == self.Status.ACTIVE:
                raise ValueError("Cannot modify an active template. Create a new version instead.")
        super().save(*args, **kwargs)


class PerformanceTemplateSection(AbstractBaseModel):
    """Section within a template (e.g., Leadership, Technical Skills)."""
    class SectionType(models.TextChoices):
        RATING = 'RATING', 'Rating Questions'
        TARGET_ACTUAL = 'TARGET_ACTUAL', 'Target vs Actual'
        TEXT = 'TEXT', 'Open-ended Text'

    template = models.ForeignKey(PerformanceTemplate, on_delete=models.CASCADE,
                                 related_name='sections')
    key = models.CharField(max_length=50)  # e.g., "leadership", "technical_skills"
    title = models.CharField(max_length=255)
    section_type = models.CharField(max_length=50, choices=SectionType.choices)
    weight = models.DecimalField(max_digits=5, decimal_places=2, default=1.0)
    sort_order = models.IntegerField(default=0)
    is_scored = models.BooleanField(default=True)
    is_required = models.BooleanField(default=True)

    class Meta:
        unique_together = [['org', 'template', 'key']]
        db_table = 'performance_template_sections'
        verbose_name = 'Template Section'
        verbose_name_plural = 'Template Sections'


class PerformanceTemplateItem(AbstractBaseModel):
    """Individual question/item within a section."""
    class ItemType(models.TextChoices):
        RATING = 'RATING', 'Rating Selection'
        TARGET_ACTUAL = 'TARGET_ACTUAL', 'Target vs Actual Input'
        TEXT = 'TEXT', 'Text Response'

    section = models.ForeignKey(PerformanceTemplateSection, on_delete=models.CASCADE,
                                related_name='items')
    key = models.CharField(max_length=50)
    label = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    item_type = models.CharField(max_length=50, choices=ItemType.choices)
    weight = models.DecimalField(max_digits=5, decimal_places=2, default=1.0)
    rating_scale = models.ForeignKey(RatingScale, on_delete=models.PROTECT, null=True, blank=True)
    is_required = models.BooleanField(default=True)
    affects_score = models.BooleanField(default=True)
    visibility_rules = models.JSONField(default=dict, blank=True)  # Conditional visibility
    sort_order = models.IntegerField(default=0)
    metadata = models.JSONField(default=dict, blank=True)

    class Meta:
        unique_together = [['org', 'section', 'key']]
        db_table = 'performance_template_items'
        verbose_name = 'Template Item'
        verbose_name_plural = 'Template Items'


class PerformanceTemplateScope(AbstractBaseModel):
    """Defines where a template applies (org-wide or department-specific)."""
    template = models.ForeignKey(PerformanceTemplate, on_delete=models.CASCADE,
                                 related_name='scopes')
    department = models.ForeignKey(Department, on_delete=models.CASCADE, null=True, blank=True,
                                   related_name='template_scopes')
    priority = models.IntegerField(default=0, help_text="Higher priority wins for conflicts")
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'performance_template_scopes'
        verbose_name = 'Template Scope'
        verbose_name_plural = 'Template Scopes'
        indexes = [
            models.Index(fields=['org', 'department', 'is_active']),  # Find dept templates
        ]
```

#### Runtime Models

```python
class PerformanceCycle(AbstractBaseModel):
    """Review cycle (e.g., "Q1 2026 Reviews")."""
    class Status(models.TextChoices):
        DRAFT = 'DRAFT', 'Draft'
        OPEN_SELF_REVIEW = 'OPEN_SELF_REVIEW', 'Open for Self Review'
        OPEN_REVIEW = 'OPEN_REVIEW', 'Open for Review'
        OPEN_SIGNOFF = 'OPEN_SIGNOFF', 'Open for Sign-off'
        CLOSED = 'CLOSED', 'Closed'
        LOCKED = 'LOCKED', 'Locked'

    name = models.CharField(max_length=255)
    code = models.CharField(max_length=50)
    frequency = models.CharField(max_length=50)  # ANNUAL, SEMI_ANNUAL, QUARTERLY
    period_label = models.CharField(max_length=100)  # e.g., "Q1 2026"

    # Dates
    start_date = models.DateField()
    self_review_deadline = models.DateField()
    reviewer_deadline = models.DateField()
    signoff_deadline = models.DateField()
    lock_date = models.DateField()

    status = models.CharField(max_length=30, choices=Status.choices, default=Status.DRAFT)
    default_template = models.ForeignKey(PerformanceTemplate, on_delete=models.PROTECT,
                                         null=True, blank=True, related_name='cycles_default')

    class Meta:
        unique_together = [['org', 'code']]
        db_table = 'performance_cycles'
        verbose_name = 'Performance Cycle'
        verbose_name_plural = 'Performance Cycles'
        indexes = [
            models.Index(fields=['org', 'status']),  # Filter by status
        ]


class AppraisalRecord(AbstractBaseModel):
    """One appraisal per employee per cycle."""
    class Status(models.TextChoices):
        NOT_ASSIGNED = 'NOT_ASSIGNED', 'Not Assigned'
        ASSIGNED = 'ASSIGNED', 'Assigned'
        SELF_REVIEW = 'SELF_REVIEW', 'Self Review in Progress'
        UNDER_REVIEW = 'UNDER_REVIEW', 'Under Review'
        READY = 'READY', 'Review Complete'
        PENDING_SIGNOFF = 'PENDING_SIGNOFF', 'Pending Sign-off'
        PUBLISHED = 'PUBLISHED', 'Published'
        ACKNOWLEDGED = 'ACKNOWLEDGED', 'Acknowledged'
        LOCKED = 'LOCKED', 'Locked'

    cycle = models.ForeignKey(PerformanceCycle, on_delete=models.CASCADE, related_name='appraisals')
    employee = models.ForeignKey(EmployeeProfile, on_delete=models.CASCADE, related_name='appraisals')

    # Snapshots for audit (preserve state even if employee changes dept/manager)
    employee_department_snapshot = models.ForeignKey(Department, on_delete=models.SET_NULL,
                                                     null=True, related_name='+')
    employee_manager_snapshot = models.ForeignKey(EmployeeProfile, on_delete=models.SET_NULL,
                                                   null=True, blank=True, related_name='+')

    # Template reference + frozen snapshot
    template = models.ForeignKey(PerformanceTemplate, on_delete=models.PROTECT, related_name='appraisals')
    template_version = models.IntegerField()
    template_snapshot = models.JSONField(default=dict, help_text="Frozen template structure for rendering/export")

    status = models.CharField(max_length=30, choices=Status.choices, default=Status.ASSIGNED)

    # Computed scores
    official_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    official_rating_label = models.CharField(max_length=100, null=True, blank=True)
    self_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    variance_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)

    # Timeline
    published_at = models.DateTimeField(null=True, blank=True)
    acknowledged_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        unique_together = [['org', 'cycle', 'employee']]
        db_table = 'appraisal_records'
        verbose_name = 'Appraisal Record'
        verbose_name_plural = 'Appraisal Records'
        indexes = [
            models.Index(fields=['cycle', 'status']),  # HR dashboard filtering
            models.Index(fields=['employee']),  # Employee's appraisal list
            models.Index(fields=['org', 'cycle']),  # Multi-tenant safety
            models.Index(fields=['status']),  # Bulk operations
        ]


class AppraisalReviewerAssignment(AbstractBaseModel):
    """Single source of truth for reviewer assignments."""
    class ReviewerRole(models.TextChoices):
        SELF = 'SELF', 'Self'
        PRIMARY = 'PRIMARY', 'Primary Reviewer'
        SECONDARY = 'SECONDARY', 'Secondary Reviewer'
        DEPARTMENT_HEAD = 'DEPARTMENT_HEAD', 'Department Head'

    class ContributionMode(models.TextChoices):
        OFFICIAL = 'OFFICIAL', 'Official'
        ADVISORY = 'ADVISORY', 'Advisory'
        NONE = 'NONE', 'None'

    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        IN_PROGRESS = 'IN_PROGRESS', 'In Progress'
        SUBMITTED = 'SUBMITTED', 'Submitted'
        SKIPPED = 'SKIPPED', 'Skipped'

    appraisal = models.ForeignKey(AppraisalRecord, on_delete=models.CASCADE, related_name='reviewer_assignments')
    reviewer = models.ForeignKey(EmployeeProfile, on_delete=models.CASCADE, related_name='review_assignments')
    reviewer_role = models.CharField(max_length=20, choices=ReviewerRole.choices)
    contribution_mode = models.CharField(max_length=20, choices=ContributionMode.choices,
                                         default=ContributionMode.OFFICIAL)
    score_weight = models.DecimalField(max_digits=5, decimal_places=2, default=1.0)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    due_date = models.DateField(null=True, blank=True)
    submitted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        unique_together = [['org', 'appraisal', 'reviewer_role']]
        db_table = 'appraisal_reviewer_assignments'
        verbose_name = 'Reviewer Assignment'
        verbose_name_plural = 'Reviewer Assignments'
        indexes = [
            models.Index(fields=['reviewer', 'status']),  # Find pending reviews for a reviewer
            models.Index(fields=['appraisal', 'status']),  # Filter by appraisal + status
            models.Index(fields=['appraisal']),  # All assignments for an appraisal
        ]


class AppraisalResponse(AbstractBaseModel):
    """Actual answers by reviewer against template items."""
    appraisal = models.ForeignKey(AppraisalRecord, on_delete=models.CASCADE, related_name='responses')
    reviewer_assignment = models.ForeignKey(AppraisalReviewerAssignment, on_delete=models.CASCADE,
                                            related_name='responses')
    template_item = models.ForeignKey(PerformanceTemplateItem, on_delete=models.PROTECT,
                                      related_name='responses')
    actor = models.ForeignKey(EmployeeProfile, on_delete=models.CASCADE, related_name='appraisal_responses')
    numeric_value = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    text_value = models.TextField(blank=True)
    json_value = models.JSONField(default=dict, blank=True)
    is_submitted = models.BooleanField(default=False)  # Distinguishes draft from submitted

    class Meta:
        unique_together = [['org', 'appraisal', 'reviewer_assignment', 'template_item']]
        db_table = 'appraisal_responses'
        verbose_name = 'Appraisal Response'
        verbose_name_plural = 'Appraisal Responses'
        indexes = [
            models.Index(fields=['appraisal']),  # Load all responses for an appraisal
            models.Index(fields=['reviewer_assignment']),  # Load by assignment
            models.Index(fields=['appraisal', 'is_submitted']),  # Scoring: only submitted
        ]


class AppraisalSectionScore(AbstractBaseModel):
    """Persisted score breakdown per section per reviewer context."""
    class ScoreContext(models.TextChoices):
        SELF = 'SELF', 'Self'
        PRIMARY = 'PRIMARY', 'Primary'
        SECONDARY = 'SECONDARY', 'Secondary'
        OFFICIAL = 'OFFICIAL', 'Official'

    appraisal = models.ForeignKey(AppraisalRecord, on_delete=models.CASCADE, related_name='section_scores')
    template_section = models.ForeignKey(PerformanceTemplateSection, on_delete=models.PROTECT,
                                        related_name='scores')
    score_context = models.CharField(max_length=20, choices=ScoreContext.choices)
    raw_score = models.DecimalField(max_digits=5, decimal_places=2)
    weighted_score = models.DecimalField(max_digits=5, decimal_places=2)
    normalized_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    calculated_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [['org', 'appraisal', 'template_section', 'score_context']]
        db_table = 'appraisal_section_scores'
        verbose_name = 'Section Score'
        verbose_name_plural = 'Section Scores'


class AppraisalSignoff(AbstractBaseModel):
    """Tracks approvals and acknowledgments."""
    class SignoffRole(models.TextChoices):
        EMPLOYEE = 'EMPLOYEE', 'Employee Acknowledgment'
        MANAGER = 'MANAGER', 'Manager Approval'
        HR = 'HR', 'HR Review'
        DEPARTMENT_HEAD = 'DEPARTMENT_HEAD', 'Department Head'

    class Action(models.TextChoices):
        APPROVE = 'APPROVE', 'Approve'
        ACKNOWLEDGE = 'ACKNOWLEDGE', 'Acknowledge'
        REQUEST_CHANGES = 'REQUEST_CHANGES', 'Request Changes'
        REJECT = 'REJECT', 'Reject'

    appraisal = models.ForeignKey(AppraisalRecord, on_delete=models.CASCADE, related_name='signoffs')
    reviewer_assignment = models.ForeignKey(AppraisalReviewerAssignment, on_delete=models.SET_NULL,
                                            null=True, blank=True, related_name='signoffs')
    signoff_role = models.CharField(max_length=20, choices=SignoffRole.choices)
    actor = models.ForeignKey(EmployeeProfile, on_delete=models.CASCADE, related_name='appraisal_signoffs')
    action = models.CharField(max_length=20, choices=Action.choices)
    comment = models.TextField(blank=True)
    acted_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'appraisal_signoffs'
        verbose_name = 'Appraisal Sign-off'
        verbose_name_plural = 'Appraisal Sign-offs'


class DevelopmentPlan(AbstractBaseModel):
    """Post-review action items for employee development."""
    class Status(models.TextChoices):
        NOT_STARTED = 'NOT_STARTED', 'Not Started'
        IN_PROGRESS = 'IN_PROGRESS', 'In Progress'
        COMPLETE = 'COMPLETE', 'Complete'
        CANCELLED = 'CANCELLED', 'Cancelled'

    appraisal = models.ForeignKey(AppraisalRecord, on_delete=models.CASCADE, related_name='development_plans')
    title = models.CharField(max_length=255)
    development_area = models.CharField(max_length=100)
    action_item = models.TextField()
    owner = models.ForeignKey(EmployeeProfile, on_delete=models.CASCADE, related_name='owned_development_plans')
    target_date = models.DateField()
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.NOT_STARTED)

    class Meta:
        db_table = 'development_plans'
        verbose_name = 'Development Plan'
        verbose_name_plural = 'Development Plans'
```

### Key Relationships

```
PerformanceCycle (1)
    └── AppraisalRecord (many, 1 per employee per cycle)
            ├── AppraisalReviewerAssignment (many, reviewers)
            │       └── AppraisalResponse (many, answers per item)
            ├── AppraisalSectionScore (many, persisted scores)
            ├── AppraisalSignoff (many, approvals/acknowledgments)
            ├── DevelopmentPlan (many, action items)
            └── template_snapshot (JSONField, frozen structure)
```

## Serializer Specifications

### PerformanceTemplateSerializer

```python
# performance/serializers.py

from rest_framework import serializers
from .models import *


class RatingScaleOptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = RatingScaleOption
        fields = ['id', 'value', 'label', 'description', 'sort_order']


class RatingScaleSerializer(serializers.ModelSerializer):
    options = RatingScaleOptionSerializer(many=True, read_only=True)

    class Meta:
        model = RatingScale
        fields = ['id', 'name', 'code', 'min_value', 'max_value', 'normalized_to',
                  'is_default', 'is_active', 'options']


class PerformanceTemplateItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = PerformanceTemplateItem
        fields = ['id', 'key', 'label', 'description', 'item_type', 'weight',
                  'rating_scale', 'is_required', 'affects_score', 'sort_order']


class PerformanceTemplateSectionSerializer(serializers.ModelSerializer):
    items = PerformanceTemplateItemSerializer(many=True, read_only=True)

    class Meta:
        model = PerformanceTemplateSection
        fields = ['id', 'key', 'title', 'section_type', 'weight', 'sort_order',
                  'is_scored', 'is_required', 'items']


class PerformanceTemplateSerializer(serializers.ModelSerializer):
    sections = PerformanceTemplateSectionSerializer(many=True, read_only=True)

    class Meta:
        model = PerformanceTemplate
        fields = ['id', 'name', 'code', 'version', 'status', 'scoring_model',
                  'scoring_params', 'normalization_target', 'signoff_policy',
                  'activated_at', 'sections']
        read_only_fields = ['activated_at']
```


### AppraisalDetailSerializer

```python
class ReviewerAssignmentSerializer(serializers.ModelSerializer):
    reviewer_name = serializers.CharField(source='reviewer.user.get_full_name', read_only=True)

    class Meta:
        model = AppraisalReviewerAssignment
        fields = ['id', 'reviewer', 'reviewer_name', 'reviewer_role', 'contribution_mode',
                  'score_weight', 'status', 'due_date', 'submitted_at']


class AppraisalResponseSerializer(serializers.ModelSerializer):
    class Meta:
        model = AppraisalResponse
        fields = ['id', 'template_item', 'numeric_value', 'text_value', 'json_value', 'is_submitted']


class AppraisalRecordSerializer(serializers.ModelSerializer):
    reviewer_assignments = ReviewerAssignmentSerializer(many=True, read_only=True)
    responses = AppraisalResponseSerializer(many=True, read_only=True)
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)

    class Meta:
        model = AppraisalRecord
        fields = ['id', 'cycle', 'employee', 'employee_name', 'status', 'template',
                  'official_score', 'self_score', 'variance_score', 'published_at',
                  'acknowledged_at', 'reviewer_assignments', 'responses']


class AppraisalDetailSerializer(serializers.ModelSerializer):
    """
    Extended serializer for appraisal detail view.
    Includes actor_context for permission-aware UI rendering.
    """
    appraisal = serializers.SerializerMethodField()
    actor_context = serializers.SerializerMethodField()

    def get_appraisal(self, obj):
        return AppraisalRecordSerializer(obj).data

    def get_actor_context(self, obj):
        """
        Compute what the current actor can do with this appraisal.
        Called from view with request.user.
        """
        request = self.context.get('request')
        if not request or not request.user.employee_profile:
            return None

        actor = request.user.employee_profile
        assignment = obj.reviewer_assignments.filter(
            reviewer=actor,
            status__in=['PENDING', 'IN_PROGRESS']
        ).first()

        return {
            'can_view': self._can_view(actor, obj),
            'can_edit': self._can_edit(actor, obj),
            'can_submit': assignment is not None and assignment.status != 'SUBMITTED',
            'can_publish': actor.role == EmployeeProfile.Role.ADMIN,
            'can_acknowledge': obj.employee == actor and obj.status == 'PUBLISHED',
            'current_assignment': ReviewerAssignmentSerializer(assignment).data if assignment else None,
            'allowed_actions': self._get_allowed_actions(actor, obj),
        }
```

## Edge Cases and Error Handling

### Scoring Edge Cases

| Scenario | Behavior |
|----------|----------|
| Only self-review submitted | Calculate self_score, official_score remains null |
| Primary not submitted, secondary submitted | Official_score uses secondary if template allows |
| All reviewers skipped | Official_score = null, HR must manually assign score |
| Template has no scored items | Official_score = null, variance = null |
| Rating scale mismatch | Ignore item in scoring, log warning |

### Bulk Assignment Edge Cases

| Scenario | Behavior |
|----------|----------|
| Employee has no department | Use org-global template |
| Department has no template | Use org-global template, fallback to cycle default |
| Multiple templates for same department | Use highest priority active template |
| Cycle has no default template | Raise error, require manual template per employee |

### State Machine Edge Cases

| Scenario | Behavior |
|----------|----------|
| Transition to LOCKED | Freeze all reviewer assignments, prevent further edits |
| Reopen from LOCKED | Reset to ASSIGNED, clear submitted_at timestamps |
| Publish before all reviews complete | Warning but allowed (HR discretion) |
| Acknowledge timeout | Auto-acknowledge after X days (configurable) |

## Migration Plan

### Initial Migration (Phase 1)

Single migration creating all tables:

```bash
python manage.py makemigrations performance
python manage.py migrate performance
```

### Seed Data (Phase 1)

Create management command for default rating scales:

```bash
python manage.py seed_rating_scales
```

Seeds:
- 1-5 scale (1=Poor, 5=Excellent)
- 1-10 scale
- Exceeds/Meets/Below scale

### Phased Rollout

No data migrations needed for V1. Each phase adds new features but doesn't change existing schema.

```
PerformanceCycle
    └── AppraisalRecord (1 per employee per cycle)
            ├── AppraisalReviewerAssignment (multiple reviewers)
            │       └── AppraisalResponse (answers per template item)
            ├── AppraisalSectionScore (persisted scores per context)
            ├── AppraisalSignoff (approvals/acknowledgments)
            ├── DevelopmentPlan (post-review action items)
            └── template_snapshot (frozen template JSON)
```

### Frontend Routes

```typescript
// frontend/src/routes/index.ts - Add to existing routes

export const performanceRoutes = [
  // Employee routes
  {
    path: '/performance',
    element: <ProtectedRoute><EmployeePerformanceListPage /></ProtectedRoute>,
  },
  {
    path: '/performance/:id',
    element: <ProtectedRoute><EmployeeAppraisalDetailPage /></ProtectedRoute>,
  },

  // Manager routes
  {
    path: '/manager/performance',
    element: <ManagerRoute><ManagerPerformanceListPage /></ManagerRoute>,
  },
  {
    path: '/manager/performance/:id',
    element: <ManagerRoute><ManagerAppraisalDetailPage /></ManagerRoute>,
  },

  // HR/Admin routes
  {
    path: '/hr/performance',
    element: <HRRoute><HRPerformanceDashboard /></HRRoute>,
  },
  {
    path: '/hr/performance/cycles',
    element: <HRRoute><CycleListPage /></HRRoute>,
  },
  {
    path: '/hr/performance/cycles/:id',
    element: <HRRoute><CycleDetailPage /></HRRoute>,
  },
  {
    path: '/hr/performance/templates',
    element: <HRRoute><TemplateListPage /></HRRoute>,
  },
  {
    path: '/hr/performance/templates/:id',
    element: <HRRoute><TemplateDetailPage /></HRRoute>,
  },
  {
    path: '/hr/performance/templates/new',
    element: <HRRoute><TemplateBuilderPage /></HRRoute>,
  },
];
```

### Query Keys

```typescript
// frontend/src/api/query-keys.ts

export const performanceKeys = {
  all: ['performance'] as const,

  // Rating scales
  ratingScales: () => [...performanceKeys.all, 'rating-scales'] as const,

  // Templates
  templates: () => [...performanceKeys.all, 'templates'] as const,
  template: (id: string) => [...performanceKeys.templates(), id] as const,

  // Cycles
  cycles: () => [...performanceKeys.all, 'cycles'] as const,
  cycle: (id: string) => [...performanceKeys.cycles(), id] as const,

  // Appraisals
  appraisals: (filters?: AppraisalFilters) =>
    [...performanceKeys.all, 'appraisals', filters] as const,
  appraisal: (id: string) => [...performanceKeys.appraisals(), id] as const,

  // Development plans
  developmentPlans: (appraisalId: string) =>
    [...performanceKeys.all, 'dev-plans', appraisalId] as const,

  // Dashboard
  dashboardHR: (cycleId: string) =>
    [...performanceKeys.all, 'dashboard', 'hr', cycleId] as const,
  dashboardManager: (cycleId: string) =>
    [...performanceKeys.all, 'dashboard', 'manager', cycleId] as const,
};
```

## Services

### Workflow Service (`performance/services/workflow.py`)

- `AppraisalWorkflow.transition(appraisal, to_status, actor)` - Main transition method
- `can_transition(from_status, to_status)` - Validates transition
- `_can_actor_act(actor, appraisal, action)` - Permission check

### Scoring Service (`performance/services/scoring.py`)

- `ScoringEngine.calculate_official_score(appraisal)` - Main entry point
- `calculate_section_score(appraisal, section, context)` - Per-section scoring
- Model-specific methods: `_primary_only`, `_weighted_average`, etc.

### Template Resolution (`performance/services/template_resolution.py`)

- `TemplateResolver.resolve(org, employee, cycle)` - Single employee
- `resolve_bulk(cycle, employee_queryset)` - Bulk with map

## API Endpoints

### Configuration
- `GET/POST /api/performance/rating-scales/`
- `GET/POST /api/performance/templates/`
- `GET/PATCH /api/performance/templates/{id}/`
- `POST /api/performance/templates/{id}/clone/`
- `POST /api/performance/templates/{id}/activate/`

### Cycles
- `GET/POST /api/performance/cycles/`
- `GET/PATCH /api/performance/cycles/{id}/`
- `POST /api/performance/cycles/{id}/assign/`

### Appraisals
- `GET /api/performance/appraisals/`
- `GET /api/performance/appraisals/{id}/`
- `POST /api/performance/appraisals/{id}/save-draft/`
- `POST /api/performance/appraisals/{id}/submit-self/`
- `POST /api/performance/appraisals/{id}/submit-primary/`
- `POST /api/performance/appraisals/{id}/publish/`
- `POST /api/performance/appraisals/{id}/acknowledge/`

### Development Plans
- `GET/POST /api/performance/appraisals/{id}/development-plans/`
- `PATCH /api/performance/development-plans/{id}/`

### Reporting
- `GET /api/performance/dashboard/hr/`
- `GET /api/performance/dashboard/managers/`
- `GET /api/performance/cycles/{id}/export/`

## Permissions

Permission is determined by role + appraisal status + reviewer assignment:

| Status | Employee | Manager | HR/Admin | Assigned Reviewer |
|--------|----------|---------|----------|-------------------|
| ASSIGNED | VIEW/EDIT_SELF | VIEW | VIEW/EDIT | VIEW/EDIT_ASSIGNED |
| UNDER_REVIEW | VIEW | VIEW/EDIT_ASSIGNED | VIEW/EDIT | VIEW/EDIT_ASSIGNED |
| PUBLISHED | VIEW/ACKNOWLEDGE | VIEW | VIEW/EDIT | VIEW |

## Database Indexes

Critical indexes for performance:
- `AppraisalRecord: (cycle, status)`, `(employee)`, `(org, cycle)`
- `AppraisalReviewerAssignment: (reviewer, status)`, `(appraisal, status)`
- `AppraisalResponse: (appraisal)`, `(appraisal, is_submitted)`

## Frontend Architecture

### API Client
Centralized client in `frontend/src/api/performance.ts` with typed methods.

### Query Keys
Defined in `frontend/src/api/query-keys.ts` using TanStack Query patterns.

### Types
Full TypeScript interfaces in `frontend/src/types/performance.ts` matching serializer fields.

### Components
- `AppraisalProgressHeader` - Status indicator
- `SectionRenderer` - Dynamic form rendering from template snapshot
- `RatingScaleInput` - Rating picker
- `ScoreSummaryCard` - Score display
- `SignoffPanel` - Approvals/acknowledgments

## Delivery Order

1. **Phase 1 (Weeks 1-2):** Models + indexes + basic tests
2. **Phase 2 (Weeks 3-4):** Template CRUD + builder UI
3. **Phase 3 (Weeks 5-6):** Cycles + assignment engine
4. **Phase 4 (Weeks 7-9):** Review workflow + scoring
5. **Phase 5 (Weeks 10-11):** Sign-off + development plans
6. **Phase 6 (Weeks 12-13):** Dashboards + exports

## Anti-Decisions

- No separate appraisal audit table (reuse `audit.AuditLog`)
- No job-role scoping in V1 (department-only)
- No separate template version table (status flag + hook)
- No role-master-data model until explicitly needed
- No PDF-driven data model (workflow first)
