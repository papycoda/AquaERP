"""
Harden PostgreSQL RLS coverage for tenant-scoped tables.

The original RLS migration covered only the core tables and allowed reads when
request.org_id was unset. This follow-up applies the same tenant policy to all
known org-scoped tables and fails closed for normal application roles when the
tenant session variable is missing.
"""
from django.db import migrations


TENANT_TABLES = [
    'legal_entities',
    'departments',
    'employee_profiles',
    'clients',
    'projects',
    'tasks',
    'client_sites',
    'assignments',
    'attendance_events',
    'timesheets',
    'leave_types',
    'leave_balances',
    'leave_requests',
    'holidays',
    'exception_flags',
    'weekly_flights',
    'user_provisioning',
    'audit_logs',
    'notifications',
    'notification_preferences',
    'rating_scales',
    'rating_scale_options',
    'performance_templates',
    'performance_template_sections',
    'performance_template_items',
    'performance_template_scopes',
    'performance_cycles',
    'appraisal_records',
    'appraisal_reviewer_assignments',
    'appraisal_responses',
    'appraisal_section_scores',
    'appraisal_signoffs',
    'development_plans',
]

SESSION_ORG_ID_SQL = "NULLIF(current_setting('request.org_id', true), '')::uuid"


def apply_hardened_rls(apps, schema_editor):
    if schema_editor.connection.vendor != 'postgresql':
        return

    with schema_editor.connection.cursor() as cursor:
        quote_name = schema_editor.connection.ops.quote_name
        for table in TENANT_TABLES:
            quoted_table = quote_name(table)
            cursor.execute(f'ALTER TABLE {quoted_table} ENABLE ROW LEVEL SECURITY;')
            cursor.execute(f'ALTER TABLE {quoted_table} FORCE ROW LEVEL SECURITY;')
            cursor.execute(f'DROP POLICY IF EXISTS tenant_isolation_policy ON {quoted_table};')
            cursor.execute(
                f'''
                CREATE POLICY tenant_isolation_policy ON {quoted_table}
                    USING ({SESSION_ORG_ID_SQL} = org_id)
                    WITH CHECK ({SESSION_ORG_ID_SQL} = org_id);
                '''
            )


def restore_fail_open_core_rls(apps, schema_editor):
    if schema_editor.connection.vendor != 'postgresql':
        return

    with schema_editor.connection.cursor() as cursor:
        quote_name = schema_editor.connection.ops.quote_name
        for table in TENANT_TABLES:
            quoted_table = quote_name(table)
            cursor.execute(f'DROP POLICY IF EXISTS tenant_isolation_policy ON {quoted_table};')
            cursor.execute(f'ALTER TABLE {quoted_table} NO FORCE ROW LEVEL SECURITY;')
            cursor.execute(f'ALTER TABLE {quoted_table} DISABLE ROW LEVEL SECURITY;')


class Migration(migrations.Migration):
    dependencies = [
        ('core', '0010_add_row_level_security'),
        ('attendance', '0001_initial'),
        ('timesheets', '0002_remove_worklog_and_timesheetday'),
        ('leave', '0001_initial'),
        ('holidays', '0002_holiday_legal_entity_scope'),
        ('exceptions', '0003_alter_exceptionflag_options_exceptionflag_created_at_and_more'),
        ('hr', '0003_userinvitetoken'),
        ('audit', '0001_initial'),
        ('notifications', '0001_initial'),
        ('performance', '0006_alter_appraisalresponse_options_and_more'),
    ]

    operations = [
        migrations.RunPython(apply_hardened_rls, restore_fail_open_core_rls),
    ]
