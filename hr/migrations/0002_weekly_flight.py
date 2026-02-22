# Generated migration for WeeklyFlight model

from django.db import migrations, models
import uuid


class Migration(migrations.Migration):
    dependencies = [
        ('core', '0007_employeeprofile_onboarding_exit_fields'),
        ('hr', '0001_initial'),
    ]

    operations = [
        migrations.CreateModel(
            name='WeeklyFlight',
            fields=[
                ('id', models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True)),
                ('week_start', models.DateField(help_text='Start date of the week (Monday)')),
                ('employee_name', models.CharField(help_text='Cached employee name for reporting', max_length=255)),
                ('destination', models.CharField(help_text='Flight destination', max_length=255)),
                ('cost', models.DecimalField(decimal_places=2, help_text='Flight cost in Naira', max_digits=10)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('employee', models.ForeignKey(on_delete=models.deletion.CASCADE, related_name='weekly_flights', to='core.employeeprofile')),
                ('org', models.ForeignKey(on_delete=models.deletion.CASCADE, related_name='weekly_flights', to='core.org')),
            ],
            options={
                'verbose_name': 'Weekly Flight',
                'verbose_name_plural': 'Weekly Flights',
                'db_table': 'weekly_flights',
                'unique_together': {('org', 'week_start', 'employee', 'destination')},
            },
        ),
    ]
