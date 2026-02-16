from django.contrib import admin
from .models import Holiday


@admin.register(Holiday)
class HolidayAdmin(admin.ModelAdmin):
    list_display = ['org', 'legal_entity', 'date', 'name', 'country_code', 'source', 'is_public', 'is_override']
    list_filter = ['org', 'legal_entity', 'date', 'country_code', 'source', 'is_public', 'is_override']
    search_fields = ['name']
    raw_id_fields = ['org', 'legal_entity']
