from django.contrib import admin
from .models import Timesheet, TimesheetDay


@admin.register(Timesheet)
class TimesheetAdmin(admin.ModelAdmin):
    list_display = ['employee', 'week_start', 'status', 'total_attendance_minutes', 'total_worklog_minutes', 'submitted_at', 'approved_at']
    list_filter = ['org', 'status', 'week_start']
    search_fields = ['employee__user__email', 'employee__user__first_name']
    raw_id_fields = ['org', 'employee', 'approved_by']
    readonly_fields = ['submitted_at', 'approved_at', 'locked_at']


@admin.register(TimesheetDay)
class TimesheetDayAdmin(admin.ModelAdmin):
    list_display = ['timesheet', 'date', 'attendance_minutes', 'break_minutes', 'worklog_minutes', 'flags_count']
    list_filter = ['date']
    raw_id_fields = ['org', 'timesheet']
