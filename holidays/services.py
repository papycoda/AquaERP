import re
from datetime import date
from urllib.parse import urlparse

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry
from django.db import transaction

from .models import Holiday

NAGER_HOST = 'date.nager.at'
REQUEST_TIMEOUT_SECONDS = 5
COUNTRY_CODE_RE = re.compile(r'^[A-Z]{2}$')


class HolidayImportError(Exception):
    """Raised when importing holidays from an upstream source fails."""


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


def normalize_country_code(country_code):
    normalized = (country_code or '').strip().upper()
    if not COUNTRY_CODE_RE.match(normalized):
        raise HolidayImportError('country_code must be a 2-letter ISO country code')
    return normalized


def fetch_nager_public_holidays(year, country_code):
    url = f'https://date.nager.at/api/v3/PublicHolidays/{year}/{country_code}'
    parsed = urlparse(url)
    if parsed.scheme != 'https' or parsed.netloc != NAGER_HOST:
        raise HolidayImportError('Holiday source URL failed host allowlist validation')

    try:
        session = build_retrying_session()
        response = session.get(url, timeout=REQUEST_TIMEOUT_SECONDS)
    except requests.RequestException as exc:
        raise HolidayImportError(f'Failed to fetch holidays: {exc}') from exc

    if response.status_code != 200:
        raise HolidayImportError(f'Failed to fetch holidays: upstream status {response.status_code}')

    try:
        payload = response.json()
    except ValueError as exc:
        raise HolidayImportError(f'Failed to parse holidays response: {exc}') from exc

    if not isinstance(payload, list):
        raise HolidayImportError('Unexpected holiday response format')

    return payload


def sync_holidays_from_nager(org, year, country_code='NG', legal_entity=None):
    country_code = normalize_country_code(country_code)
    payload = fetch_nager_public_holidays(year=year, country_code=country_code)

    created_count = 0
    updated_count = 0
    existing_count = 0
    skipped_count = 0

    with transaction.atomic():
        for item in payload:
            holiday_date = item.get('date')
            holiday_name = item.get('name')
            if not holiday_date or not holiday_name:
                skipped_count += 1
                continue

            try:
                parsed_date = date.fromisoformat(str(holiday_date))
            except ValueError:
                skipped_count += 1
                continue

            lookup = {
                'org': org,
                'legal_entity': legal_entity,
                'date': parsed_date,
                'name': str(holiday_name).strip(),
                'country_code': country_code,
            }

            holiday, created = Holiday.objects.get_or_create(
                **lookup,
                defaults={
                    'source': Holiday.Source.NAGER,
                    'is_public': True,
                    'is_override': False,
                },
            )

            if created:
                created_count += 1
                continue

            # Keep manual overrides intact.
            if holiday.is_override:
                existing_count += 1
                continue

            update_fields = []
            if holiday.source != Holiday.Source.NAGER:
                holiday.source = Holiday.Source.NAGER
                update_fields.append('source')
            if not holiday.is_public:
                holiday.is_public = True
                update_fields.append('is_public')

            if update_fields:
                holiday.save(update_fields=update_fields)
                updated_count += 1
            else:
                existing_count += 1

    return {
        'year': year,
        'country_code': country_code,
        'legal_entity': str(legal_entity.id) if legal_entity else None,
        'total_received': len(payload),
        'created_count': created_count,
        'updated_count': updated_count,
        'existing_count': existing_count,
        'skipped_count': skipped_count,
    }
