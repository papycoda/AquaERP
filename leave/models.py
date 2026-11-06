import uuid
from django.db import models
from core.models import Org, EmployeeProfile
from core.managers import TenantManager


class LeaveType(models.Model):
    """Type of leave (annual, sick, etc.)."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    org = models.ForeignKey(Org, on_delete=models.CASCADE, related_name='leave_types')
    name = models.CharField(max_length=100)
    default_allowance_days = models.IntegerField()

    objects = TenantManager()
    all_objects = models.Manager()

    def __str__(self):
        return self.name

    class Meta:
        db_table = 'leave_types'


class LeaveBalance(models.Model):
    """Leave balance for an employee by type and year."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    org = models.ForeignKey(Org, on_delete=models.CASCADE, related_name='leave_balances')
    employee = models.ForeignKey(EmployeeProfile, on_delete=models.CASCADE, related_name='leave_balances')
    leave_type = models.ForeignKey(LeaveType, on_delete=models.CASCADE, related_name='balances')
    year = models.IntegerField()
    balance_days = models.DecimalField(max_digits=5, decimal_places=2)

    objects = TenantManager()
    all_objects = models.Manager()

    def __str__(self):
        return f"{self.employee.user.get_full_name()} - {self.leave_type.name} ({self.year}): {self.balance_days} days"

    class Meta:
        db_table = 'leave_balances'
        unique_together = [['employee', 'leave_type', 'year']]


class LeaveRequest(models.Model):
    """Leave request by an employee."""
    class Status(models.TextChoices):
        PENDING = 'PENDING', 'Pending'
        APPROVED = 'APPROVED', 'Approved'
        REJECTED = 'REJECTED', 'Rejected'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    org = models.ForeignKey(Org, on_delete=models.CASCADE, related_name='leave_requests')
    employee = models.ForeignKey(EmployeeProfile, on_delete=models.CASCADE, related_name='leave_requests')
    leave_type = models.ForeignKey(LeaveType, on_delete=models.CASCADE, related_name='leave_requests')

    start_date = models.DateField()
    end_date = models.DateField()
    working_days = models.DecimalField(max_digits=5, decimal_places=2)

    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    approver = models.ForeignKey(EmployeeProfile, on_delete=models.SET_NULL, null=True, blank=True, related_name='leave_approvals')

    reason = models.TextField(null=True, blank=True)
    decided_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(null=True, blank=True)

    objects = TenantManager()
    all_objects = models.Manager()

    def __str__(self):
        return f"{self.employee.user.get_full_name()} - {self.start_date} to {self.end_date} ({self.status})"

    class Meta:
        db_table = 'leave_requests'
