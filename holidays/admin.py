from django.contrib import admin
from .models import Holiday


@admin.register(Holiday)
class HolidayAdmin(admin.ModelAdmin):
    list_display = ['org', 'date', 'name', 'country_code', 'source', 'is_public', 'is_override']
    list_filter = ['org', 'date', 'country_code', 'source', 'is_public', 'is_override']
    search_fields = ['name']
    raw_id_fields = ['org']
