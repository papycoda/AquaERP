import uuid
from django.db import models
from core.models import Org, EmployeeProfile
from core.managers import TenantManager


class AuditLog(models.Model):
    """Audit log for tracking all important actions in the system."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    org = models.ForeignKey(Org, on_delete=models.CASCADE, related_name='audit_logs')
    actor = models.ForeignKey(EmployeeProfile, on_delete=models.SET_NULL, null=True, blank=True, related_name='audit_logs')

    action = models.CharField(max_length=100)
    entity_type = models.CharField(max_length=100)
    entity_id = models.UUIDField()

    before = models.JSONField(null=True, blank=True)
    after = models.JSONField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    objects = TenantManager()
    all_objects = models.Manager()

    def __str__(self):
        actor_name = self.actor.user.get_full_name() if self.actor else 'System'
        return f"{actor_name} - {self.action} - {self.entity_type}"

    class Meta:
        db_table = 'audit_logs'
        indexes = [
            models.Index(fields=['entity_type', 'entity_id']),
            models.Index(fields=['created_at']),
        ]
