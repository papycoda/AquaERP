"""
Close stale exceptions that have been open for too long.
Auto-closes OPEN exceptions older than the threshold (default 30 days).
"""
from django.core.management.base import BaseCommand
from django.utils import timezone
from django.db import transaction

from exceptions.models import ExceptionFlag


class Command(BaseCommand):
    help = 'Auto-close stale exceptions older than threshold days'

    def add_arguments(self, parser):
        parser.add_argument(
            '--days',
            type=int,
            default=30,
            help='Age threshold in days (default: 30)',
        )
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Show what would be closed without actually closing',
        )
        parser.add_argument(
            '--reason',
            type=str,
            default='Auto-closed after exceeding age threshold',
            help='Reason to add to notes',
        )

    def handle(self, *args, **options):
        days = options['days']
        dry_run = options['dry_run']
        reason = options['reason']

        threshold_date = timezone.now() - timezone.timedelta(days=days)

        # Find open exceptions older than threshold
        stale_exceptions = ExceptionFlag.objects.filter(
            status=ExceptionFlag.Status.OPEN,
            created_at__lt=threshold_date
        ).select_related('employee', 'org')

        count = stale_exceptions.count()

        if count == 0:
            self.stdout.write(self.style.SUCCESS(f'No stale exceptions found (older than {days} days).'))
            return

        self.stdout.write(f'Found {count} stale exceptions (older than {days} days):')

        for exc in stale_exceptions:
            age = exc.age_days()
            self.stdout.write(
                f'  - {exc.employee.user.get_full_name()} | {exc.code} | {exc.severity} | '
                f'{age} days old | Created: {exc.created_at.strftime("%Y-%m-%d")}'
            )

        if dry_run:
            self.stdout.write(self.style.WARNING('\nDry run - no changes made.'))
            return

        # Close the exceptions
        with transaction.atomic():
            for exc in stale_exceptions:
                # Append reason to notes
                if exc.note:
                    exc.note = f'{exc.note}\n\n{reason} (Auto-closed after {age} days)'
                else:
                    exc.note = f'{reason} (Auto-closed after {age} days)'

                exc.status = ExceptionFlag.Status.RESOLVED
                exc.resolved_at = timezone.now()
                exc.save()

        self.stdout.write(self.style.SUCCESS(f'\nSuccessfully closed {count} stale exceptions.'))
