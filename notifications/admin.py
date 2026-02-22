from django.contrib import admin
from .models import Notification, NotificationPreference


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ['recipient', 'employee', 'title', 'type', 'is_read', 'created_at']
    list_filter = ['type', 'is_read', 'created_at']
    search_fields = ['recipient__email', 'recipient__first_name', 'recipient__last_name', 'title', 'message']
    readonly_fields = ['created_at', 'read_at']
    date_hierarchy = 'created_at'


@admin.register(NotificationPreference)
class NotificationPreferenceAdmin(admin.ModelAdmin):
    list_display = ['employee', 'enable_in_app', 'enable_email', 'work_start_time', 'work_end_time']
    list_filter = ['enable_in_app', 'enable_email']
    search_fields = ['employee__user__email', 'employee__user__first_name', 'employee__user__last_name']
