import uuid
from django.db import models
from core.models import Org, EmployeeProfile


class Timesheet(models.Model):
    """Weekly timesheet for an employee."""
    class Status(models.TextChoices):
        DRAFT = 'DRAFT', 'Draft'
        SUBMITTED = 'SUBMITTED', 'Submitted'
        APPROVED = 'APPROVED', 'Approved'
        REJECTED = 'REJECTED', 'Rejected'

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    org = models.ForeignKey(Org, on_delete=models.CASCADE, related_name='timesheets')
    employee = models.ForeignKey(EmployeeProfile, on_delete=models.CASCADE, related_name='timesheets')

    week_start = models.DateField()  # Monday of the week

    status = models.CharField(max_length=20, choices=Status.choices, default=Status.DRAFT)
    submitted_at = models.DateTimeField(null=True, blank=True)
    approved_at = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey(
        EmployeeProfile,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='approved_timesheets'
    )
    rejection_reason = models.TextField(null=True, blank=True)
    locked_at = models.DateTimeField(null=True, blank=True)

    # Totals
    total_attendance_minutes = models.IntegerField(default=0)
    total_worklog_minutes = models.IntegerField(default=0)
    expected_minutes = models.IntegerField(default=0)
    extra_minutes = models.IntegerField(default=0)

    def __str__(self):
        return f"{self.employee.user.get_full_name()} - Week of {self.week_start} ({self.status})"

    class Meta:
        db_table = 'timesheets'
        unique_together = [['employee', 'week_start']]
        indexes = [
            models.Index(fields=['status', 'week_start']),
        ]


class TimesheetDay(models.Model):
    """Daily breakdown within a timesheet (optional for MVP)."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    org = models.ForeignKey(Org, on_delete=models.CASCADE, related_name='timesheet_days')
    timesheet = models.ForeignKey(Timesheet, on_delete=models.CASCADE, related_name='days')

    date = models.DateField()
    attendance_minutes = models.IntegerField(default=0)
    break_minutes = models.IntegerField(default=0)
    worklog_minutes = models.IntegerField(default=0)
    flags_count = models.IntegerField(default=0)

    def __str__(self):
        return f"{self.timesheet} - {self.date}"

    class Meta:
        db_table = 'timesheet_days'
        unique_together = [['timesheet', 'date']]
