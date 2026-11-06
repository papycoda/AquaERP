import uuid
from django.db import models
from core.models import Org, EmployeeProfile, Assignment
from core.managers import TenantManager


class AttendanceEvent(models.Model):
    """Record of employee attendance events (clock in/out, breaks)."""
    class Type(models.TextChoices):
        IN = 'IN', 'Clock In'
        OUT = 'OUT', 'Clock Out'
        BREAK_START = 'BREAK_START', 'Break Start'
        BREAK_END = 'BREAK_END', 'Break End'

    class Status(models.TextChoices):
        OK = 'OK', 'OK'
        FLAGGED = 'FLAGGED', 'Flagged'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    org = models.ForeignKey(Org, on_delete=models.CASCADE, related_name='attendance_events')
    employee = models.ForeignKey(EmployeeProfile, on_delete=models.CASCADE, related_name='attendance_events')
    assignment = models.ForeignKey(Assignment, on_delete=models.CASCADE, related_name='attendance_events')

    type = models.CharField(max_length=20, choices=Type.choices)
    server_ts = models.DateTimeField(auto_now_add=True)
    client_ts = models.DateTimeField(null=True, blank=True)

    # GPS data
    lat = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
    lng = models.DecimalField(max_digits=10, decimal_places=7, null=True, blank=True)
    accuracy_m = models.IntegerField(null=True, blank=True)

    # Device metadata
    device_id = models.CharField(max_length=64)
    ip = models.CharField(max_length=45, null=True, blank=True)
    user_agent = models.TextField(null=True, blank=True)

    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OK)

    objects = TenantManager()
    all_objects = models.Manager()

    def __str__(self):
        return f"{self.employee.user.get_full_name()} - {self.get_type_display()} - {self.server_ts}"

    class Meta:
        db_table = 'attendance_events'
        indexes = [
            models.Index(fields=['employee', 'server_ts']),
            models.Index(fields=['assignment', 'server_ts']),
            models.Index(fields=['status']),
        ]
