from django.utils import timezone

from .models import ExceptionFlag
from audit.services import log_action


def create_exception(org, employee, manager, code, severity, entity_type, entity_id, note=None):
    """
    Create an exception flag.

    Args:
        org: Org instance
        employee: EmployeeProfile instance
        manager: EmployeeProfile instance (optional)
        code: Exception code (string)
        severity: One of 'LOW', 'MEDIUM', 'HIGH'
        entity_type: One of the EntityType choices
        entity_id: UUID of the related entity
        note: Optional note

    Returns:
        ExceptionFlag instance
    """
    flag = ExceptionFlag.objects.create(
        org=org,
        employee=employee,
        manager=manager or employee.manager,
        code=code,
        severity=severity,
        entity_type=entity_type,
        entity_id=entity_id,
        note=note,
        status=ExceptionFlag.Status.OPEN
    )

    # Create audit log
    log_action(
        org=org,
        actor=employee,
        action='create_exception',
        entity_type='ExceptionFlag',
        entity_id=flag.id,
        after={
            'code': code,
            'severity': severity,
            'entity_type': entity_type
        }
    )

    return flag


def list_manager_exceptions(manager, status=None):
    """
    List exceptions for a manager's direct reports.

    Args:
        manager: EmployeeProfile instance
        status: Optional status filter ('OPEN', 'RESOLVED')

    Returns:
        QuerySet of ExceptionFlag
    """
    from core.models import EmployeeProfile

    # Get direct reports
    direct_reports = EmployeeProfile.objects.filter(org=manager.org, manager=manager)

    queryset = ExceptionFlag.objects.filter(
        org=manager.org,
        employee__in=direct_reports
    )

    if status:
        queryset = queryset.filter(status=status)

    return queryset.select_related('employee', 'employee__user')


def resolve_exception(flag, resolver, note=None):
    """
    Resolve an exception flag.

    Args:
        flag: ExceptionFlag instance
        resolver: EmployeeProfile instance (resolver)
        note: Optional note to append

    Returns:
        Updated ExceptionFlag instance
    """
    flag.status = ExceptionFlag.Status.RESOLVED
    flag.resolved_by = resolver
    flag.resolved_at = timezone.now()

    if note:
        if flag.note:
            flag.note = f"{flag.note}\n\nResolution: {note}"
        else:
            flag.note = note

    flag.save()

    # Create audit log
    log_action(
        org=flag.org,
        actor=resolver,
        action='EXCEPTION_RESOLVED',
        entity_type='ExceptionFlag',
        entity_id=flag.id,
        after={
            'status': flag.status,
            'note': flag.note
        }
    )

    return flag


def get_stale_exceptions(days_threshold=30):
    """
    Get all open exceptions older than the threshold.
    Returns queryset of ExceptionFlag.
    """
    threshold_date = timezone.now() - timezone.timedelta(days=days_threshold)
    return ExceptionFlag.objects.filter(
        status=ExceptionFlag.Status.OPEN,
        created_at__lt=threshold_date
    ).select_related('employee', 'employee__user', 'org', 'manager')


def get_exception_summary(org=None):
    """
    Get summary statistics of exceptions.
    If org is provided, filters to that org.
    """
    qs = ExceptionFlag.objects.all()
    if org:
        qs = qs.filter(org=org)

    return {
        'total': qs.count(),
        'open': qs.filter(status=ExceptionFlag.Status.OPEN).count(),
        'resolved': qs.filter(status=ExceptionFlag.Status.RESOLVED).count(),
        'high_severity_open': qs.filter(
            status=ExceptionFlag.Status.OPEN,
            severity=ExceptionFlag.Severity.HIGH
        ).count(),
        'stale_30': get_stale_exceptions(30).count(),
        'stale_60': get_stale_exceptions(60).count(),
    }


def auto_close_stale_exceptions(days_threshold=30, reason='Auto-closed after exceeding age threshold'):
    """
    Auto-close all stale exceptions older than threshold.
    Returns count of closed exceptions.
    """
    from django.db import transaction

    stale = list(get_stale_exceptions(days_threshold))
    count = 0

    with transaction.atomic():
        for exc in stale:
            age = exc.age_days()
            note = f'{reason} (Auto-closed after {age} days)'
            resolve_exception(exc, None, note)
            count += 1

    return count


def escalate_high_severity_exceptions(org=None):
    """
    Get all high severity open exceptions for escalation review.
    """
    qs = ExceptionFlag.objects.filter(
        status=ExceptionFlag.Status.OPEN,
        severity=ExceptionFlag.Severity.HIGH
    ).select_related('employee', 'employee__user', 'org', 'manager')

    if org:
        qs = qs.filter(org=org)

    return qs
