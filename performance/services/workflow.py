"""Workflow service for appraisal state transitions."""

from django.db import transaction
from typing import Optional

from audit.services import log_action
from core.models import EmployeeProfile


class InvalidTransitionError(ValueError):
    """Raised when an invalid state transition is attempted."""

    pass


class PermissionDeniedError(ValueError):
    """Raised when actor lacks permission for an action."""

    pass


class AppraisalWorkflow:
    """Centralized state transitions for appraisals."""

    # Use model's Status choices for consistency
    TRANSITIONS = {
        'NOT_ASSIGNED': ['ASSIGNED', 'LOCKED'],
        'ASSIGNED': ['SELF_REVIEW', 'UNDER_REVIEW', 'LOCKED'],
        'SELF_REVIEW': ['UNDER_REVIEW', 'LOCKED'],
        'UNDER_REVIEW': ['UNDER_REVIEW', 'READY', 'LOCKED'],
        'READY': ['PENDING_SIGNOFF', 'LOCKED'],
        'PENDING_SIGNOFF': ['PUBLISHED', 'UNDER_REVIEW', 'LOCKED'],
        'PUBLISHED': ['ACKNOWLEDGED'],
        'ACKNOWLEDGED': [],
        'LOCKED': ['ASSIGNED'],
    }

    @classmethod
    def can_transition(cls, from_status: str, to_status: str) -> bool:
        """Check if a transition is valid.

        Args:
            from_status: Current status of the appraisal
            to_status: Target status to transition to

        Returns:
            True if the transition is valid, False otherwise
        """
        return to_status in cls.TRANSITIONS.get(from_status, [])

    @classmethod
    def _can_actor_act(cls, actor: EmployeeProfile, appraisal, action: str) -> bool:
        """Check if actor has permission to perform action on appraisal.

        Args:
            actor: EmployeeProfile performing the action
            appraisal: AppraisalRecord being acted upon
            action: Type of action being performed

        Returns:
            True if actor has permission, False otherwise
        """
        from performance.models import AppraisalReviewerAssignment

        # Assigned reviewers can act
        if AppraisalReviewerAssignment.objects.filter(
            appraisal=appraisal, reviewer=actor, status__in=['PENDING', 'IN_PROGRESS']
        ).exists():
            return True

        # Admins can do anything
        if actor.role == 'ADMIN':
            return True

        # Managers can act on direct reports
        if action in ['view', 'submit_primary_review']:
            if appraisal.employee.manager == actor:
                return True

        return False

    @classmethod
    @transaction.atomic
    def transition(
        cls, appraisal, to_status: str, actor: EmployeeProfile, comment: Optional[str] = None
    ):
        """Execute a state transition with validation and audit.

        Uses select_for_update() to prevent race conditions during
        concurrent transition attempts on the same appraisal.

        Args:
            appraisal: AppraisalRecord instance to transition
            to_status: Target status for the transition
            actor: EmployeeProfile performing the transition
            comment: Optional comment for audit trail

        Returns:
            The updated appraisal instance

        Raises:
            InvalidTransitionError: If the transition is not allowed
            PermissionDeniedError: If actor lacks permission
        """
        from performance.models import AppraisalRecord

        # Re-fetch with row-level lock to prevent race conditions
        appraisal = AppraisalRecord.objects.select_for_update().get(id=appraisal.id)

        from_status = appraisal.status

        # 1. Validate transition
        if not cls.can_transition(from_status, to_status):
            raise InvalidTransitionError(f'Cannot transition from {from_status} to {to_status}')

        # 2. Validate actor permission
        if not cls._can_actor_act(actor, appraisal, 'transition'):
            raise PermissionDeniedError(
                f'{actor.user.email} does not have permission to transition this appraisal'
            )

        # 3. Validate org ownership
        if appraisal.org != actor.org:
            raise PermissionDeniedError('Org mismatch')

        # 4. Execute transition
        appraisal.status = to_status
        appraisal.save(update_fields=['status'])

        # 5. Log audit
        log_action(
            org=appraisal.org,
            actor=actor,
            action=f'appraisal_transition_{to_status}',
            entity_type='AppraisalRecord',
            entity_id=str(appraisal.id),
            before={'status': from_status},
            after={'status': to_status, 'comment': comment},
        )

        return appraisal
