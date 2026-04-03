"""
Managers for automatic tenant-scoped queries.

The TenantManager automatically filters querysets by the current
organization ID from thread-local storage, providing defense-in-depth
against cross-tenant data leakage.
"""
from django.db import models

from .context import get_current_org_id


class TenantManager(models.Manager):
    """
    Custom manager that automatically filters by organization.

    Models using this manager MUST have an 'org' field.
    When get_current_org_id() returns an org_id, all queries are
    automatically scoped to that organization.

    When no org_id is set (e.g., in management commands, migrations,
    or the admin interface), all records are returned.
    """

    def get_queryset(self):
        queryset = super().get_queryset()
        org_id = get_current_org_id()

        if org_id is not None and self._has_org_field():
            queryset = queryset.filter(org_id=org_id)

        return queryset

    def _has_org_field(self) -> bool:
        """Check if the model has an 'org' field."""
        try:
            self.model._meta.get_field('org')
            return True
        except models.FieldDoesNotExist:
            return False
