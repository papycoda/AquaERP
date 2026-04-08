"""
Add PostgreSQL Row-Level Security (RLS) for multi-tenant isolation.

This migration enables RLS on all tenant-scoped tables and creates
policies that filter rows based on the request.org_id session variable
set by TenantMiddleware.

RLS provides defense-in-depth: even if application-level filtering
(TenantManager) is bypassed, the database will prevent cross-tenant
data access.
"""
from django.db import migrations


# Tables that inherit from AbstractBaseModel and have an org field
TENANT_TABLES = [
    'legal_entities',
    'departments',
    'employee_profiles',
    'clients',
    'projects',
    'tasks',
    'client_sites',
    'assignments',
]

SESSION_ORG_ID_SQL = "NULLIF(current_setting('request.org_id', true), '')::uuid"


def enable_rls(apps, schema_editor):
    """
    Enable Row-Level Security on all tenant-scoped tables.

    Creates policies that:
    1. Filter rows based on request.org_id session variable
    2. Allow all rows when request.org_id is NULL (for superusers/migrations)
    3. Validate INSERT/UPDATE operations match the session org_id
    """
    from django.db import connection

    if connection.vendor != 'postgresql':
        return

    with connection.cursor() as cursor:
        for table in TENANT_TABLES:
            # Enable RLS
            cursor.execute(f'ALTER TABLE {table} ENABLE ROW LEVEL SECURITY;')
            cursor.execute(f'ALTER TABLE {table} FORCE ROW LEVEL SECURITY;')

            # Drop existing policy if any (for re-runnable migration)
            cursor.execute(f'DROP POLICY IF EXISTS tenant_isolation_policy ON {table};')

            # Create the tenant isolation policy
            # The policy filters rows where org_id matches the session variable
            # or the session variable is NULL (for superusers/migrations)
            cursor.execute(f'''
                CREATE POLICY tenant_isolation_policy ON {table}
                    USING (
                        {SESSION_ORG_ID_SQL} = org_id OR {SESSION_ORG_ID_SQL} IS NULL
                    )
                    WITH CHECK (
                        {SESSION_ORG_ID_SQL} = org_id OR {SESSION_ORG_ID_SQL} IS NULL
                    );
            ''')


def disable_rls(apps, schema_editor):
    """Disable Row-Level Security on all tenant-scoped tables."""
    from django.db import connection

    if connection.vendor != 'postgresql':
        return

    with connection.cursor() as cursor:
        for table in TENANT_TABLES:
            cursor.execute(f'DROP POLICY IF EXISTS tenant_isolation_policy ON {table};')
            cursor.execute(f'ALTER TABLE {table} NO FORCE ROW LEVEL SECURITY;')
            cursor.execute(f'ALTER TABLE {table} DISABLE ROW LEVEL SECURITY;')


class Migration(migrations.Migration):
    dependencies = [
        ('core', '0009_employeeprofile_exit_date_and_more'),
    ]

    operations = [
        migrations.RunPython(enable_rls, disable_rls),
    ]
