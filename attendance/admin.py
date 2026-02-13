from django.contrib import admin
from .models import AttendanceEvent


@admin.register(AttendanceEvent)
class AttendanceEventAdmin(admin.ModelAdmin):
    list_display = ['employee', 'type', 'assignment', 'server_ts', 'status', 'device_id']
    list_filter = ['org', 'type', 'status', 'server_ts']
    search_fields = ['employee__user__email', 'employee__user__first_name', 'device_id']
    raw_id_fields = ['org', 'employee', 'assignment']
    readonly_fields = ['server_ts']
