from .models import AuditLog


def log_action(org, actor, action, entity_type, entity_id, before=None, after=None):
    """
    Create an audit log entry.

    Args:
        org: Org instance
        actor: EmployeeProfile instance (optional, for system actions)
        action: Action description (string)
        entity_type: Type of entity (string)
        entity_id: UUID of the entity
        before: Optional dict of before state
        after: Optional dict of after state

    Returns:
        AuditLog instance
    """
    log = AuditLog.objects.create(
        org=org,
        actor=actor,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        before=before,
        after=after
    )

    return log
