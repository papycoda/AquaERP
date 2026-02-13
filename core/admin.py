from django.contrib import admin
from .models import Org, LegalEntity, Department, User, EmployeeProfile, Client, Project, Task, ClientSite, Assignment


@admin.register(Org)
class OrgAdmin(admin.ModelAdmin):
    list_display = ['name', 'created_at', 'updated_at']
    search_fields = ['name']
    readonly_fields = ['created_at', 'updated_at']


@admin.register(LegalEntity)
class LegalEntityAdmin(admin.ModelAdmin):
    list_display = ['org', 'name', 'code', 'created_at', 'updated_at']
    list_filter = ['org']
    search_fields = ['name', 'code']
    raw_id_fields = ['org']
    readonly_fields = ['created_at', 'updated_at']


@admin.register(Department)
class DepartmentAdmin(admin.ModelAdmin):
    list_display = ['org', 'legal_entity', 'name']
    list_filter = ['org', 'legal_entity']
    search_fields = ['name']
    raw_id_fields = ['org', 'legal_entity']


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = ['email', 'first_name', 'last_name', 'is_active', 'is_staff', 'date_joined']
    list_filter = ['is_active', 'is_staff', 'is_superuser']
    search_fields = ['email', 'first_name', 'last_name']
    readonly_fields = ['date_joined', 'last_login']


@admin.register(EmployeeProfile)
class EmployeeProfileAdmin(admin.ModelAdmin):
    list_display = ['user', 'org', 'role', 'primary_legal_entity', 'department', 'manager', 'is_active']
    list_filter = ['org', 'role', 'is_active']
    search_fields = ['user__email', 'user__first_name', 'user__last_name']
    raw_id_fields = ['org', 'user', 'primary_legal_entity', 'department', 'manager']
    readonly_fields = ['created_at', 'updated_at']


@admin.register(Client)
class ClientAdmin(admin.ModelAdmin):
    list_display = ['org', 'name']
    list_filter = ['org']
    search_fields = ['name']
    raw_id_fields = ['org']
    readonly_fields = ['created_at', 'updated_at']


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ['org', 'client', 'name']
    list_filter = ['org', 'client']
    search_fields = ['name']
    raw_id_fields = ['org', 'client']
    readonly_fields = ['created_at', 'updated_at']


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ['org', 'project', 'name']
    list_filter = ['org', 'project']
    search_fields = ['name']
    raw_id_fields = ['org', 'project']


@admin.register(ClientSite)
class ClientSiteAdmin(admin.ModelAdmin):
    list_display = ['org', 'client', 'name', 'lat', 'lng', 'radius_m']
    list_filter = ['org', 'client']
    search_fields = ['name']
    raw_id_fields = ['org', 'client']
    readonly_fields = ['created_at', 'updated_at']


@admin.register(Assignment)
class AssignmentAdmin(admin.ModelAdmin):
    list_display = ['org', 'employee', 'project', 'site', 'policy', 'is_active', 'start_date', 'end_date']
    list_filter = ['org', 'policy', 'is_active']
    search_fields = ['employee__user__email', 'employee__user__first_name', 'project__name']
    raw_id_fields = ['org', 'employee', 'legal_entity', 'client', 'project', 'site']
    readonly_fields = ['created_at', 'updated_at']
