# Multi-Tenancy Improvements Implementation Plan

## Context

**Problems**:
1. AquaERP currently relies on manual `org` filtering in every view's `get_queryset()` method. This approach is error-prone—a single forgotten filter can cause cross-tenant data leakage.
2. The Django admin interface (`/admin/`) is accessible to any authenticated user with an EmployeeProfile, creating a security risk.

**Goals**:
1. **Admin Security**: Lock down `/admin/` to superuser access only (you, the developer)
2. **Phase 1**: Application-level automatic filtering via TenantMiddleware + TenantManager
3. **Phase 2**: Database-level Row-Level Security (RLS) for PostgreSQL

**Outcome**:
- Only you can access `/admin/` - all other users (even staff/managers) are blocked
- Developers can no longer accidentally leak data across organizations
- The database itself enforces tenant isolation as a safety net

---

## Summary of All Files to Create/Modify

### New Files (7 total)
- `core/context.py` - Thread-local tenant context storage
- `core/middleware.py` - TenantMiddleware for org_id management
- `core/managers.py` - TenantManager for auto-filtering

### Modified Files (5+ total)
- `core/admin.py` - Add SuperuserAdminSite class
- `core/models.py` - Add TenantManager to AbstractBaseModel
- `workops/settings.py` - Add middleware, TENANT_SKIP_PATHS, custom admin site
- `attendance/admin.py` - Re-register with custom admin_site
- `hr/admin.py` - Re-register with custom admin_site
- `leave/admin.py` - Re-register with custom admin_site
- `timesheets/admin.py` - Re-register with custom admin_site
- `holidays/admin.py` - Re-register with custom admin_site
- `exceptions/admin.py` - Re-register with custom admin_site
- `notifications/admin.py` - Re-register with custom admin_site
- `core/migrations/0010_add_row_level_security.py` - RLS migration

---

---

## Admin Security: Lock Down `/admin/ Endpoint

### Overview

Currently, any authenticated user with an EmployeeProfile can access `/admin/`. This section restricts Django admin access to **superusers only**—specifically you, the developer.

### Files to Modify

| File | Changes |
|------|---------|
| `core/admin.py` | Add custom AdminSite that requires superuser status |
| `workops/settings.py` | Use the custom AdminSite instead of default |

---

### Admin Security Implementation

#### Create Custom AdminSite in `core/admin.py`

```python
"""
Custom Django admin configuration that restricts access to superusers only.
"""
from django.contrib.admin import AdminSite
from django.core.exceptions import PermissionDenied


class SuperuserAdminSite(AdminSite):
    """
    Admin site that only allows superusers to access.

    Regular employees and staff users will receive a 403 Forbidden
    when attempting to access any admin page.
    """

    def has_permission(self, request):
        """
        Only superusers can access this admin site.

        Args:
            request: The HttpRequest object

        Returns:
            bool: True only if request.user is a superuser
        """
        return request.user.is_superuser


# Create custom admin instance
admin_site = SuperuserAdminSite(name='Superuser Admin')
```

#### Register Models with Custom AdminSite

For each app's `admin.py`, update the registration to use the custom admin site:

**Example for `core/admin.py`:**
```python
from django.contrib import admin
from .models import Org, EmployeeProfile, User, LegalEntity, Department
from core.admin import admin_site  # Import custom admin site

# Unregister from default admin site (prevents access via default admin)
admin.site.unregister(User)

# Register with custom superuser-only admin site
admin_site.register(User)
admin_site.register(Org)
admin_site.register(EmployeeProfile)
admin_site.register(LegalEntity)
admin_site.register(Department)
```

**Apply to all apps:** Update `attendance/admin.py`, `hr/admin.py`, `leave/admin.py`, `timesheets/admin.py`, `holidays/admin.py`, `exceptions/admin.py`, `notifications/admin.py` similarly.

#### Update `workops/settings.py`

Replace the default admin site configuration:

```python
# Remove or comment out the default admin site configuration
# from django.contrib import admin
# from core import models  # This was likely not here explicitly

# Use our custom superuser-only admin site
from core.admin import admin_site

# If you had any admin registrations, move them to use admin_site instead
# For example, if you had custom admin classes:
# from attendance.admin import AttendanceEventAdmin
# admin_site.register(AttendanceEvent, AttendanceEventAdmin)
```

---

## Phase 1: Tenant Middleware + Auto-Filter Manager

### Overview

Add automatic organization filtering by:
1. Storing the current org_id in thread-local storage during each request
2. Creating a TenantManager that auto-filters querysets by org_id
3. Requiring no changes to existing views (backward compatible)

### Files to Create

| File | Purpose |
|------|---------|
| `core/context.py` | Thread-local storage for tenant context |
| `core/middleware.py` | TenantMiddleware to set/clear org_id per request |
| `core/managers.py` | TenantManager for automatic org filtering |

### Files to Modify

| File | Changes |
|------|---------|
| `workops/settings.py` | Add TENANT_SKIP_PATHS, add TenantMiddleware to MIDDLEWARE |
| `core/models.py` | Add `objects = TenantManager()` to AbstractBaseModel |

---

### 1.1 Create `core/context.py`

Thread-local storage for request-scoped org_id:

```python
"""
Thread-local storage for tenant context.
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
```

---

### 1.2 Create `core/middleware.py`

Middleware that extracts org_id from authenticated user and stores in thread-local:

```python
"""
Middleware for automatic tenant context management.
"""
from threading import local
from typing import Callable
from uuid import UUID

from django.conf import settings
from django.http import HttpRequest, HttpResponse
from django.utils.deprecation import MiddlewareMixin

from .context import set_current_org_id, clear_tenant_context


TENANT_SKIP_PATHS = getattr(settings, 'TENANT_SKIP_PATHS', [
    '/admin/',
    '/api/schema/',
    '/api/docs/',
])


class TenantMiddleware(MiddlewareMixin):
    """
    Stores current organization ID in thread-local storage.

    IMPORTANT: Must be placed AFTER AuthenticationMiddleware.
    """

    _thread_local = local()

    def process_request(self, request: HttpRequest) -> None:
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
        clear_tenant_context()
        self._clear_pg_org_id()
        return response

    def _should_skip_tenant_resolution(self, request: HttpRequest) -> bool:
        path = request.path
        return any(path.startswith(skip_path) for skip_path in TENANT_SKIP_PATHS)

    def _get_org_id_from_user(self, user) -> UUID | None:
        from .models import EmployeeProfile
        try:
            employee = EmployeeProfile.objects.select_related('org').get(user_id=user.id)
            return employee.org_id if employee.org else None
        except EmployeeProfile.DoesNotExist:
            return None

    def _set_pg_org_id(self, org_id: UUID) -> None:
        """Set PostgreSQL session variable for RLS (Phase 2)."""
        from django.db import connection
        if connection.vendor == 'postgresql':
            with connection.cursor() as cursor:
                cursor.execute('SET LOCAL request.org_id = %s;', [str(org_id)])

    def _clear_pg_org_id(self) -> None:
        """Clear PostgreSQL session variable."""
        from django.db import connection
        if connection.vendor == 'postgresql':
            try:
                with connection.cursor() as cursor:
                    cursor.execute('SET LOCAL request.org_id = NULL;')
            except Exception:
                pass
```

---

### 1.3 Create `core/managers.py`

Custom manager that auto-filters by org_id:

```python
"""
Managers for automatic tenant-scoped queries.
"""
from django.db import models

from .context import get_current_org_id


class TenantManager(models.Manager):
    """
    Custom manager that automatically filters by organization.

    Models using this manager MUST have an 'org' field.
    """

    def get_queryset(self):
        queryset = super().get_queryset()
        org_id = get_current_org_id()

        if org_id is not None and self._has_org_field():
            queryset = queryset.filter(org_id=org_id)

        return queryset

    def _has_org_field(self) -> bool:
        try:
            self.model._meta.get_field('org')
            return True
        except models.FieldDoesNotExist:
            return False
```

---

### 1.4 Modify `core/models.py`

Add import and update AbstractBaseModel:

```python
# Add at top with other imports
from .managers import TenantManager


class AbstractBaseModel(models.Model):
    """Base model for all models in the system."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    org = models.ForeignKey('Org', on_delete=models.CASCADE, related_name='%(class)s_set')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    # ADD THIS LINE
    objects = TenantManager()

    class Meta:
        abstract = True
```

---

### 1.5 Modify `workops/settings.py`

Add configuration and update middleware:

```python
# Add with other settings (after imports)
TENANT_SKIP_PATHS = [
    '/admin/',
    '/api/schema/',
    '/api/docs/',
    '/health/',
    '/metrics/',
    '/static/',
    '/media/',
]
```

```python
# Update MIDDLEWARE list
MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'core.middleware.TenantMiddleware',  # ADD AFTER AuthenticationMiddleware
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]
```

---

## Phase 2: PostgreSQL Row-Level Security

### Overview

Add database-level tenant isolation using PostgreSQL RLS policies. This provides defense-in-depth even if application code is bypassed.

### Files to Create

| File | Purpose |
|------|---------|
| `core/migrations/0010_add_row_level_security.py` | Enable RLS on all tenant tables |

### Files to Modify

| File | Changes |
|------|---------|
| `core/middleware.py` | Already updated in Phase 1 with `_set_pg_org_id` |

---

### 2.1 Create RLS Migration

Create `core/migrations/0010_add_row_level_security.py`:

```python
"""
Add PostgreSQL Row-Level Security for tenant isolation.
"""
from django.db import migrations, connection


TENANT_TABLES = [
    'employee_profiles',
    'legal_entities',
    'departments',
    'clients',
    'projects',
    'tasks',
    'client_sites',
    'assignments',
    'leave_types',
    'leave_balances',
    'leave_requests',
    'timesheets',
    'attendance_events',
    'holidays',
    'exception_flags',
    'weekly_flights',
    'user_provisioning',
    'notification_preferences',
    'notifications',
    'audit_logs',
]


def create_tenant_rls(apps, schema_editor):
    """Enable RLS and create policies for all tenant tables."""
    if connection.vendor != 'postgresql':
        return

    with connection.cursor() as cursor:
        for table in TENANT_TABLES:
            # Enable RLS
            cursor.execute(f'ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;')
            cursor.execute(f'ALTER TABLE {table} FORCE ROW LEVEL SECURITY;')

            # SELECT policy
            cursor.execute(f'''
                DROP POLICY IF EXISTS tenant_{table}_select ON {table};
                CREATE POLICY tenant_{table}_select ON {table}
                FOR SELECT USING (org_id::text = current_setting('request.org_id', true)
                    OR current_setting('request.org_id', true) IS NULL);
            ''')

            # INSERT policy
            cursor.execute(f'''
                DROP POLICY IF EXISTS tenant_{table}_insert ON {table};
                CREATE POLICY tenant_{table}_insert ON {table}
                FOR INSERT WITH CHECK (org_id::text = current_setting('request.org_id', true)
                    OR current_setting('request.org_id', true) IS NULL);
            ''')

            # UPDATE policy
            cursor.execute(f'''
                DROP POLICY IF EXISTS tenant_{table}_update ON {table};
                CREATE POLICY tenant_{table}_update ON {table}
                FOR UPDATE USING (org_id::text = current_setting('request.org_id', true)
                    OR current_setting('request.org_id', true) IS NULL);
            ''')

            # DELETE policy
            cursor.execute(f'''
                DROP POLICY IF EXISTS tenant_{table}_delete ON {table};
                CREATE POLICY tenant_{table}_delete ON {table}
                FOR DELETE USING (org_id::text = current_setting('request.org_id', true)
                    OR current_setting('request.org_id', true) IS NULL);
            ''')


def drop_tenant_rls(apps, schema_editor):
    """Drop RLS policies and disable RLS (rollback)."""
    if connection.vendor != 'postgresql':
        return

    with connection.cursor() as cursor:
        for table in TENANT_TABLES:
            for op in ['select', 'insert', 'update', 'delete']:
                cursor.execute(f'DROP POLICY IF EXISTS tenant_{table}_{op} ON {table};')
            cursor.execute(f'ALTER TABLE {table} NO FORCE ROW LEVEL SECURITY;')
            cursor.execute(f'ALTER TABLE {table} DISABLE ROW LEVEL SECURITY;')


class Migration(migrations.Migration):
    dependencies = [
        ('core', '0009_employeeprofile_exit_date_and_more'),
        ('hr', '0003_userinvitetoken'),
    ]

    operations = [
        migrations.RunPython(create_tenant_rls, drop_tenant_rls),
    ]
```

**Note**: Update the dependencies to match your latest migration numbers before running.

---

## Testing Strategy

### Unit Tests (`core/tests/test_tenant_manager.py`)

Test TenantManager filtering behavior, context isolation, and bulk operations.

### Integration Tests (`core/tests/test_tenant_middleware.py`)

Test middleware request processing, path skipping, and end-to-end tenant isolation via API.

### RLS Tests (`core/tests/test_rls.py`)

Test that RLS policies are enabled and correctly filter data at the database level.

---

## Verification Steps

### After Phase 1 Deployment

1. **Run existing tests**: `python manage.py test`
2. **Manual API test**: Log in as user from Org A, verify only Org A data is visible
3. **Check admin interface**: Verify `/admin/` still works (should skip tenant filtering)
4. **Load test**: Verify no performance degradation

### After Phase 2 Deployment

1. **Verify RLS enabled**:
   ```sql
   SELECT relname, relrowsecurity FROM pg_class WHERE relname IN ('leave_requests', 'employee_profiles');
   ```
2. **Test cross-org access**: Attempt to query another org's data via raw SQL
3. **Check connection pooling**: Verify `SET LOCAL` properly resets between requests

---

## Rollback Plan

### Phase 1 Rollback
- Remove `objects = TenantManager()` from AbstractBaseModel
- Remove `core.middleware.TenantMiddleware` from MIDDLEWARE
- Delete new files (context.py, middleware.py, managers.py)

### Phase 2 Rollback
- Run `python manage.py migrate core 0009` to revert RLS migration
- This executes `drop_tenant_rls()` automatically

---

## Migration Dependencies

Phase 1 migration depends on: None (new files only)

Phase 2 migration depends on:
- `core.0009_employeeprofile_exit_date_and_more`
- `hr.0003_userinvitetoken`

Update these to your actual latest migration numbers before creating the RLS migration.

---

## Performance Notes

- Thread-local storage: negligible overhead (~nanoseconds)
- TenantManager filtering: one additional WHERE clause (minimal impact)
- RLS policies: evaluated at database level (comparable to app-level filtering)
- Connection pooling: Using `SET LOCAL` ensures variables reset per transaction

---

## Security Benefits

| Before | After |
|--------|-------|
| Developer must remember to filter every query | Automatic filtering via TenantManager |
| SQL injection can bypass app filters | RLS blocks cross-tenant queries at DB level |
| No defense against forgotten filters | Multiple layers of protection |
