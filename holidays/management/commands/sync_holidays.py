import re
from datetime import date
from urllib.parse import urlparse

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry
from django.core.management.base import BaseCommand
from core.models import Org
from holidays.models import Holiday

NAGER_HOST = 'date.nager.at'
REQUEST_TIMEOUT_SECONDS = 5
COUNTRY_CODE_RE = re.compile(r'^[A-Z]{2}$')


def build_retrying_session():
    retry = Retry(
        total=3,
        backoff_factor=0.5,
        status_forcelist=[429, 500, 502, 503, 504],
        allowed_methods=['GET'],
        raise_on_status=False,
    )
    adapter = HTTPAdapter(max_retries=retry)
    session = requests.Session()
    session.mount('https://', adapter)
    session.mount('http://', adapter)
    return session


class Command(BaseCommand):
    help = 'Sync holidays from Nager.Date API for an organization'

    def add_arguments(self, parser):
        parser.add_argument('--org-id', type=str, required=True, help='Organization ID')
        parser.add_argument('--year', type=int, default=None, help='Year to sync (default: current year)')
        parser.add_argument('--country-code', type=str, default='NG', help='Country code (default: NG)')

    def handle(self, *args, **options):
        org_id = options['org_id']
        year = options['year'] or date.today().year
        country_code = options['country_code'].upper().strip()

        if not COUNTRY_CODE_RE.match(country_code):
            self.stdout.write(self.style.ERROR('country-code must be a 2-letter ISO country code'))
            return

        # Get organization
        try:
            org = Org.objects.get(id=org_id)
        except Org.DoesNotExist:
            self.stdout.write(self.style.ERROR(f'Organization with ID {org_id} not found'))
            return

        # Fetch holidays from Nager.Date API
        url = f'https://date.nager.at/api/v3/PublicHolidays/{year}/{country_code}'
        parsed = urlparse(url)
        if parsed.scheme != 'https' or parsed.netloc != NAGER_HOST:
            self.stdout.write(self.style.ERROR('Holiday source URL failed host allowlist validation'))
            return

        self.stdout.write(f'Fetching holidays from {url}...')

        try:
            session = build_retrying_session()
            response = session.get(url, timeout=REQUEST_TIMEOUT_SECONDS)
            if response.status_code != 200:
                self.stdout.write(self.style.ERROR(f'Failed to fetch holidays: upstream status {response.status_code}'))
                return
            holidays_data = response.json()
        except requests.RequestException as e:
            self.stdout.write(self.style.ERROR(f'Failed to fetch holidays: {e}'))
            return
        except ValueError as e:
            self.stdout.write(self.style.ERROR(f'Failed to parse holidays response: {e}'))
            return

        if not isinstance(holidays_data, list):
            self.stdout.write(self.style.ERROR('Unexpected holiday response format'))
            return

        # Sync holidays
        created_count = 0
        updated_count = 0

        for holiday_data in holidays_data:
            holiday_date = holiday_data.get('date')
            holiday_name = holiday_data.get('name')
            if not holiday_date or not holiday_name:
                continue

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
