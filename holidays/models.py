import uuid
from django.db import models
from core.models import Org


class Holiday(models.Model):
    """Public holiday for an organization."""
    class Source(models.TextChoices):
        NAGER = 'NAGER', 'Nager.Date API'
        OVERRIDE = 'OVERRIDE', 'Manual Override'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    org = models.ForeignKey(Org, on_delete=models.CASCADE, related_name='holidays')
    date = models.DateField()
    name = models.CharField(max_length=255)
    country_code = models.CharField(max_length=2, default='NG')
    source = models.CharField(max_length=20, choices=Source.choices, default=Source.NAGER)
    is_public = models.BooleanField(default=True)
    is_override = models.BooleanField(default=False)

    def __str__(self):
        return f"{self.name} ({self.date})"

    class Meta:
        db_table = 'holidays'
        unique_together = [['org', 'date', 'name', 'country_code']]
