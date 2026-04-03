from django.contrib import admin
from django.contrib.admin import AdminSite
from .models import Org, LegalEntity, Department, User, EmployeeProfile, Client, Project, Task, ClientSite, Assignment


class SuperuserAdminSite(AdminSite):
    """
    Admin site that only allows superusers to access.

    Regular employees and staff users will receive a 403 Forbidden
    when attempting to access any admin page.
    """

    def has_permission(self, request):
        """
        Only superusers can access this admin site.

        Args:
            request: The HttpRequest object

        Returns:
            bool: True only if request.user is a superuser
        """
        return request.user.is_superuser


# Create custom admin instance
admin_site = SuperuserAdminSite(name='Superuser Admin')


# Admin classes
class OrgAdmin(admin.ModelAdmin):
    list_display = ['name', 'created_at', 'updated_at']
    search_fields = ['name']
    readonly_fields = ['created_at', 'updated_at']


class LegalEntityAdmin(admin.ModelAdmin):
    list_display = ['org', 'name', 'code', 'created_at', 'updated_at']
    list_filter = ['org']
    search_fields = ['name', 'code']
    raw_id_fields = ['org']
    readonly_fields = ['created_at', 'updated_at']


class DepartmentAdmin(admin.ModelAdmin):
    list_display = ['org', 'legal_entity', 'name']
    list_filter = ['org', 'legal_entity']
    search_fields = ['name']
    raw_id_fields = ['org', 'legal_entity']


class UserAdmin(admin.ModelAdmin):
    list_display = ['email', 'first_name', 'last_name', 'is_active', 'is_staff', 'date_joined']
    list_filter = ['is_active', 'is_staff', 'is_superuser']
    search_fields = ['email', 'first_name', 'last_name']
    readonly_fields = ['date_joined', 'last_login']


class EmployeeProfileAdmin(admin.ModelAdmin):
    list_display = ['user', 'org', 'role', 'primary_legal_entity', 'department', 'manager', 'is_active']
    list_filter = ['org', 'role', 'is_active']
    search_fields = ['user__email', 'user__first_name', 'user__last_name']
    raw_id_fields = ['org', 'user', 'primary_legal_entity', 'department', 'manager']
    readonly_fields = ['created_at', 'updated_at']


class ClientAdmin(admin.ModelAdmin):
    list_display = ['org', 'name']
    list_filter = ['org']
    search_fields = ['name']
    raw_id_fields = ['org']
    readonly_fields = ['created_at', 'updated_at']


class ProjectAdmin(admin.ModelAdmin):
    list_display = ['org', 'client', 'name']
    list_filter = ['org', 'client']
    search_fields = ['name']
    raw_id_fields = ['org', 'client']
    readonly_fields = ['created_at', 'updated_at']


class TaskAdmin(admin.ModelAdmin):
    list_display = ['org', 'project', 'name']
    list_filter = ['org', 'project']
    search_fields = ['name']
    raw_id_fields = ['org', 'project']


class ClientSiteAdmin(admin.ModelAdmin):
    list_display = ['org', 'client', 'name', 'lat', 'lng', 'radius_m']
    list_filter = ['org', 'client']
    search_fields = ['name']
    raw_id_fields = ['org', 'client']
    readonly_fields = ['created_at', 'updated_at']


class AssignmentAdmin(admin.ModelAdmin):
    list_display = ['org', 'employee', 'project', 'site', 'policy', 'is_active', 'start_date', 'end_date']
    list_filter = ['org', 'policy', 'is_active']
    search_fields = ['employee__user__email', 'employee__user__first_name', 'project__name']
    raw_id_fields = ['org', 'employee', 'legal_entity', 'client', 'project', 'site']
    readonly_fields = ['created_at', 'updated_at']


# Register with custom superuser-only admin site
admin_site.register(Org, OrgAdmin)
admin_site.register(LegalEntity, LegalEntityAdmin)
admin_site.register(Department, DepartmentAdmin)
admin_site.register(User, UserAdmin)
admin_site.register(EmployeeProfile, EmployeeProfileAdmin)
admin_site.register(Client, ClientAdmin)
admin_site.register(Project, ProjectAdmin)
admin_site.register(Task, TaskAdmin)
admin_site.register(ClientSite, ClientSiteAdmin)
admin_site.register(Assignment, AssignmentAdmin)
