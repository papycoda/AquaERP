"""Models for HR module."""
from django.db import models
import uuid
from core.models import EmployeeProfile, Org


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

    def __str__(self):
        return f"{self.employee_profile.user.email} - {self.status}"

    class Meta:
        db_table = 'user_provisioning'
        verbose_name = 'User Provisioning'
        verbose_name_plural = 'User Provisioning'
