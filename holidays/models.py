import uuid
from django.db import models
from django.db.models import Q
from core.models import LegalEntity, Org
from core.managers import TenantManager


class Holiday(models.Model):
    """Public holiday for an organization."""
    class Source(models.TextChoices):
        NAGER = 'NAGER', 'Nager.Date API'
        OVERRIDE = 'OVERRIDE', 'Manual Override'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    org = models.ForeignKey(Org, on_delete=models.CASCADE, related_name='holidays')
    legal_entity = models.ForeignKey(
        LegalEntity,
        on_delete=models.CASCADE,
        related_name='holidays',
        null=True,
        blank=True,
    )
    date = models.DateField()
    name = models.CharField(max_length=255)
    country_code = models.CharField(max_length=2, default='NG')
    source = models.CharField(max_length=20, choices=Source.choices, default=Source.NAGER)
    is_public = models.BooleanField(default=True)
    is_override = models.BooleanField(default=False)

    objects = TenantManager()
    all_objects = models.Manager()

    def __str__(self):
        return f"{self.name} ({self.date})"

    class Meta:
        db_table = 'holidays'
        constraints = [
            models.UniqueConstraint(
                fields=['org', 'date', 'name', 'country_code'],
                condition=Q(legal_entity__isnull=True),
                name='uniq_org_holiday_global',
            ),
            models.UniqueConstraint(
                fields=['org', 'legal_entity', 'date', 'name', 'country_code'],
                condition=Q(legal_entity__isnull=False),
                name='uniq_org_holiday_entity',
            ),
        ]
