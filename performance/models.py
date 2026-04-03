from django.db import models
from core.models import AbstractBaseModel, Org


class RatingScale(AbstractBaseModel):
    """Reusable rating system (e.g., 1-5 scale, Exceeds/Meets/Below)."""
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=50)
    min_value = models.DecimalField(max_digits=5, decimal_places=2)
    max_value = models.DecimalField(max_digits=5, decimal_places=2)
    normalized_to = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        null=True,
        help_text="Target value for normalization"
    )
    is_default = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        unique_together = [['org', 'code']]
        db_table = 'rating_scales'
        verbose_name = 'Rating Scale'
        verbose_name_plural = 'Rating Scales'

    def __str__(self):
        return f"{self.name} ({self.code})"


class RatingScaleOption(AbstractBaseModel):
    """Discrete labels for a scale."""
    rating_scale = models.ForeignKey(
        RatingScale,
        on_delete=models.CASCADE,
        related_name='options'
    )
    value = models.DecimalField(max_digits=5, decimal_places=2)
    label = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    sort_order = models.IntegerField(default=0)

    class Meta:
        unique_together = [['org', 'rating_scale', 'value']]
        db_table = 'rating_scale_options'
        verbose_name = 'Rating Scale Option'
        verbose_name_plural = 'Rating Scale Options'

    def __str__(self):
        return f"{self.value} - {self.label}"
