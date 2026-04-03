"""
Middleware for automatic tenant context management.

This middleware extracts the organization ID from the authenticated user's
employee profile and stores it in thread-local storage for use by TenantManager.

IMPORTANT: Must be placed AFTER AuthenticationMiddleware in MIDDLEWARE list.
"""
from threading import local
from typing import Callable
from uuid import UUID

from django.conf import settings
from django.http import HttpRequest, HttpResponse
from django.utils.deprecation import MiddlewareMixin

from .context import clear_tenant_context, set_current_org_id


TENANT_SKIP_PATHS = getattr(settings, 'TENANT_SKIP_PATHS', [
    '/admin/',
    '/api/schema/',
    '/api/docs/',
])


class TenantMiddleware(MiddlewareMixin):
    """
    Stores current organization ID in thread-local storage.

    For each authenticated request:
    1. Clears any existing tenant context (prevents leakage)
    2. Skips tenant resolution for configured paths (admin, schema, etc.)
    3. Extracts org_id from user's EmployeeProfile
    4. Sets org_id in thread-local storage and PostgreSQL session variable

    On response:
    1. Clears tenant context and PostgreSQL session variable
    """

    _thread_local = local()

    def process_request(self, request: HttpRequest) -> None:
        """Process incoming request to set tenant context."""
        clear_tenant_context()

        if self._should_skip_tenant_resolution(request):
            return

        if not request.user or not request.user.is_authenticated:
            return

        org_id = self._get_org_id_from_user(request.user)
        if org_id:
            set_current_org_id(org_id)
            self._set_pg_org_id(org_id)

    def process_response(self, request: HttpRequest, response: HttpResponse) -> HttpResponse:
        """Process outgoing response to clear tenant context."""
        clear_tenant_context()
        self._clear_pg_org_id()
        return response

    def _should_skip_tenant_resolution(self, request: HttpRequest) -> bool:
        """Check if the request path should skip tenant resolution."""
        path = request.path
        return any(path.startswith(skip_path) for skip_path in TENANT_SKIP_PATHS)

    def _get_org_id_from_user(self, user) -> UUID | None:
        """Extract org_id from the user's EmployeeProfile."""
        from .models import EmployeeProfile
        try:
            employee = EmployeeProfile.objects.select_related('org').get(user_id=user.id)
            return employee.org_id if employee.org else None
        except EmployeeProfile.DoesNotExist:
            return None

    def _set_pg_org_id(self, org_id: UUID) -> None:
        """
        Set PostgreSQL session variable for RLS (Phase 2).

        Uses SET (not SET LOCAL) because:
        - SET LOCAL is transaction-scoped and resets after each transaction
        - Django uses separate transactions for queries, so SET LOCAL wouldn't persist
        - SET is session-scoped and persists for the database connection lifetime
        - Connection pooling handles cleanup between requests
        """
        from django.db import connection
        if connection.vendor == 'postgresql':
            try:
                with connection.cursor() as cursor:
                    # Quote the identifier because it contains a dot
                    # Use SET (not SET LOCAL) for session-scoped variable
                    cursor.execute('SET "request.org_id" = %s;', [str(org_id)])
            except Exception:
                # Connection might not support custom variables
                # This is fine - the app-level TenantManager filtering still works
                pass

    def _clear_pg_org_id(self) -> None:
        """
        Clear PostgreSQL session variable.

        Note: In production with connection pooling, connections are reset between requests.
        In tests, the database is rolled back. We still clear the variable explicitly
        to be safe for any long-lived connections.
        """
        from django.db import connection
        if connection.vendor == 'postgresql':
            try:
                with connection.cursor() as cursor:
                    # Clear the custom variable to an empty string so the RLS
                    # policy's NULLIF(...) check treats it as unset/NULL.
                    cursor.execute('SET "request.org_id" = %s;', [''])
            except Exception:
                # Clearing might fail if connection is closed or doesn't support custom vars
                pass
