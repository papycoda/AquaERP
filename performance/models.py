from django.db import models
from core.models import AbstractBaseModel, Org, EmployeeProfile, Department


class RatingScale(AbstractBaseModel):
    """Reusable rating system (e.g., 1-5 scale, Exceeds/Meets/Below)."""
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=50)
    min_value = models.DecimalField(max_digits=5, decimal_places=2)
    max_value = models.DecimalField(max_digits=5, decimal_places=2)
    normalized_to = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        null=True,
        help_text="Target value for normalization"
    )
    is_default = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        unique_together = [['org', 'code']]
        db_table = 'rating_scales'
        verbose_name = 'Rating Scale'
        verbose_name_plural = 'Rating Scales'

    def __str__(self):
        return f"{self.name} ({self.code})"


class RatingScaleOption(AbstractBaseModel):
    """Discrete labels for a scale."""
    rating_scale = models.ForeignKey(
        RatingScale,
        on_delete=models.CASCADE,
        related_name='options'
    )
    value = models.DecimalField(max_digits=5, decimal_places=2)
    label = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    sort_order = models.IntegerField(default=0)

    class Meta:
        unique_together = [['org', 'rating_scale', 'value']]
        db_table = 'rating_scale_options'
        verbose_name = 'Rating Scale Option'
        verbose_name_plural = 'Rating Scale Options'

    def __str__(self):
        return f"{self.value} - {self.label}"


class ScoringModel(models.TextChoices):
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

    scoring_model = models.CharField(max_length=30, choices=ScoringModel.choices,
                                    default=ScoringModel.PRIMARY_ONLY)
    scoring_params = models.JSONField(default=dict, blank=True)
    normalization_target = models.DecimalField(max_digits=5, decimal_places=2, null=True)
    signoff_policy = models.JSONField(default=dict, blank=True)

    activated_at = models.DateTimeField(null=True, blank=True)
    activated_by = models.ForeignKey(EmployeeProfile, on_delete=models.SET_NULL,
                                     null=True, blank=True, related_name='activated_templates')

    class Meta:
        unique_together = [['org', 'code', 'version']]
        db_table = 'performance_templates'
        verbose_name = 'Performance Template'
        verbose_name_plural = 'Performance Templates'
        indexes = [
            models.Index(fields=['org', 'code', 'status']),
        ]

    def __str__(self):
        return f"{self.name} v{self.version} ({self.status})"

    def save(self, *args, **kwargs):
        # Fields that are allowed to change when activating a template
        _ALLOWED_FIELDS_ON_ACTIVATE = {'status', 'activated_at', 'activated_by'}

        if self.pk:
            # Fetch the current database state
            try:
                current = PerformanceTemplate.objects.get(pk=self.pk)
            except PerformanceTemplate.DoesNotExist:
                # New instance or deleted instance, proceed with normal save
                pass
            else:
                # Check if we're transitioning to ACTIVE status
                is_transitioning_to_active = (
                    current.status != self.Status.ACTIVE and
                    self.status == self.Status.ACTIVE
                )

                if is_transitioning_to_active:
                    # Check if any field other than allowed fields has changed
                    for field in self._meta.fields:
                        field_name = field.name
                        if field_name in _ALLOWED_FIELDS_ON_ACTIVATE:
                            continue

                        # Compare current value with database value
                        current_value = getattr(current, field_name)
                        new_value = getattr(self, field_name)
                        if current_value != new_value:
                            raise ValueError(
                                f"Cannot modify '{field_name}' when activating template. "
                                f"Activate first, then create a new version for changes."
                            )

                # Also block modifications if already ACTIVE
                if self.status == self.Status.ACTIVE and current.status == self.Status.ACTIVE:
                    raise ValueError("Cannot modify an active template. Create a new version instead.")

        super().save(*args, **kwargs)


class PerformanceTemplateSection(AbstractBaseModel):
    """Section within a template."""
    class SectionType(models.TextChoices):
        RATING = 'RATING', 'Rating Questions'
        TARGET_ACTUAL = 'TARGET_ACTUAL', 'Target vs Actual'
        TEXT = 'TEXT', 'Open-ended Text'

    template = models.ForeignKey(PerformanceTemplate, on_delete=models.CASCADE,
                                 related_name='sections')
    key = models.CharField(max_length=50)
    title = models.CharField(max_length=255)
    section_type = models.CharField(max_length=50, choices=SectionType.choices)
    weight = models.DecimalField(max_digits=5, decimal_places=2, default=1.0)
    sort_order = models.IntegerField(default=0)
    is_scored = models.BooleanField(default=True)
    is_required = models.BooleanField(default=True)

    class Meta:
        unique_together = [['org', 'template', 'key']]
        db_table = 'performance_template_sections'
        verbose_name = 'Performance Template Section'
        verbose_name_plural = 'Performance Template Sections'

    def __str__(self):
        return self.title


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
    visibility_rules = models.JSONField(default=dict, blank=True)
    sort_order = models.IntegerField(default=0)
    metadata = models.JSONField(default=dict, blank=True)

    class Meta:
        unique_together = [['org', 'section', 'key']]
        db_table = 'performance_template_items'
        verbose_name = 'Performance Template Item'
        verbose_name_plural = 'Performance Template Items'

    def __str__(self):
        return self.label


class PerformanceTemplateScope(AbstractBaseModel):
    """Defines where a template applies."""
    template = models.ForeignKey(PerformanceTemplate, on_delete=models.CASCADE,
                                 related_name='scopes')
    department = models.ForeignKey(Department, on_delete=models.CASCADE, null=True, blank=True,
                                   related_name='template_scopes')
    priority = models.IntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = 'performance_template_scopes'
        verbose_name = 'Performance Template Scope'
        verbose_name_plural = 'Performance Template Scopes'
        indexes = [
            models.Index(fields=['org', 'department', 'is_active']),
        ]

    def __str__(self):
        dept_name = self.department.name if self.department else 'All Departments'
        return f"{self.template.name} - {dept_name}"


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
    frequency = models.CharField(max_length=50)
    period_label = models.CharField(max_length=100)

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
            models.Index(fields=['org', 'status']),
        ]

    def __str__(self):
        return f"{self.name} ({self.code})"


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

    employee_department_snapshot = models.ForeignKey(
        Department,
        on_delete=models.SET_NULL,
        null=True,
        related_name='+'
    )
    employee_manager_snapshot = models.ForeignKey(
        EmployeeProfile,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='+'
    )

    template = models.ForeignKey(PerformanceTemplate, on_delete=models.PROTECT, related_name='appraisals')
    template_version = models.IntegerField()
    template_snapshot = models.JSONField(default=dict)

    status = models.CharField(max_length=30, choices=Status.choices, default=Status.ASSIGNED)

    official_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    official_rating_label = models.CharField(max_length=100, null=True, blank=True)
    self_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    variance_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)

    published_at = models.DateTimeField(null=True, blank=True)
    acknowledged_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        unique_together = [['org', 'cycle', 'employee']]
        db_table = 'appraisal_records'
        verbose_name = 'Appraisal Record'
        verbose_name_plural = 'Appraisal Records'
        indexes = [
            models.Index(fields=['cycle', 'status']),
            models.Index(fields=['employee']),
            models.Index(fields=['org', 'cycle']),
            models.Index(fields=['status']),
        ]

    def __str__(self):
        return f"{self.employee.user.get_full_name()} - {self.cycle.name}"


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
        unique_together = [['org', 'appraisal', 'reviewer']]
        db_table = 'appraisal_reviewer_assignments'
        verbose_name = 'Appraisal Reviewer Assignment'
        verbose_name_plural = 'Appraisal Reviewer Assignments'
        indexes = [
            models.Index(fields=['reviewer', 'status']),
            models.Index(fields=['appraisal', 'status']),
        ]

    def __str__(self):
        return f"{self.reviewer.user.get_full_name()} - {self.reviewer_role}"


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
    is_submitted = models.BooleanField(default=False)

    class Meta:
        unique_together = [['org', 'appraisal', 'reviewer_assignment', 'template_item']]
        db_table = 'appraisal_responses'
        verbose_name = 'Appraisal Response'
        verbose_name_plural = 'Appraisal Responses'
        indexes = [
            models.Index(fields=['reviewer_assignment']),
            models.Index(fields=['appraisal', 'is_submitted']),
        ]

    def __str__(self):
        return f"{self.appraisal.employee.user.get_full_name()} - {self.template_item.label}"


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
    raw_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True,
                                     help_text='Raw score before weighting is applied')
    weighted_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True,
                                         help_text='Score after applying section weight')
    normalized_score = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True,
                                           help_text='Score normalized to target value')
    calculated_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [['org', 'appraisal', 'template_section', 'score_context']]
        db_table = 'appraisal_section_scores'
        verbose_name = 'Appraisal Section Score'
        verbose_name_plural = 'Appraisal Section Scores'

    def __str__(self):
        return f"{self.template_section.title} ({self.score_context}): {self.raw_score}"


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
        unique_together = [['org', 'appraisal', 'signoff_role']]
        db_table = 'appraisal_signoffs'
        verbose_name = 'Appraisal Signoff'
        verbose_name_plural = 'Appraisal Signoffs'
        indexes = [
            models.Index(fields=['appraisal', 'signoff_role']),
            models.Index(fields=['appraisal', 'action']),
        ]

    def __str__(self):
        return f"{self.get_signoff_role_display()} - {self.get_action_display()}"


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
        indexes = [
            models.Index(fields=['owner', 'status']),
            models.Index(fields=['appraisal']),
            models.Index(fields=['target_date', 'status']),
        ]

    def __str__(self):
        return f"{self.title} - {self.get_status_display()}"
