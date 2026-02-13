from django.contrib import admin
from .models import WorkLogEntry


@admin.register(WorkLogEntry)
class WorkLogEntryAdmin(admin.ModelAdmin):
    list_display = ['employee', 'date', 'project', 'task', 'minutes']
    list_filter = ['org', 'date', 'project']
    search_fields = ['employee__user__email', 'employee__user__first_name', 'project__name']
    raw_id_fields = ['org', 'employee', 'assignment', 'project', 'task']
