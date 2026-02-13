import requests
from datetime import date
from django.core.management.base import BaseCommand
from django.utils import timezone
from core.models import Org
from holidays.models import Holiday


class Command(BaseCommand):
    help = 'Sync holidays from Nager.Date API for an organization'

    def add_arguments(self, parser):
        parser.add_argument('--org-id', type=str, required=True, help='Organization ID')
        parser.add_argument('--year', type=int, default=None, help='Year to sync (default: current year)')
        parser.add_argument('--country-code', type=str, default='NG', help='Country code (default: NG)')

    def handle(self, *args, **options):
        org_id = options['org_id']
        year = options['year'] or date.today().year
        country_code = options['country_code']

        # Get organization
        try:
            org = Org.objects.get(id=org_id)
        except Org.DoesNotExist:
            self.stdout.write(self.style.ERROR(f'Organization with ID {org_id} not found'))
            return

        # Fetch holidays from Nager.Date API
        url = f'https://date.nager.at/api/v3/PublicHolidays/{year}/{country_code}'
        self.stdout.write(f'Fetching holidays from {url}...')

        try:
            response = requests.get(url, timeout=30)
            response.raise_for_status()
            holidays_data = response.json()
        except requests.RequestException as e:
            self.stdout.write(self.style.ERROR(f'Failed to fetch holidays: {e}'))
            return

        # Sync holidays
        created_count = 0
        updated_count = 0

        for holiday_data in holidays_data:
            holiday_date = holiday_data['date']
            holiday_name = holiday_data['name']

            # Check if holiday already exists
            holiday, created = Holiday.objects.get_or_create(
                org=org,
                date=holiday_date,
                name=holiday_name,
                country_code=country_code,
                defaults={
                    'source': Holiday.Source.NAGER,
                    'is_public': True,
                    'is_override': False
                }
            )

            if created:
                created_count += 1
                self.stdout.write(self.style.SUCCESS(f'Created: {holiday_name} on {holiday_date}'))
            else:
                updated_count += 1
                self.stdout.write(self.style.HTTP_INFO(f'Already exists: {holiday_name} on {holiday_date}'))

        self.stdout.write(self.style.SUCCESS(
            f'\nSync complete. Created: {created_count}, Already existed: {updated_count}'
        ))
