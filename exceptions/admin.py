from django.contrib import admin
from .models import ExceptionFlag


@admin.register(ExceptionFlag)
class ExceptionFlagAdmin(admin.ModelAdmin):
    list_display = ['employee', 'code', 'severity', 'entity_type', 'status', 'resolved_at']
    list_filter = ['org', 'severity', 'status', 'entity_type']
    search_fields = ['employee__user__email', 'employee__user__first_name', 'code', 'note']
    raw_id_fields = ['org', 'employee', 'manager', 'resolved_by']
    readonly_fields = ['resolved_at']
