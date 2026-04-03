"""
Thread-local storage for tenant context.

This module provides request-scoped organization ID storage using
threading.local() to ensure isolation between concurrent requests.
"""
import threading
from typing import Optional
from uuid import UUID


class TenantContext:
    """Thread-local storage for tenant context."""
    _storage = threading.local()

    @classmethod
    def set_org_id(cls, org_id: UUID) -> None:
        cls._storage.org_id = org_id

    @classmethod
    def get_org_id(cls) -> Optional[UUID]:
        return getattr(cls._storage, 'org_id', None)

    @classmethod
    def clear(cls) -> None:
        cls._storage.org_id = None


def get_current_org_id() -> Optional[UUID]:
    """Get the current organization ID from thread-local storage."""
    return TenantContext.get_org_id()


def set_current_org_id(org_id: UUID) -> None:
    """Set the current organization ID in thread-local storage."""
    TenantContext.set_org_id(org_id)


def clear_tenant_context() -> None:
    """Clear the tenant context."""
    TenantContext.clear()
