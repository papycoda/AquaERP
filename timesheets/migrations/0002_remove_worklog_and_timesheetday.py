from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ('timesheets', '0001_initial'),
    ]

    operations = [
        migrations.RemoveField(
            model_name='timesheet',
            name='total_worklog_minutes',
        ),
        migrations.DeleteModel(
            name='TimesheetDay',
        ),
    ]
