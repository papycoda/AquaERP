# PostgreSQL RLS Session Variable Leakage - Security Fix

## Context

**Problem Identified:** Critical security vulnerability in `core/middleware.py` where silent exception handling in `_set_pg_org_id()` and `_clear_pg_org_id()` allows PostgreSQL Row-Level Security (RLS) session variables to fail silently. When this fails with connection pooling, stale session variables can leak between requests, enabling cross-tenant data access.

**Security Impact:** HIGH - Confident score 0.85
- Attackers can access data from other organizations if database connections are reused
- RLS policy allows NULL values (for superusers), increasing attack surface
- No logging means failures go undetected

**Root Cause:**
```python
def _set_pg_org_id(self, org_id: UUID) -> None:
    ...
    except Exception:
        # Connection might not support custom variables
        # This is fine - the app-level TenantManager filtering still works
        pass  # <-- VULNERABLE: Silent failure, no cleanup/abort
```

---

## Security-First Design Decision

**Fail-SECURE for authenticated requests:** When RLS cannot be established for authenticated non-superuser users, deny the request with 403 Forbidden rather than allow potential data leakage.

| Scenario | Decision | Rationale |
|----------|----------|-----------|
| Authenticated user requests | **FAIL-SECURE** | Security > availability for tenant isolation |
| Admin/skip paths | **FAIL-OPEN** | App-level filtering (TenantManager) sufficient |
| Superuser requests | **FAIL-OPEN** | Superusers bypass RLS by design |

**Environment variable override:** `RLS_FAIL_SECURE=False` allows emergency fail-open mode if needed.

---

## Implementation Plan

### Phase 1: Logging Infrastructure

**File:** `workops/settings.py`

Add after line 231 (after `INVITE_TOKEN_EXPIRY_HOURS`):

```python
# Logging configuration for security event tracking
LOG_LEVEL = os.environ.get('LOG_LEVEL', 'INFO' if not DEBUG else 'DEBUG')

LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {
        'verbose': {
            'format': '{levelname} {asctime} {module} {process:d} {thread:d} {message}',
            'style': '{',
        },
        'simple': {
            'format': '{levelname} {message}',
            'style': '{',
        },
        'security': {
            'format': '{levelname} {asctime} [SECURITY] {name} {message}',
            'style': '{',
        },
    },
    'handlers': {
        'console': {
            'level': 'DEBUG',
            'class': 'logging.StreamHandler',
            'formatter': 'verbose',
        },
    },
    'loggers': {
        'django': {
            'handlers': ['console'],
            'level': LOG_LEVEL,
            'propagate': False,
        },
        'django.security': {
            'handlers': ['console'],
            'level': 'WARNING',
            'propagate': False,
        },
        'core.rls': {
            'handlers': ['console'],
            'level': 'DEBUG' if DEBUG else 'WARNING',
            'propagate': False,
        },
    },
    'root': {
        'handlers': ['console'],
        'level': 'INFO',
    },
}
```

**Environment variables:**
- `LOG_LEVEL`: Override default log level (DEBUG, INFO, WARNING, ERROR, CRITICAL)

---

### Phase 2: Fix Core Middleware

**File:** `core/middleware.py`

**Key changes:**
1. Add logging infrastructure imports
2. Create `RLSError` and `RLSSetError` exception classes
3. Replace bare `except Exception: pass` with specific error handling
4. Add connection validation and session variable verification
5. Implement fail-secure logic with configurable override

**New implementation:**

```python
import logging
import warnings
from threading import local
from typing import Callable
from uuid import UUID
from django.conf import settings
from django.core.exceptions import PermissionDenied
from django.http import HttpRequest, HttpResponse
from django.utils.deprecation import MiddlewareMixin

from .context import clear_tenant_context, set_current_org_id


logger = logging.getLogger('core.rls')


class RLSError(Exception):
    """Base class for RLS-related errors."""
    pass


class RLSSetError(RLSError):
    """Raised when setting PostgreSQL session variable fails."""
    pass


TENANT_SKIP_PATHS = getattr(settings, 'TENANT_SKIP_PATHS', [
    '/admin/',
    '/api/schema/',
    '/api/docs/',
])


def env_bool(name, default=False):
    """Read a boolean environment variable."""
    value = os.environ.get(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


# Environment variable to control fail-secure behavior
# Set RLS_FAIL_SECURE=False to allow requests even if RLS fails (NOT recommended)
RLS_FAIL_SECURE = env_bool("RLS_FAIL_SECURE", True)


class TenantMiddleware(MiddlewareMixin):
    """
    Stores current organization ID in thread-local storage and PostgreSQL session.

    SECURITY MODEL:
    1. Clear previous context (prevents request-to-request leakage)
    2. Skip tenant resolution for configured paths
    3. For authenticated users:
       - Extract org_id from EmployeeProfile
       - Set thread-local context
       - Set PostgreSQL session variable
       - FAIL SECURE if RLS cannot be set (403 Forbidden)

    On response: Clear both context and session variable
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

            # Attempt to set PostgreSQL session variable with security hardening
            try:
                self._set_pg_org_id(org_id)
                logger.debug(
                    "RLS session variable set for user %s, org %s",
                    request.user.email, org_id
                )
            except RLSSetError as e:
                # Log the security-relevant failure
                logger.error(
                    "CRITICAL: Failed to set RLS session variable for user %s, org %s: %s",
                    request.user.email, org_id, e
                )

                # Fail-secure: Deny the request rather than allow potential data leakage
                if RLS_FAIL_SECURE and not self._is_superuser(request.user):
                    raise PermissionDenied(
                        "Security: Unable to establish secure tenant context. "
                        "Please contact support if this persists."
                    )
                else:
                    # Superusers or fail-open mode: continue with app-level filtering only
                    warnings.warn(
                        f"RLS not enforced for {request.user.email} - "
                        f"only application-level filtering active"
                    )

    def process_response(self, request: HttpRequest, response: HttpResponse) -> HttpResponse:
        """Process outgoing response to clear tenant context."""
        clear_tenant_context()
        self._clear_pg_org_id()
        return response

    def _should_skip_tenant_resolution(self, request: HttpRequest) -> bool:
        """Check if the request path should skip tenant resolution."""
        path = request.path
        return any(path.startswith(skip_path) for skip_path in TENANT_SKIP_PATHS)

    def _is_superuser(self, user) -> bool:
        """Check if user is a superuser."""
        return getattr(user, 'is_superuser', False)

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
            # SQLite doesn't support custom session variables
            # This is expected in development
            return

        try:
            # Validate connection is usable
            if not connection.is_usable():
                connection.connect()

            with connection.cursor() as cursor:
                # Use SET (not SET LOCAL) for session-scoped variable
                cursor.execute('SET "request.org_id" = %s;', [str(org_id)])

                # Verify the value was actually set
                cursor.execute('SELECT current_setting(\'request.org_id\', true);')
                result = cursor.fetchone()
                if not result or result[0] != str(org_id):
                    raise RLSSetError(
                        f"Session variable verification failed. "
                        f"Expected {org_id}, got {result[0] if result else 'NULL'}"
                    )

        except RLSSetError:
            # Re-raise our custom exceptions
            raise
        except Exception as e:
            # Wrap all other exceptions
            raise RLSSetError(f"Database error setting session variable: {e}")

    def _clear_pg_org_id(self) -> None:
        """
        Clear PostgreSQL session variable.

        Note: Errors during clear are logged but don't fail the request.
        The next request's set operation will overwrite any stale value,
        and connection pooling (when configured) should handle cleanup.
        """
        from django.db import connection

        if connection.vendor != 'postgresql':
            return

        try:
            if connection.is_usable():
                with connection.cursor() as cursor:
                    cursor.execute('SET "request.org_id" = %s;', [''])
                    logger.debug("RLS session variable cleared")
        except Exception as e:
            # Don't fail the request if clear fails
            # Log warning for operational monitoring
            logger.warning("Failed to clear RLS session variable: %s", e)
```

---

### Phase 3: Add Health Check Endpoint

**New file:** `core/health.py`

```python
"""
Health check endpoints for monitoring system status.
"""
from uuid import uuid4

from django.db import connection
from django.http import JsonResponse


def rls_health_check(request):
    """
    Check if Row-Level Security is properly configured.

    Returns:
        JsonResponse with RLS status information.

    This endpoint is useful for:
    - Startup probes (verify RLS is working before serving traffic)
    - Liveness probes (detect RLS degradation)
    - Manual verification (ops team can check RLS status)
    """
    status = {
        'rls_enabled': False,
        'session_variable_supported': False,
        'vendor': connection.vendor,
    }

    if connection.vendor == 'postgresql':
        try:
            with connection.cursor() as cursor:
                # Check if RLS is enabled on a tenant table
                cursor.execute("""
                    SELECT relrowsecurity
                    FROM pg_class
                    WHERE relname = 'departments';
                """)
                result = cursor.fetchone()
                status['rls_enabled'] = bool(result and result[0])

                # Test if we can set the session variable
                test_value = str(uuid4())
                cursor.execute('SET "request.org_id" = %s;', [test_value])
                cursor.execute('SELECT current_setting(\'request.org_id\', true);')
                result = cursor.fetchone()

                if result and result[0] == test_value:
                    status['session_variable_supported'] = True

                # Clean up
                cursor.execute('SET "request.org_id" = %s;', [''])

        except Exception as e:
            status['error'] = str(e)

    # Return 200 if RLS is fully operational, 503 otherwise
    http_status = 200 if status.get('rls_enabled') and status.get('session_variable_supported') else 503

    return JsonResponse(status, status=http_status)
```

**Update:** `workops/urls.py`

Add to urlpatterns:
```python
from core.health import rls_health_check

urlpatterns = [
    # ... existing paths ...
    path('health/rls/', rls_health_check, name='rls_health_check'),
]
```

---

### Phase 4: Add Connection Pooling Settings

**File:** `workops/settings.py`

Add after DATABASES configuration (around line 127):

```python
# Connection pooling for production (PostgreSQL only)
if not env_bool("USE_SQLITE", False):
    # Keep connections alive for reuse (0 = no persistent connection)
    # In production with connection pooling, ensure connections are reset
    CONN_MAX_AGE = int(os.environ.get("CONN_MAX_AGE", "600"))

    # Options for psycopg2 connection pooling
    DATABASES['default']['OPTIONS'] = {
        # Connect timeout
        'connect_timeout': 10,
        # Statement timeout (prevent runaway queries)
        'options': '-c statement_timeout=30000',
    }

    # Note: For production with PgBouncer or similar pooler:
    # - Use transaction pooling mode
    # - Ensure DISCARD ALL is called on checkin (or similar session reset)
    # - Consider using application-level pooling (like Django's CONN_MAX_AGE)
```

---

### Phase 5: Add Environment Variable

**File:** `.env.example`

Add:
```
# Security: Fail-secure mode for RLS (default: True)
# Set to False only in emergencies to allow requests without RLS protection
RLS_FAIL_SECURE=True

# Logging level (DEBUG, INFO, WARNING, ERROR, CRITICAL)
LOG_LEVEL=INFO
```

---

### Phase 6: Add Comprehensive Tests

**File:** `core/tests/test_tenant_middleware.py`

Add new test class:

```python
class TenantMiddlewareSecurityTests(TestCase):
    """Test middleware security behavior when RLS fails."""

    def _get_response_mock(self, request):
        """Mock get_response callback for middleware."""
        from django.http import HttpResponse
        return HttpResponse('OK')

    def test_rls_set_failure_denies_authenticated_user(self):
        """
        RED: When RLS set fails, authenticated non-superuser gets 403.
        """
        from unittest.mock import patch
        from core.middleware import TenantMiddleware, RLSSetError
        from django.core.exceptions import PermissionDenied

        middleware = TenantMiddleware(self._get_response_mock)
        request = self.factory.get('/api/some-endpoint/')
        request.user = self.user_a

        # Mock _set_pg_org_id to raise an error
        with patch.object(middleware, '_set_pg_org_id', side_effect=RLSSetError("DB error")):
            with self.settings(RLS_FAIL_SECURE=True):
                with self.assertRaises(PermissionDenied) as cm:
                    middleware.process_request(request)

                self.assertIn("Security", str(cm.exception))

    def test_rls_set_failure_logged_as_error(self):
        """
        RED: RLS set failure is logged at ERROR level.
        """
        from unittest.mock import patch
        from core.middleware import TenantMiddleware, RLSSetError

        middleware = TenantMiddleware(self._get_response_mock)
        request = self.factory.get('/api/some-endpoint/')
        request.user = self.user_a

        with patch('core.middleware.logger') as mock_logger:
            with patch.object(middleware, '_set_pg_org_id', side_effect=RLSSetError("DB error")):
                with self.settings(RLS_FAIL_SECURE=True):
                    try:
                        middleware.process_request(request)
                    except Exception:
                        pass  # Expected to raise PermissionDenied

            mock_logger.error.assert_called_once()
            args, _ = mock_logger.error.call_args
            self.assertIn("CRITICAL", args[0])
            self.assertIn(self.user_a.email, args[0])

    def test_superuser_bypasses_rls_failure(self):
        """
        RED: Superuser can still access even if RLS fails.
        """
        from unittest.mock import patch
        from core.middleware import TenantMiddleware, RLSSetError

        middleware = TenantMiddleware(self._get_response_mock)
        request = self.factory.get('/api/some-endpoint/')
        request.user = self.superuser

        with patch.object(middleware, '_set_pg_org_id', side_effect=RLSSetError("DB error")):
            with self.settings(RLS_FAIL_SECURE=True):
                # Should not raise PermissionDenied for superuser
                try:
                    middleware.process_request(request)
                except Exception as e:
                    self.fail(f"Superuser request should not fail: {e}")

    def test_session_variable_verification(self):
        """
        RED: Middleware verifies session variable was actually set.
        """
        from unittest.mock import patch, MagicMock
        from core.middleware import TenantMiddleware, RLSSetError

        middleware = TenantMiddleware(self._get_response_mock)
        request = self.factory.get('/api/some-endpoint/')
        request.user = self.user_a

        with patch('core.middleware.connection') as mock_connection:
            mock_connection.vendor = 'postgresql'
            mock_connection.is_usable.return_value = True
            mock_cursor = MagicMock()

            # Simulate SET succeeding but verification returning wrong value
            mock_cursor.execute.side_effect = [
                None,  # SET succeeds
                ('wrong-value',),  # Verification returns wrong value
            ]
            mock_connection.cursor.return_value.__enter__.return_value = mock_cursor
            mock_cursor.fetchone.return_value = ('wrong-value',)

            with self.assertRaises(RLSSetError) as cm:
                middleware._set_pg_org_id(self.org_a.id)

            self.assertIn("verification failed", str(cm.exception))
```

---

## Files to Modify

| File | Change Type | Lines |
|------|-------------|-------|
| `workops/settings.py` | Add LOGGING config | After line 231 |
| `workops/settings.py` | Add CONN_MAX_AGE | After DATABASES section |
| `core/middleware.py` | Rewrite error handling | Lines 78-117 |
| `core/health.py` | New file | N/A |
| `workops/urls.py` | Add health check | Add to urlpatterns |
| `core/tests/test_tenant_middleware.py` | Add security tests | New class |
| `.env.example` | Add env vars | Add RLS_FAIL_SECURE, LOG_LEVEL |

---

## Rollout Strategy

### Stage 1: Development (Day 1)
1. Deploy all changes
2. Run full test suite
3. Manually test `/health/rls/` endpoint

### Stage 2: Staging (Day 2)
1. Deploy with `RLS_FAIL_SECURE=False` initially
2. Monitor logs for RLS failures
3. Enable `RLS_FAIL_SECURE=True` after 24 hours of stable operation

### Stage 3: Production Canary (Day 3)
1. Deploy to 10% of servers
2. Monitor for RLS errors in logs
3. Set up alerts for `core.rls` ERROR level

### Stage 4: Production Full (Day 4)
1. Enable `RLS_FAIL_SECURE=True` on all servers
2. Monitor `/health/rls/` endpoint in startup probes

---

## Monitoring & Alerts

**Log Alerts:**
- Any `core.rls` ERROR log = Page/Slack alert
- More than 10 `core.rls` WARNING logs/hour = Email alert

**Health Check:**
- Configure startup probe to poll `/health/rls/`
- Configure liveness probe to detect RLS degradation

---

## Success Criteria

- [ ] All tests pass including new security tests
- [ ] `/health/rls/` returns 200 in production
- [ ] No `core.rls` ERROR logs in 7-day monitoring period
- [ ] Load tests show <5% performance impact
- [ ] Security audit confirms RLS is properly enforced

---

## Rollback Plan

**Immediate (5 min):** Set `RLS_FAIL_SECURE=False` environment variable

**Full Rollback (30 min):** Revert `core/middleware.py` to previous version
