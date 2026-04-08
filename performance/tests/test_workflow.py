"""Tests for AppraisalWorkflow service."""
from django.test import TestCase

from performance.services.workflow import AppraisalWorkflow, InvalidTransitionError, PermissionDeniedError


class AppraisalWorkflowUnitTests(TestCase):
    """Unit tests for AppraisalWorkflow that don't require database."""

    def test_can_transition_check(self):
        """Test the can_transition helper method."""
        # Valid transition
        self.assertTrue(
            AppraisalWorkflow.can_transition("ASSIGNED", "SELF_REVIEW"),
            "ASSIGNED to SELF_REVIEW should be valid",
        )
        self.assertTrue(
            AppraisalWorkflow.can_transition("ASSIGNED", "UNDER_REVIEW"),
            "ASSIGNED to UNDER_REVIEW should be valid",
        )
        self.assertTrue(
            AppraisalWorkflow.can_transition("READY", "PENDING_SIGNOFF"),
            "READY to PENDING_SIGNOFF should be valid",
        )
        self.assertTrue(
            AppraisalWorkflow.can_transition("READY", "PUBLISHED"),
            "READY to PUBLISHED should be valid",
        )
        self.assertTrue(
            AppraisalWorkflow.can_transition("PENDING_SIGNOFF", "PUBLISHED"),
            "PENDING_SIGNOFF to PUBLISHED should be valid",
        )
        self.assertTrue(
            AppraisalWorkflow.can_transition("PUBLISHED", "ACKNOWLEDGED"),
            "PUBLISHED to ACKNOWLEDGED should be valid",
        )
        self.assertTrue(
            AppraisalWorkflow.can_transition("LOCKED", "ASSIGNED"),
            "LOCKED to ASSIGNED should be valid",
        )

    def test_invalid_transitions(self):
        """Test that invalid transitions return False."""
        self.assertFalse(
            AppraisalWorkflow.can_transition("READY", "SELF_REVIEW"),
            "READY to SELF_REVIEW should be invalid",
        )
        self.assertFalse(
            AppraisalWorkflow.can_transition("PUBLISHED", "READY"),
            "PUBLISHED to READY should be invalid",
        )
        self.assertFalse(
            AppraisalWorkflow.can_transition("ACKNOWLEDGED", "SELF_REVIEW"),
            "ACKNOWLEDGED to SELF_REVIEW should be invalid",
        )
        self.assertFalse(
            AppraisalWorkflow.can_transition("ACKNOWLEDGED", "PUBLISHED"),
            "ACKNOWLEDGED to PUBLISHED should be invalid",
        )

    def test_unknown_status_returns_false(self):
        """Test that unknown status has no valid transitions."""
        self.assertFalse(
            AppraisalWorkflow.can_transition("UNKNOWN", "ASSIGNED"),
            "UNKNOWN status should have no valid transitions",
        )
        self.assertFalse(
            AppraisalWorkflow.can_transition("NOT_ASSIGNED", "PUBLISHED"),
            "NOT_ASSIGNED to PUBLISHED should be invalid",
        )

    def test_all_states_have_locked_transition(self):
        """Test that LOCKED can be reached from most states."""
        for from_state in ['NOT_ASSIGNED', 'ASSIGNED', 'SELF_REVIEW', 'UNDER_REVIEW', 'READY', 'PENDING_SIGNOFF']:
            with self.subTest(from_state=from_state):
                self.assertTrue(
                    AppraisalWorkflow.can_transition(from_state, 'LOCKED'),
                    f"{from_state} to LOCKED should be valid"
                )

    def test_published_cannot_go_to_locked(self):
        """Test that PUBLISHED cannot transition to LOCKED (must go to ACKNOWLEDGED)."""
        self.assertFalse(
            AppraisalWorkflow.can_transition('PUBLISHED', 'LOCKED'),
            "PUBLISHED to LOCKED should be invalid"
        )
        self.assertTrue(
            AppraisalWorkflow.can_transition('PUBLISHED', 'ACKNOWLEDGED'),
            "PUBLISHED to ACKNOWLEDGED should be valid"
        )

    def test_locked_can_only_go_to_assigned(self):
        """Test that LOCKED can only transition to ASSIGNED."""
        self.assertTrue(
            AppraisalWorkflow.can_transition('LOCKED', 'ASSIGNED'),
            "LOCKED to ASSIGNED should be valid"
        )
        self.assertFalse(
            AppraisalWorkflow.can_transition('LOCKED', 'SELF_REVIEW'),
            "LOCKED to SELF_REVIEW should be invalid"
        )
        self.assertFalse(
            AppraisalWorkflow.can_transition('LOCKED', 'UNDER_REVIEW'),
            "LOCKED to UNDER_REVIEW should be invalid"
        )

    def test_acknowledged_is_terminal(self):
        """Test that ACKNOWLEDGED has no outgoing transitions."""
        self.assertEqual(
            AppraisalWorkflow.TRANSITIONS['ACKNOWLEDGED'],
            [],
            "ACKNOWLEDGED should have no outgoing transitions"
        )

    def test_transition_to_self_allowed_for_under_review(self):
        """Test that UNDER_REVIEW can transition to itself (for reassignment)."""
        self.assertTrue(
            AppraisalWorkflow.can_transition('UNDER_REVIEW', 'UNDER_REVIEW'),
            "UNDER_REVIEW to UNDER_REVIEW should be valid for reassignment"
        )

    def test_error_classes_exist(self):
        """Test that custom error classes are properly defined."""
        self.assertTrue(issubclass(InvalidTransitionError, ValueError))
        self.assertTrue(issubclass(PermissionDeniedError, ValueError))
