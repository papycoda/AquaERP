"""Common utility functions for AquaERP backend."""

from datetime import date, datetime
from typing import Any


def parse_date_param(date_str: str) -> date | None:
    """Parse YYYY-MM-DD date string or return None.

    Args:
        date_str: Date string in YYYY-MM-DD format

    Returns:
        Parsed date object or None if invalid

    Example:
        >>> parse_date_param("2024-01-15")
        datetime.date(2024, 1, 15)
        >>> parse_date_param("invalid")
        None
    """
    try:
        return datetime.strptime(date_str, '%Y-%m-%d').date()
    except (ValueError, TypeError, AttributeError):
        return None


def get_org_from_request(request) -> Any:
    """Get organization from authenticated request.

    Args:
        request: Django REST framework request

    Returns:
        Organization object or None
    """
    employee = getattr(request.user, 'employee_profile', None)
    return getattr(employee, 'org', None) if employee else None
