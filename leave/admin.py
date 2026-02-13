from django.contrib import admin
from .models import LeaveType, LeaveBalance, LeaveRequest


@admin.register(LeaveType)
class LeaveTypeAdmin(admin.ModelAdmin):
    list_display = ['org', 'name', 'default_allowance_days']
    list_filter = ['org']
    search_fields = ['name']
    raw_id_fields = ['org']


@admin.register(LeaveBalance)
class LeaveBalanceAdmin(admin.ModelAdmin):
    list_display = ['employee', 'leave_type', 'year', 'balance_days']
    list_filter = ['org', 'year', 'leave_type']
    search_fields = ['employee__user__email', 'employee__user__first_name']
    raw_id_fields = ['org', 'employee', 'leave_type']


@admin.register(LeaveRequest)
class LeaveRequestAdmin(admin.ModelAdmin):
    list_display = ['employee', 'leave_type', 'start_date', 'end_date', 'working_days', 'status', 'decided_at']
    list_filter = ['org', 'status', 'start_date', 'decided_at']
    search_fields = ['employee__user__email', 'employee__user__first_name']
    raw_id_fields = ['org', 'employee', 'leave_type', 'approver']
    readonly_fields = ['decided_at']
