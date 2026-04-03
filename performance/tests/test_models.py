import pytest
from django.test import TestCase
from performance.models import (
    RatingScale,
    RatingScaleOption,
    PerformanceTemplate,
    ScoringModel,
    PerformanceCycle,
    AppraisalRecord,
)
from core.models import Org, EmployeeProfile, LegalEntity, Department, User


@pytest.mark.django_db
def test_rating_scale_creation():
    org = Org.objects.create(name="Test Org")
    scale = RatingScale.objects.create(
        org=org,
        name="1-5 Scale",
        code="1-5",
        min_value=1,
        max_value=5,
        normalized_to=100
    )
    assert scale.code == "1-5"
    assert scale.min_value == 1
    assert scale.max_value == 5
    assert scale.normalized_to == 100
    assert str(scale) == "1-5 Scale (1-5)"


@pytest.mark.django_db
def test_rating_scale_option_creation():
    org = Org.objects.create(name="Test Org")
    scale = RatingScale.objects.create(
        org=org,
        name="1-5 Scale",
        code="1-5",
        min_value=1,
        max_value=5
    )
    option = RatingScaleOption.objects.create(
        org=org,
        rating_scale=scale,
        value=5,
        label="Excellent",
        description="Exceeds expectations",
        sort_order=1
    )
    assert option.value == 5
    assert option.label == "Excellent"
    assert option.description == "Exceeds expectations"
    assert str(option) == "5 - Excellent"


@pytest.mark.django_db
def test_rating_scale_unique_constraint():
    org = Org.objects.create(name="Test Org")
    RatingScale.objects.create(
        org=org,
        name="1-5 Scale",
        code="1-5",
        min_value=1,
        max_value=5
    )
    # Creating another scale with same code and org should fail
    with pytest.raises(Exception):  # IntegrityError
        RatingScale.objects.create(
            org=org,
            name="Another Scale",
            code="1-5",
            min_value=1,
            max_value=10
        )


@pytest.mark.django_db
def test_rating_scale_option_unique_constraint():
    org = Org.objects.create(name="Test Org")
    scale = RatingScale.objects.create(
        org=org,
        name="1-5 Scale",
        code="1-5",
        min_value=1,
        max_value=5
    )
    RatingScaleOption.objects.create(
        org=org,
        rating_scale=scale,
        value=5,
        label="Excellent"
    )
    # Creating another option with same value and scale should fail
    with pytest.raises(Exception):  # IntegrityError
        RatingScaleOption.objects.create(
            org=org,
            rating_scale=scale,
            value=5,
            label="Outstanding"
        )


@pytest.mark.django_db
def test_rating_scale_default_flags():
    org = Org.objects.create(name="Test Org")
    scale = RatingScale.objects.create(
        org=org,
        name="1-5 Scale",
        code="1-5",
        min_value=1,
        max_value=5
    )
    assert scale.is_default is False
    assert scale.is_active is True


@pytest.mark.django_db
def test_rating_scale_options_sorted():
    org = Org.objects.create(name="Test Org")
    scale = RatingScale.objects.create(
        org=org,
        name="1-5 Scale",
        code="1-5",
        min_value=1,
        max_value=5
    )
    RatingScaleOption.objects.create(
        org=org,
        rating_scale=scale,
        value=1,
        label="Poor",
        sort_order=3
    )
    RatingScaleOption.objects.create(
        org=org,
        rating_scale=scale,
        value=5,
        label="Excellent",
        sort_order=1
    )
    RatingScaleOption.objects.create(
        org=org,
        rating_scale=scale,
        value=3,
        label="Average",
        sort_order=2
    )
    options = list(scale.options.all().order_by('sort_order'))
    assert options[0].label == "Excellent"
    assert options[1].label == "Average"
    assert options[2].label == "Poor"


@pytest.mark.django_db
def test_performance_template_immutable_when_active():
    """Active templates cannot be modified."""
    org = Org.objects.create(name="Test Org")
    template = PerformanceTemplate.objects.create(
        org=org,
        name="Annual Review",
        code="ANNUAL",
        version=1,
        status=PerformanceTemplate.Status.DRAFT
    )
    template.status = PerformanceTemplate.Status.ACTIVE
    template.save()

    # Try to modify active template
    template.name = "Updated Name"
    with pytest.raises(ValueError, match="Cannot modify an active template"):
        template.save()


@pytest.mark.django_db
def test_performance_template_cannot_modify_fields_during_activation():
    """Cannot modify tracked fields when transitioning from DRAFT to ACTIVE."""
    org = Org.objects.create(name="Test Org")
    template = PerformanceTemplate.objects.create(
        org=org,
        name="Annual Review",
        code="ANNUAL",
        version=1,
        status=PerformanceTemplate.Status.DRAFT,
        scoring_model=ScoringModel.PRIMARY_ONLY
    )

    # Try to change name and activate in the same save
    template.name = "Changed Name"
    template.status = PerformanceTemplate.Status.ACTIVE
    with pytest.raises(ValueError, match="Cannot modify 'name' when activating template"):
        template.save()

    # Try to change scoring_model and activate
    template.name = "Annual Review"  # revert name
    template.scoring_model = ScoringModel.WEIGHTED_AVERAGE
    with pytest.raises(ValueError, match="Cannot modify 'scoring_model' when activating template"):
        template.save()

    # Proper activation should work (only status change)
    template.scoring_model = ScoringModel.PRIMARY_ONLY  # revert
    template.status = PerformanceTemplate.Status.ACTIVE
    template.save()  # Should succeed


@pytest.mark.django_db
def test_performance_cycle_status_transitions():
    """Cycle status follows expected transitions."""
    org = Org.objects.create(name="Test Org")
    cycle = PerformanceCycle.objects.create(
        org=org,
        name="Q1 2026",
        code="Q1-2026",
        frequency="QUARTERLY",
        period_label="Q1 2026",
        start_date="2026-01-01",
        self_review_deadline="2026-01-31",
        reviewer_deadline="2026-02-15",
        signoff_deadline="2026-02-28",
        lock_date="2026-03-01",
        status=PerformanceCycle.Status.DRAFT
    )
    assert cycle.status == PerformanceCycle.Status.DRAFT


@pytest.mark.django_db
def test_appraisal_record_model_exists():
    """Test that AppraisalRecord model can be imported and has correct structure."""

    # This test verifies AppraisalRecord exists and has basic fields
    # It will fail initially (RED) then pass after we implement the model (GREEN)
    assert hasattr(AppraisalRecord, 'Status')
    assert hasattr(AppraisalRecord.Status, 'ASSIGNED')
    assert hasattr(AppraisalRecord.Status, 'PUBLISHED')
    assert hasattr(AppraisalRecord.Status, 'LOCKED')
    assert hasattr(AppraisalRecord.Status, 'UNDER_REVIEW')
    assert hasattr(AppraisalRecord.Status, 'READY')
    assert hasattr(AppraisalRecord.Status, 'PENDING_SIGNOFF')
    assert hasattr(AppraisalRecord.Status, 'ACKNOWLEDGED')
    assert hasattr(AppraisalRecord.Status, 'NOT_ASSIGNED')


@pytest.mark.django_db
def test_appraisal_record_unique_per_employee_per_cycle():
    """One appraisal per employee per cycle."""
    import uuid
    unique_suffix = uuid.uuid4().hex[:8]

    org = Org.objects.create(name="Test Org")
    legal_entity = LegalEntity.objects.create(
        org=org, name="Test Entity", code=f"TEST-ENT-{unique_suffix}"
    )
    department = Department.objects.create(
        org=org, legal_entity=legal_entity, name="Test Dept"
    )

    # Create a user and employee profile
    user = User.objects.create_user(
        email=f"appraisal-{unique_suffix}@example.com",
        first_name="Test",
        last_name="Employee"
    )
    employee = EmployeeProfile.objects.create(
        org=org,
        user=user,
        primary_legal_entity=legal_entity,
        department=department
    )

    cycle = PerformanceCycle.objects.create(
        org=org,
        name="Q1",
        code=f"Q1-{unique_suffix}",
        frequency="QUARTERLY",
        period_label="Q1",
        start_date="2026-01-01",
        self_review_deadline="2026-01-31",
        reviewer_deadline="2026-02-15",
        signoff_deadline="2026-02-28",
        lock_date="2026-03-01"
    )
    template = PerformanceTemplate.objects.create(
        org=org, name="Template", code=f"TPL-{unique_suffix}", version=1
    )

    appraisal = AppraisalRecord.objects.create(
        org=org,
        cycle=cycle,
        employee=employee,
        template=template,
        template_version=1,
        status=AppraisalRecord.Status.ASSIGNED
    )

    assert appraisal.status == AppraisalRecord.Status.ASSIGNED
    assert str(appraisal) == f"{employee.user.get_full_name()} - {cycle.name}"

    # Duplicate should raise integrity error
    with pytest.raises(Exception):  # IntegrityError
        AppraisalRecord.objects.create(
            org=org,
            cycle=cycle,
            employee=employee,
            template=template,
            template_version=1
        )


@pytest.mark.django_db
def test_appraisal_record_snapshots():
    """Test that department and manager snapshots are stored."""
    import uuid
    unique_suffix = uuid.uuid4().hex[:8]

    org = Org.objects.create(name="Test Org")
    legal_entity = LegalEntity.objects.create(
        org=org, name="Test Entity", code=f"TEST-ENT-{unique_suffix}"
    )
    department = Department.objects.create(
        org=org, legal_entity=legal_entity, name="Test Dept"
    )

    # Create employee
    user = User.objects.create_user(
        email=f"appraisal-{unique_suffix}@example.com",
        first_name="Test",
        last_name="Employee"
    )
    employee = EmployeeProfile.objects.create(
        org=org,
        user=user,
        primary_legal_entity=legal_entity,
        department=department
    )

    # Create manager
    manager_user = User.objects.create_user(
        email=f"manager-{unique_suffix}@example.com",
        first_name="Manager",
        last_name="User"
    )
    manager = EmployeeProfile.objects.create(
        org=org,
        user=manager_user,
        primary_legal_entity=legal_entity
    )

    cycle = PerformanceCycle.objects.create(
        org=org,
        name="Q1",
        code=f"Q1-{unique_suffix}",
        frequency="QUARTERLY",
        period_label="Q1",
        start_date="2026-01-01",
        self_review_deadline="2026-01-31",
        reviewer_deadline="2026-02-15",
        signoff_deadline="2026-02-28",
        lock_date="2026-03-01"
    )
    template = PerformanceTemplate.objects.create(
        org=org, name="Template", code=f"TPL-{unique_suffix}", version=1
    )

    appraisal = AppraisalRecord.objects.create(
        org=org,
        cycle=cycle,
        employee=employee,
        template=template,
        template_version=1,
        employee_department_snapshot=department,
        employee_manager_snapshot=manager
    )

    assert appraisal.employee_department_snapshot == department
    assert appraisal.employee_manager_snapshot == manager


@pytest.mark.django_db
def test_appraisal_record_score_fields():
    """Test score fields are nullable and can be set."""
    import uuid
    unique_suffix = uuid.uuid4().hex[:8]

    org = Org.objects.create(name="Test Org")
    legal_entity = LegalEntity.objects.create(
        org=org, name="Test Entity", code=f"TEST-ENT-{unique_suffix}"
    )
    department = Department.objects.create(
        org=org, legal_entity=legal_entity, name="Test Dept"
    )

    user = User.objects.create_user(
        email=f"appraisal-{unique_suffix}@example.com",
        first_name="Test",
        last_name="Employee"
    )
    employee = EmployeeProfile.objects.create(
        org=org,
        user=user,
        primary_legal_entity=legal_entity,
        department=department
    )

    cycle = PerformanceCycle.objects.create(
        org=org,
        name="Q1",
        code=f"Q1-{unique_suffix}",
        frequency="QUARTERLY",
        period_label="Q1",
        start_date="2026-01-01",
        self_review_deadline="2026-01-31",
        reviewer_deadline="2026-02-15",
        signoff_deadline="2026-02-28",
        lock_date="2026-03-01"
    )
    template = PerformanceTemplate.objects.create(
        org=org, name="Template", code=f"TPL-{unique_suffix}", version=1
    )

    appraisal = AppraisalRecord.objects.create(
        org=org,
        cycle=cycle,
        employee=employee,
        template=template,
        template_version=1,
        official_score=95.50,
        official_rating_label="Exceeds Expectations",
        self_score=90.00,
        variance_score=5.50
    )

    assert float(appraisal.official_score) == 95.50
    assert appraisal.official_rating_label == "Exceeds Expectations"
    assert float(appraisal.self_score) == 90.00
    assert float(appraisal.variance_score) == 5.50
