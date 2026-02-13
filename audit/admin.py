from django.contrib import admin
from .models import AuditLog


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ['actor', 'action', 'entity_type', 'entity_id', 'created_at']
    list_filter = ['org', 'action', 'entity_type', 'created_at']
    search_fields = ['actor__user__email', 'actor__user__first_name', 'action']
    raw_id_fields = ['org', 'actor']
    readonly_fields = ['created_at']
