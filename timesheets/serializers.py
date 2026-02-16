from rest_framework import serializers
from .models import Timesheet, TimesheetDay


class TimesheetDaySerializer(serializers.ModelSerializer):
    class Meta:
        model = TimesheetDay
        fields = [
            'id', 'date', 'attendance_minutes', 'break_minutes',
            'worklog_minutes', 'flags_count'
        ]


class TimesheetSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)
    approved_by_name = serializers.CharField(source='approved_by.user.get_full_name', read_only=True)
    days = TimesheetDaySerializer(many=True, read_only=True)
    week_end = serializers.SerializerMethodField()

    class Meta:
        model = Timesheet
        fields = [
            'id', 'org', 'employee', 'employee_name', 'week_start', 'week_end', 'status',
            'submitted_at', 'approved_at', 'approved_by', 'approved_by_name',
            'rejection_reason', 'locked_at', 'total_attendance_minutes',
            'total_worklog_minutes', 'expected_minutes', 'extra_minutes', 'days'
        ]
        read_only_fields = ['id', 'submitted_at', 'approved_at', 'locked_at']

    def get_week_end(self, obj):
        from datetime import timedelta
        return obj.week_start + timedelta(days=6)


class TimesheetSubmitSerializer(serializers.Serializer):
    pass  # No additional fields needed for submit


class TimesheetApproveSerializer(serializers.Serializer):
    pass  # No additional fields needed for approve


class TimesheetRejectSerializer(serializers.Serializer):
    rejection_reason = serializers.CharField(required=True)
