# Generated migration for EmployeeProfile onboarding/exit fields

from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ('core', '0006_user_birth_date'),
    ]

    operations = [
        migrations.AddField(
            model_name='employeeprofile',
            name='onboarding_status',
            field=models.CharField(
                blank=True,
                choices=[('PENDING', 'Pending'), ('IN_PROGRESS', 'In Progress'), ('COMPLETE', 'Complete')],
                help_text='Current onboarding status for new hires',
                max_length=20,
                null=True
            ),
        ),
        migrations.AddField(
            model_name='employeeprofile',
            name='exit_date',
            field=models.DateField(blank=True, help_text='Date when employee exited/will exit the company', null=True),
        ),
        migrations.AddField(
            model_name='employeeprofile',
            name='exit_reason',
            field=models.CharField(blank=True, help_text='Reason for exit (resignation, termination, etc.)', max_length=50, null=True),
        ),
        migrations.AddField(
            model_name='employeeprofile',
            name='property_notes',
            field=models.TextField(blank=True, help_text='Notes about property retrieval (laptop, badge, etc.)'),
        ),
        migrations.AddField(
            model_name='employeeprofile',
            name='property_retrieved',
            field=models.BooleanField(blank=True, default=None, help_text='Whether company property was retrieved upon exit', null=True),
        ),
    ]
