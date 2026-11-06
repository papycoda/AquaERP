import uuid
from django.db import models
from django.conf import settings
from core.models import Org, EmployeeProfile
from core.managers import TenantManager


class Notification(models.Model):
    """Notification for an employee about attendance reminders, alerts, etc."""
    class Type(models.TextChoices):
        REMINDER = 'REMINDER', 'Reminder'
        ALERT = 'ALERT', 'Alert'
        SUMMARY = 'SUMMARY', 'Summary'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    org = models.ForeignKey(Org, on_delete=models.CASCADE, related_name='notifications')
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='notifications'
    )
    employee = models.ForeignKey(
        EmployeeProfile,
        on_delete=models.CASCADE,
        related_name='notifications'
    )

    type = models.CharField(max_length=20, choices=Type.choices, default=Type.REMINDER)
    title = models.CharField(max_length=255)
    message = models.TextField()

    # Optional action link (e.g., '/app/clock')
    action_link = models.URLField(max_length=500, null=True, blank=True)
    action_label = models.CharField(max_length=100, null=True, blank=True)

    is_read = models.BooleanField(default=False)
    read_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    objects = TenantManager()
    all_objects = models.Manager()

    def mark_as_read(self):
        from django.utils import timezone
        if not self.is_read:
            self.is_read = True
            self.read_at = timezone.now()
            self.save(update_fields=['is_read', 'read_at'])

    def __str__(self):
        return f"{self.recipient.get_full_name()} - {self.title}"

    class Meta:
        db_table = 'notifications'
        indexes = [
            models.Index(fields=['recipient', 'is_read']),
            models.Index(fields=['employee', 'created_at']),
            models.Index(fields=['-created_at']),
        ]
        ordering = ['-created_at']


class NotificationPreference(models.Model):
    """Employee notification preferences."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    org = models.ForeignKey(Org, on_delete=models.CASCADE, related_name='notification_preferences')
    employee = models.OneToOneField(
        EmployeeProfile,
        on_delete=models.CASCADE,
        related_name='notification_preferences'
    )

    # In-app notifications
    enable_in_app = models.BooleanField(default=True)
    enable_missed_clock_in = models.BooleanField(default=True)
    enable_forgot_clock_out = models.BooleanField(default=True)
    enable_still_clocked_in = models.BooleanField(default=True)

    # Email notifications
    enable_email = models.BooleanField(default=False)
    email_missed_clock_in = models.BooleanField(default=True)
    email_forgot_clock_out = models.BooleanField(default=True)
    email_still_clocked_in = models.BooleanField(default=True)
    email_daily_summary = models.BooleanField(default=False)

    # Reminder times (local timezone)
    work_start_time = models.TimeField(default='08:00')  # Expected start time
    work_end_time = models.TimeField(default='17:00')    # Expected end time
    late_threshold = models.TimeField(default='09:00')   # Consider late after this

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = TenantManager()
    all_objects = models.Manager()

    def __str__(self):
        return f"Preferences for {self.employee.user.get_full_name()}"

    class Meta:
        db_table = 'notification_preferences'
