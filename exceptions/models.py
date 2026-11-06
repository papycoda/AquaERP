import uuid
from django.db import models
from django.utils import timezone
from core.models import Org, EmployeeProfile
from core.managers import TenantManager


class ExceptionFlag(models.Model):
    """Exception flag for suspicious activity or policy violations."""
    class Severity(models.TextChoices):
        LOW = 'LOW', 'Low'
        MEDIUM = 'MEDIUM', 'Medium'
        HIGH = 'HIGH', 'High'

    class Status(models.TextChoices):
        OPEN = 'OPEN', 'Open'
        RESOLVED = 'RESOLVED', 'Resolved'

    class EntityType(models.TextChoices):
        ATTENDANCE_EVENT = 'ATTENDANCE_EVENT', 'Attendance Event'
        WORK_LOG_ENTRY = 'WORK_LOG_ENTRY', 'Work Log Entry'
        TIMESHEET = 'TIMESHEET', 'Timesheet'
        LEAVE_REQUEST = 'LEAVE_REQUEST', 'Leave Request'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    org = models.ForeignKey(Org, on_delete=models.CASCADE, related_name='exceptions')
    employee = models.ForeignKey(EmployeeProfile, on_delete=models.CASCADE, related_name='exceptions')
    manager = models.ForeignKey(
        EmployeeProfile,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='team_exceptions'
    )

    severity = models.CharField(max_length=20, choices=Severity.choices)
    code = models.CharField(max_length=50)
    entity_type = models.CharField(max_length=50, choices=EntityType.choices)
    entity_id = models.UUIDField()

    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OPEN)
    note = models.TextField(null=True, blank=True)

    created_at = models.DateTimeField(default=timezone.now, db_index=True)
    resolved_at = models.DateTimeField(null=True, blank=True)

    resolved_by = models.ForeignKey(
        EmployeeProfile,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='resolved_exceptions'
    )

    objects = TenantManager()
    all_objects = models.Manager()

    def is_stale(self, days_threshold=30):
        """Check if exception is stale (older than threshold days)."""
        if self.status != self.Status.OPEN:
            return False
        age_days = (timezone.now() - self.created_at).days
        return age_days >= days_threshold

    def age_days(self):
        """Return the age of this exception in days."""
        if self.resolved_at:
            delta = self.resolved_at - self.created_at
        else:
            delta = timezone.now() - self.created_at
        return delta.days

    def __str__(self):
        return f"{self.employee.user.get_full_name()} - {self.code} ({self.severity})"

    class Meta:
        db_table = 'exception_flags'
        indexes = [
            models.Index(fields=['status', 'employee']),
            models.Index(fields=['employee', 'status']),
            models.Index(fields=['-created_at']),
        ]
        ordering = ['-created_at']
