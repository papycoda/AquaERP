"""Access helpers for relationship-based appraisal permissions."""

from __future__ import annotations

from django.db.models import Q, QuerySet

from core.models import EmployeeProfile
from performance.models import AppraisalRecord, AppraisalReviewerAssignment

OFFICIAL_REVIEWER_ROLES = (
    AppraisalReviewerAssignment.ReviewerRole.PRIMARY,
    AppraisalReviewerAssignment.ReviewerRole.SECONDARY,
    AppraisalReviewerAssignment.ReviewerRole.DEPARTMENT_HEAD,
)


def _reviewer_assignments(appraisal: AppraisalRecord) -> list[AppraisalReviewerAssignment]:
    return list(appraisal.reviewer_assignments.all())


def get_self_assignment(
    appraisal: AppraisalRecord,
    actor: EmployeeProfile,
) -> AppraisalReviewerAssignment | None:
    return next(
        (
            assignment
            for assignment in _reviewer_assignments(appraisal)
            if assignment.reviewer_id == actor.id
            and assignment.reviewer_role == AppraisalReviewerAssignment.ReviewerRole.SELF
        ),
        None,
    )


def get_official_assignment(
    appraisal: AppraisalRecord,
    actor: EmployeeProfile,
) -> AppraisalReviewerAssignment | None:
    return next(
        (
            assignment
            for assignment in _reviewer_assignments(appraisal)
            if assignment.reviewer_id == actor.id
            and assignment.reviewer_role in OFFICIAL_REVIEWER_ROLES
        ),
        None,
    )


def get_current_assignment(
    appraisal: AppraisalRecord,
    actor: EmployeeProfile,
) -> AppraisalReviewerAssignment | None:
    if appraisal.employee_id == actor.id:
        return get_self_assignment(appraisal, actor)
    return get_official_assignment(appraisal, actor)


def can_view_appraisal(appraisal: AppraisalRecord, actor: EmployeeProfile) -> bool:
    if appraisal.org_id != actor.org_id:
        return False

    if appraisal.employee_id == actor.id:
        return True

    if get_official_assignment(appraisal, actor):
        return True

    return actor.role == EmployeeProfile.Role.ADMIN


def build_actor_context(appraisal: AppraisalRecord, actor: EmployeeProfile) -> dict[str, object]:
    is_subject = appraisal.employee_id == actor.id
    self_assignment = get_self_assignment(appraisal, actor)
    official_assignment = get_official_assignment(appraisal, actor)

    viewer_scope = 'none'
    current_assignment = None

    if is_subject:
        viewer_scope = 'subject'
        current_assignment = self_assignment
    elif official_assignment:
        viewer_scope = 'reviewer'
        current_assignment = official_assignment
    elif actor.role == EmployeeProfile.Role.ADMIN and appraisal.org_id == actor.org_id:
        viewer_scope = 'admin'

    can_view = viewer_scope != 'none'
    can_save_draft = False
    can_submit_self = False
    can_submit_review = False
    can_publish = False
    can_acknowledge = False
    can_manage_workflow = False
    editable_assignment_ids: list[str] = []

    if is_subject and self_assignment:
        self_editable = appraisal.status in {
            AppraisalRecord.Status.ASSIGNED,
            AppraisalRecord.Status.SELF_REVIEW,
        }
        can_save_draft = self_editable and self_assignment.status != AppraisalReviewerAssignment.Status.SUBMITTED
        can_submit_self = self_editable and self_assignment.status != AppraisalReviewerAssignment.Status.SUBMITTED
        can_acknowledge = appraisal.status == AppraisalRecord.Status.PUBLISHED
        if can_save_draft:
            editable_assignment_ids.append(str(self_assignment.id))

    if official_assignment and not is_subject:
        review_editable = appraisal.status == AppraisalRecord.Status.UNDER_REVIEW
        can_save_draft = review_editable and official_assignment.status != AppraisalReviewerAssignment.Status.SUBMITTED
        can_submit_review = (
            review_editable
            and official_assignment.status != AppraisalReviewerAssignment.Status.SUBMITTED
        )
        if can_save_draft:
            editable_assignment_ids.append(str(official_assignment.id))

    if actor.role == EmployeeProfile.Role.ADMIN and not is_subject and appraisal.org_id == actor.org_id:
        can_manage_workflow = True
        can_publish = appraisal.status in {
            AppraisalRecord.Status.READY,
            AppraisalRecord.Status.PENDING_SIGNOFF,
        }

    allowed_actions: list[str] = []
    if can_save_draft:
        allowed_actions.append('save_draft')
    if can_submit_self:
        allowed_actions.append('submit_self')
    if can_submit_review:
        allowed_actions.append('submit_review')
    if can_publish:
        allowed_actions.append('publish')
    if can_acknowledge:
        allowed_actions.append('acknowledge')
    if can_manage_workflow:
        allowed_actions.append('manage_workflow')

    return {
        'viewer_scope': viewer_scope,
        'is_subject': is_subject,
        'can_view': can_view,
        'can_save_draft': can_save_draft,
        'can_submit_self': can_submit_self,
        'can_submit_review': can_submit_review,
        'can_publish': can_publish,
        'can_acknowledge': can_acknowledge,
        'can_manage_workflow': can_manage_workflow,
        'can_override_content': False,
        'editable_assignment_ids': editable_assignment_ids,
        'current_assignment': current_assignment,
        'allowed_actions': allowed_actions,
    }


def filter_appraisals_for_actor(
    queryset: QuerySet[AppraisalRecord],
    actor: EmployeeProfile,
    scope: str | None = None,
) -> QuerySet[AppraisalRecord]:
    queryset = queryset.filter(org=actor.org).distinct()
    official_review_filter = Q(
        reviewer_assignments__reviewer=actor,
        reviewer_assignments__reviewer_role__in=OFFICIAL_REVIEWER_ROLES,
    )
    own_filter = Q(employee=actor)

    normalized_scope = (scope or '').strip().lower()

    if normalized_scope == 'mine':
        return queryset.filter(own_filter)

    if normalized_scope == 'manager':
        return queryset.filter(official_review_filter)

    if normalized_scope == 'hr':
        if actor.role == EmployeeProfile.Role.ADMIN:
            return queryset
        return queryset.none()

    if actor.role == EmployeeProfile.Role.ADMIN:
        return queryset

    if actor.role == EmployeeProfile.Role.MANAGER:
        return queryset.filter(own_filter | official_review_filter)

    return queryset.filter(own_filter)
