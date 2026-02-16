import re
from datetime import date
from django.core.management.base import BaseCommand
from core.models import LegalEntity, Org
from holidays.services import HolidayImportError, sync_holidays_from_nager

COUNTRY_CODE_RE = re.compile(r'^[A-Z]{2}$')


class Command(BaseCommand):
    help = 'Sync holidays from Nager.Date API for an organization'

    def add_arguments(self, parser):
        parser.add_argument('--org-id', type=str, required=True, help='Organization ID')
        parser.add_argument('--year', type=int, default=None, help='Year to sync (default: current year)')
        parser.add_argument('--country-code', type=str, default='NG', help='Country code (default: NG)')
        parser.add_argument(
            '--legal-entity-id',
            type=str,
            default=None,
            help='Optional legal entity ID; when set, imports holidays scoped to that legal entity',
        )

    def handle(self, *args, **options):
        org_id = options['org_id']
        year = options['year'] or date.today().year
        country_code = options['country_code'].upper().strip()
        legal_entity_id = options.get('legal_entity_id')

        if not COUNTRY_CODE_RE.match(country_code):
            self.stdout.write(self.style.ERROR('country-code must be a 2-letter ISO country code'))
            return

        # Get organization
        try:
            org = Org.objects.get(id=org_id)
        except Org.DoesNotExist:
            self.stdout.write(self.style.ERROR(f'Organization with ID {org_id} not found'))
            return

        legal_entity = None
        if legal_entity_id:
            try:
                legal_entity = LegalEntity.objects.get(id=legal_entity_id, org=org)
            except LegalEntity.DoesNotExist:
                self.stdout.write(self.style.ERROR('Legal entity not found for this organization'))
                return

        try:
            result = sync_holidays_from_nager(
                org=org,
                year=year,
                country_code=country_code,
                legal_entity=legal_entity,
            )
        except HolidayImportError as exc:
            self.stdout.write(self.style.ERROR(str(exc)))
            return

        self.stdout.write(
            self.style.SUCCESS(
                (
                    f"Sync complete. Created: {result['created_count']}, "
                    f"Updated: {result['updated_count']}, "
                    f"Existing: {result['existing_count']}, "
                    f"Skipped: {result['skipped_count']}"
                )
            )
        )
