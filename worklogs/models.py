import uuid
from django.db import models
from core.models import Org, EmployeeProfile, Assignment, Project, Task


class WorkLogEntry(models.Model):
    """Manual work log entry by an employee."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    org = models.ForeignKey(Org, on_delete=models.CASCADE, related_name='worklog_entries')
    employee = models.ForeignKey(EmployeeProfile, on_delete=models.CASCADE, related_name='worklog_entries')
    assignment = models.ForeignKey(Assignment, on_delete=models.CASCADE, related_name='worklog_entries')

    date = models.DateField()
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='worklog_entries')
    task = models.ForeignKey(Task, on_delete=models.SET_NULL, null=True, blank=True, related_name='worklog_entries')

    minutes = models.IntegerField()
    note = models.TextField(null=True, blank=True)

    def __str__(self):
        return f"{self.employee.user.get_full_name()} - {self.date} - {self.minutes}min"

    class Meta:
        db_table = 'worklog_entries'
        indexes = [
            models.Index(fields=['employee', 'date']),
        ]
