"""Models for HR module."""
from django.db import models
from django.conf import settings
import uuid
from core.models import EmployeeProfile, Org
from core.managers import TenantManager


class WeeklyFlight(models.Model):
    """
    Weekly flight bookings for employees.
    Tracks flight costs by employee for weekly HR reporting.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    org = models.ForeignKey(Org, on_delete=models.CASCADE, related_name='weekly_flights')
    week_start = models.DateField(help_text="Start date of the week (Monday)")
    employee = models.ForeignKey(
        EmployeeProfile,
        on_delete=models.CASCADE,
        related_name='weekly_flights'
    )
    employee_name = models.CharField(max_length=255, help_text="Cached employee name for reporting")
    destination = models.CharField(max_length=255, help_text="Flight destination")
    cost = models.DecimalField(max_digits=10, decimal_places=2, help_text="Flight cost in Naira")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = TenantManager()
    all_objects = models.Manager()

    class Meta:
        db_table = 'weekly_flights'
        unique_together = [['org', 'week_start', 'employee', 'destination']]
        verbose_name = 'Weekly Flight'
        verbose_name_plural = 'Weekly Flights'

    def __str__(self):
        return f"{self.employee_name} - {self.destination} ({self.week_start})"


class UserProvisioning(models.Model):
    """
    User provisioning request for HR/IT collaborative user creation.

    When IT creates a user, the request goes to PENDING_HR status.
    When HR creates a user, the request goes directly to ACTIVE status.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    org = models.ForeignKey(Org, on_delete=models.CASCADE, related_name='user_provisioning')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Status(models.TextChoices):
        PENDING_HR = 'PENDING_HR', 'Pending HR Approval'
        ACTIVE = 'ACTIVE', 'Active'
        REJECTED = 'REJECTED', 'Rejected'

    requested_by = models.ForeignKey(
        EmployeeProfile,
        on_delete=models.CASCADE,
        related_name='provisioning_requests'
    )
    employee_profile = models.OneToOneField(
        EmployeeProfile,
        on_delete=models.CASCADE,
        related_name='provisioning'
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PENDING_HR
    )
    approved_by = models.ForeignKey(
        EmployeeProfile,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='approved_provisionings'
    )
    notes = models.TextField(blank=True)
    approved_at = models.DateTimeField(null=True, blank=True)

    objects = TenantManager()
    all_objects = models.Manager()

    def __str__(self):
        return f"{self.employee_profile.user.email} - {self.status}"

    class Meta:
        db_table = 'user_provisioning'
        verbose_name = 'User Provisioning'
        verbose_name_plural = 'User Provisioning'


class UserInviteToken(models.Model):
    """One-time token used for password setup invite flow."""

    class Purpose(models.TextChoices):
        SET_PASSWORD = 'SET_PASSWORD', 'Set Password'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='invite_tokens'
    )
    created_by = models.ForeignKey(
        EmployeeProfile,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_invite_tokens'
    )
    purpose = models.CharField(max_length=30, choices=Purpose.choices, default=Purpose.SET_PASSWORD)
    token_hash = models.CharField(max_length=64, unique=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'user_invite_tokens'
        verbose_name = 'User Invite Token'
        verbose_name_plural = 'User Invite Tokens'
        indexes = [
            models.Index(fields=['user', 'purpose'], name='user_invite_user_id_df4e8f_idx'),
            models.Index(fields=['expires_at'], name='user_invite_expires_66da62_idx'),
            models.Index(fields=['used_at'], name='user_invite_used_at_c3d2e1_idx'),
        ]
