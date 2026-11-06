from rest_framework import serializers
from drf_spectacular.utils import extend_schema_field
from decimal import Decimal
from django.db.models import Sum
from .models import LeaveType, LeaveBalance, LeaveRequest


class LeaveTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = LeaveType
        fields = ['id', 'org', 'name', 'default_allowance_days']
        read_only_fields = ['id']


class LeaveBalanceSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)
    leave_type_name = serializers.CharField(source='leave_type.name', read_only=True)
    used_days = serializers.SerializerMethodField()
    pending_days = serializers.SerializerMethodField()

    class Meta:
        model = LeaveBalance
        fields = [
            'id', 'org', 'employee', 'employee_name', 'leave_type',
            'leave_type_name', 'year', 'balance_days', 'used_days', 'pending_days'
        ]
        read_only_fields = ['id']

    @extend_schema_field(serializers.FloatField())
    def get_used_days(self, obj):
        """Calculate used days from approved leave requests."""
        used = getattr(obj, 'used_days_total', None)
        if used is None:
            used = LeaveRequest.objects.filter(
                employee=obj.employee,
                leave_type=obj.leave_type,
                start_date__year=obj.year,
                status=LeaveRequest.Status.APPROVED
            ).aggregate(total=Sum('working_days'))['total'] or Decimal('0')
        return float(used)

    @extend_schema_field(serializers.FloatField())
    def get_pending_days(self, obj):
        """Calculate pending days from pending leave requests."""
        pending = getattr(obj, 'pending_days_total', None)
        if pending is None:
            pending = LeaveRequest.objects.filter(
                employee=obj.employee,
                leave_type=obj.leave_type,
                start_date__year=obj.year,
                status=LeaveRequest.Status.PENDING
            ).aggregate(total=Sum('working_days'))['total'] or Decimal('0')
        return float(pending)


class LeaveRequestSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)
    leave_type_name = serializers.CharField(source='leave_type.name', read_only=True)
    approver_name = serializers.CharField(source='approver.user.get_full_name', read_only=True)

    class Meta:
        model = LeaveRequest
        fields = [
            'id', 'org', 'employee', 'employee_name', 'leave_type',
            'leave_type_name', 'start_date', 'end_date', 'working_days',
            'status', 'approver', 'approver_name', 'reason', 'decided_at',
            'rejection_reason'
        ]
        read_only_fields = ['id', 'working_days', 'decided_at']


class LeaveRequestCreateSerializer(serializers.Serializer):
    leave_type_id = serializers.UUIDField()
    start_date = serializers.DateField()
    end_date = serializers.DateField()
    reason = serializers.CharField(required=False, allow_null=True, allow_blank=True)

    def validate(self, attrs):
        if attrs['start_date'] > attrs['end_date']:
            raise serializers.ValidationError("End date must be after start date")
        return attrs


class LeaveRequestRejectSerializer(serializers.Serializer):
    rejection_reason = serializers.CharField(required=True)
