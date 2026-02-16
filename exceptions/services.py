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
