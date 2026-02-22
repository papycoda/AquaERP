from django.core.management.base import BaseCommand
from datetime import datetime, time
from zoneinfo import ZoneInfo
from notifications.services import (
    check_missed_clock_in,
    check_forgot_clock_out,
    check_still_clocked_in,
    send_manager_daily_summary
)
from core.models import EmployeeProfile

LAGOS_TZ = ZoneInfo('Africa/Lagos')


class Command(BaseCommand):
    help = 'Check for missed clock-ins and forgotten clock-outs and send reminders'

    def add_arguments(self, parser):
        parser.add_argument(
            '--type',
            type=str,
            choices=['missed-in', 'forgot-out', 'still-in', 'manager-summary', 'all'],
            default='all',
            help='Type of check to run'
        )

    def handle(self, *args, **options):
        check_type = options['type']
        now_local = datetime.now(LAGOS_TZ)
        current_time = now_local.time()
        current_hour = now_local.hour

        notifications_created = []

        if check_type in ['missed-in', 'all']:
            # Check for missed clock-ins (9 AM - 11 AM)
            if time(9, 0) <= current_time <= time(11, 0):
                result = check_missed_clock_in()
                notifications_created.extend(result)
                self.stdout.write(
                    self.style.SUCCESS(f'Checked missed clock-ins: {len(result)} reminders sent')
                )
            else:
                self.stdout.write(
                    self.style.WARNING(f'Skipped missed clock-in check (current time: {current_time})')
                )

        if check_type in ['forgot-out', 'all']:
            # Check for forgotten clock-outs (5 PM - 7 PM)
            if time(17, 0) <= current_time <= time(19, 0):
                result = check_forgot_clock_out()
                notifications_created.extend(result)
                self.stdout.write(
                    self.style.SUCCESS(f'Checked forgotten clock-outs: {len(result)} reminders sent')
                )
            else:
                self.stdout.write(
                    self.style.WARNING(f'Skipped forgot clock-out check (current time: {current_time})')
                )

        if check_type in ['still-in', 'all']:
            # Check for still clocked in (6 PM - midnight)
            if time(18, 0) <= current_time <= time(23, 59):
                result = check_still_clocked_in()
                notifications_created.extend(result)
                self.stdout.write(
                    self.style.SUCCESS(f'Checked still clocked in: {len(result)} alerts sent')
                )
            else:
                self.stdout.write(
                    self.style.WARNING(f'Skipped still clocked-in check (current time: {current_time})')
                )

        if check_type in ['manager-summary', 'all']:
            # Manager daily summary at 8 AM
            if time(8, 0) <= current_time <= time(8, 15):
                # Get all managers
                managers = EmployeeProfile.objects.filter(
                    role__in=[EmployeeProfile.Role.MANAGER, EmployeeProfile.Role.ADMIN],
                    is_active=True
                )

                for manager in managers:
                    result = send_manager_daily_summary(manager)
                    if result:
                        notifications_created.append(result)

                self.stdout.write(
                    self.style.SUCCESS(f'Sent manager daily summaries')
                )
            else:
                self.stdout.write(
                    self.style.WARNING(f'Skipped manager summary check (current time: {current_time})')
                )

        if notifications_created:
            self.stdout.write(
                self.style.SUCCESS(f'Total notifications created: {len(notifications_created)}')
            )
        else:
            self.stdout.write(self.style.WARNING('No notifications were created'))
