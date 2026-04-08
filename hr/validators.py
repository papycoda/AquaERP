"""Validation functions for HR module."""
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
