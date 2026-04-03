"""Workflow service for appraisal state transitions."""

from audit.services import log_action


class InvalidTransitionError(ValueError):
    """Raised when an invalid state transition is attempted."""
    pass


class PermissionDeniedError(ValueError):
    """Raised when actor lacks permission for an action."""
    pass


class AppraisalWorkflow:
    """Centralized state transitions for appraisals."""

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
    def can_transition(cls, from_status, to_status):
        """Check if a transition is valid."""
        return to_status in cls.TRANSITIONS.get(from_status, [])

    @classmethod
    def _can_actor_act(cls, actor, appraisal, action):
        """Check if actor has permission to perform action on appraisal."""
        from performance.models import AppraisalReviewerAssignment

        # Assigned reviewers can act
        if AppraisalReviewerAssignment.objects.filter(
            appraisal=appraisal,
            reviewer=actor,
            status__in=['PENDING', 'IN_PROGRESS']
        ).exists():
            return True

        # Admins can do anything
        if hasattr(actor, 'role') and actor.role == 'ADMIN':
            return True

        # Managers can act on direct reports
        if action in ['view', 'submit_primary_review']:
            if hasattr(appraisal.employee, 'manager') and appraisal.employee.manager == actor:
                return True

        return False

    @classmethod
    def transition(cls, appraisal, to_status, actor, comment=None):
        """Execute a state transition with validation and audit."""
        from performance.models import AppraisalRecord

        from_status = appraisal.status

        # 1. Validate transition
        if not cls.can_transition(from_status, to_status):
            raise InvalidTransitionError(
                f"Cannot transition from {from_status} to {to_status}"
            )

        # 2. Validate actor permission
        if not cls._can_actor_act(actor, appraisal, 'transition'):
            raise PermissionDeniedError(
                f"{actor} does not have permission to transition this appraisal"
            )

        # 3. Validate org ownership
        if hasattr(appraisal, 'org') and hasattr(actor, 'org'):
            if appraisal.org != actor.org:
                raise PermissionDeniedError("Org mismatch")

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
