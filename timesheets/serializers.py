from datetime import timedelta

from rest_framework import serializers
from drf_spectacular.utils import extend_schema_field

from .models import Timesheet
from .services import compute_daily_breakdown


class TimesheetDailyBreakdownSerializer(serializers.Serializer):
    date = serializers.DateField()
    attendance_minutes = serializers.IntegerField()
    break_minutes = serializers.IntegerField()
    flags_count = serializers.IntegerField()


class TimesheetListSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)
    approved_by_name = serializers.CharField(source='approved_by.user.get_full_name', read_only=True)
    week_end = serializers.SerializerMethodField()

    class Meta:
        model = Timesheet
        fields = [
            'id',
            'org',
            'employee',
            'employee_name',
            'week_start',
            'week_end',
            'status',
            'submitted_at',
            'approved_at',
            'approved_by',
            'approved_by_name',
            'rejection_reason',
            'locked_at',
            'total_attendance_minutes',
            'expected_minutes',
            'extra_minutes',
        ]
        read_only_fields = ['id', 'submitted_at', 'approved_at', 'locked_at']

    @extend_schema_field(serializers.DateField())
    def get_week_end(self, obj):
        return obj.week_start + timedelta(days=6)


class TimesheetDetailSerializer(TimesheetListSerializer):
    daily_breakdown = serializers.SerializerMethodField()

    class Meta(TimesheetListSerializer.Meta):
        fields = TimesheetListSerializer.Meta.fields + ['daily_breakdown']

    @extend_schema_field(TimesheetDailyBreakdownSerializer(many=True))
    def get_daily_breakdown(self, obj):
        return TimesheetDailyBreakdownSerializer(compute_daily_breakdown(obj), many=True).data


class TimesheetSubmitSerializer(serializers.Serializer):
    pass


class TimesheetApproveSerializer(serializers.Serializer):
    pass


class TimesheetRejectSerializer(serializers.Serializer):
    rejection_reason = serializers.CharField(required=True)
