"""
Middleware for automatic tenant context management.

This middleware extracts the organization ID from the authenticated user's
employee profile and stores it in thread-local storage for use by TenantManager.

IMPORTANT: Must be placed AFTER AuthenticationMiddleware in MIDDLEWARE list.
"""
import logging
import os
import warnings
from threading import local
from uuid import UUID

from django.conf import settings
from django.core.exceptions import PermissionDenied
from django.http import HttpRequest, HttpResponse
from django.utils.deprecation import MiddlewareMixin

from .context import clear_tenant_context, set_current_org_id
from .permissions import get_request_employee


logger = logging.getLogger(__name__)


class RLSError(Exception):
    """Base class for RLS-related errors."""
    pass


class RLSSetError(RLSError):
    """Raised when setting PostgreSQL session variable fails."""
    pass


def env_bool(name, default=False):
    """Read a boolean environment variable."""
    value = os.environ.get(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


# Fail-secure mode: deny requests if RLS cannot be established
# Set RLS_FAIL_SECURE=False to allow fallback to app-level filtering (NOT recommended)
RLS_FAIL_SECURE = env_bool("RLS_FAIL_SECURE", True)


TENANT_SKIP_PATHS = getattr(settings, 'TENANT_SKIP_PATHS', [
    '/admin/',
    '/api/schema/',
    '/api/docs/',
])


class TenantMiddleware(MiddlewareMixin):
    """
    Stores current organization ID in thread-local storage and PostgreSQL session.

    SECURITY MODEL:
    1. Clears previous context (prevents request-to-request leakage)
    2. Skips tenant resolution for configured paths
    3. For authenticated users:
       - Extracts org_id from EmployeeProfile
       - Sets thread-local context
       - Sets PostgreSQL session variable
       - FAILS SECURE if RLS cannot be set (403 Forbidden) when RLS_FAIL_SECURE=True

    On response: Clears both context and session variable
    """

    _thread_local = local()

    def process_request(self, request: HttpRequest) -> None:
        """Process incoming request to set tenant context."""
        clear_tenant_context()

        if self._should_skip_tenant_resolution(request):
            return

        if not request.user or not request.user.is_authenticated:
            return

        employee = get_request_employee(request)
        org_id = employee.org_id if employee and employee.org_id else None
        if org_id:
            set_current_org_id(org_id)

            # Attempt to set PostgreSQL session variable
            try:
                self._set_pg_org_id(org_id)
                logger.debug("RLS set for user %s, org %s", request.user.email, org_id)
            except RLSSetError as e:
                logger.error(
                    "Failed to set RLS for user %s, org %s: %s",
                    request.user.email, org_id, e
                )

                # Fail-secure: deny the request rather than risk data leakage
                if RLS_FAIL_SECURE and not request.user.is_superuser:
                    raise PermissionDenied(
                        "Unable to establish secure tenant context. "
                        "Please contact support if this persists."
                    )
                else:
                    # Superusers or fail-open mode: continue with app-level filtering
                    warnings.warn(f"RLS not enforced for {request.user.email}")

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
        Set PostgreSQL session variable for RLS.

        Raises:
            RLSSetError: If the session variable cannot be set.

        SECURITY: This method MUST successfully set the session variable
        for authenticated non-superuser requests, or raise RLSSetError.
        """
        from django.db import connection

        if connection.vendor != 'postgresql':
            # SQLite doesn't support custom session variables (expected in dev)
            return

        try:
            if not connection.is_usable():
                connection.connect()

            with connection.cursor() as cursor:
                cursor.execute('SET "request.org_id" = %s;', [str(org_id)])

                # Verify the value was actually set
                cursor.execute('SELECT current_setting(\'request.org_id\', true);')
                result = cursor.fetchone()
                if not result or result[0] != str(org_id):
                    raise RLSSetError(
                        f"Verification failed: expected {org_id}, got {result[0] if result else 'NULL'}"
                    )

        except RLSSetError:
            raise
        except Exception as e:
            raise RLSSetError(f"Database error: {e}")

    def _clear_pg_org_id(self) -> None:
        """Clear PostgreSQL session variable. Errors are logged but don't fail requests."""
        from django.db import connection

        if connection.vendor != 'postgresql':
            return

        try:
            if connection.is_usable():
                with connection.cursor() as cursor:
                    cursor.execute('SET "request.org_id" = %s;', [''])
        except Exception as e:
            logger.warning("Failed to clear RLS session variable: %s", e)
