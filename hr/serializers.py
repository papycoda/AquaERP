"""Serializers for HR module."""
from rest_framework import serializers
from decimal import Decimal
from django.db.models import Sum, Q
from core.models import EmployeeProfile
from core.serializers import EmployeeProfileSerializer, UserSerializer
from leave.models import LeaveType, LeaveBalance, LeaveRequest
from leave.serializers import LeaveTypeSerializer, LeaveBalanceSerializer


class HRPeopleSerializer(serializers.ModelSerializer):
    """Extended serializer for HR people directory with additional fields."""
    id = serializers.UUIDField(source='user.id', read_only=True)
    user_id = serializers.UUIDField(source='user.id', read_only=True)
    first_name = serializers.CharField(source='user.first_name')
    last_name = serializers.CharField(source='user.last_name')
    email = serializers.EmailField(source='user.email')
    employee_id = serializers.SerializerMethodField()
    full_name = serializers.CharField(source='user.get_full_name', read_only=True)
    department_name = serializers.CharField(source='department.name', read_only=True, allow_null=True)
    legal_entity_name = serializers.CharField(source='primary_legal_entity.name', read_only=True)
    manager_name = serializers.CharField(source='manager.user.get_full_name', read_only=True, allow_null=True)
    manager_id = serializers.UUIDField(source='manager.id', read_only=True, allow_null=True)
    avatar_url = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()

    class Meta:
        model = EmployeeProfile
        fields = [
            'id', 'user_id', 'first_name', 'last_name', 'email', 'full_name',
            'employee_id', 'department', 'department_name', 'primary_legal_entity',
            'legal_entity_name', 'manager', 'manager_id', 'manager_name', 'role',
            'is_active', 'status', 'avatar_url', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']

    def get_employee_id(self, obj):
        """Generate employee ID from ID or use a custom field."""
        return str(obj.id)[:8].upper()

    def get_avatar_url(self, obj):
        """Return avatar URL (placeholder for future implementation)."""
        return None

    def get_status(self, obj):
        """Return employment status based on is_active."""
        return 'ACTIVE' if obj.is_active else 'INACTIVE'


class HRPeopleUpdateSerializer(serializers.ModelSerializer):
    """Serializer for updating employee profile via HR."""
    first_name = serializers.CharField(source='user.first_name', required=False)
    last_name = serializers.CharField(source='user.last_name', required=False)
    email = serializers.EmailField(source='user.email', required=False)

    class Meta:
        model = EmployeeProfile
        fields = [
            'first_name', 'last_name', 'email', 'department', 'manager',
            'role', 'is_active'
        ]

    def update(self, instance, validated_data):
        """Handle nested user update."""
        user_data = validated_data.pop('user', {})
        user = instance.user

        # Update user fields
        if 'first_name' in user_data:
            user.first_name = user_data['first_name']
        if 'last_name' in user_data:
            user.last_name = user_data['last_name']
        if 'email' in user_data:
            user.email = user_data['email']
        user.save()

        # Update employee fields
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        return instance


class HRLeaveTypeSerializer(LeaveTypeSerializer):
    """Extended serializer for HR leave type management."""
    code = serializers.CharField(required=False, allow_null=True)
    description = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    requires_approval = serializers.BooleanField(default=True)
    paid = serializers.BooleanField(default=True)
    max_days_per_year = serializers.IntegerField(default=0)
    active = serializers.BooleanField(default=True)

    class Meta(LeaveTypeSerializer.Meta):
        fields = [
            'id', 'org', 'name', 'code', 'description', 'default_allowance_days',
            'requires_approval', 'paid', 'max_days_per_year', 'active'
        ]
        read_only_fields = ['id', 'org']

    def create(self, validated_data):
        """Create a new leave type for the organization."""
        validated_data['org'] = self.context['request'].user.employee_profile.org
        return super().create(validated_data)


class HRLeaveBalanceSerializer(LeaveBalanceSerializer):
    """Extended serializer for HR leave balance management."""
    available = serializers.SerializerMethodField()
    used = serializers.SerializerMethodField()
    pending = serializers.SerializerMethodField()
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)
    leave_type_name = serializers.CharField(source='leave_type.name', read_only=True)
    leave_type_code = serializers.SerializerMethodField()

    class Meta(LeaveBalanceSerializer.Meta):
        fields = [
            'id', 'org', 'employee', 'employee_name', 'leave_type', 'leave_type_name',
            'leave_type_code', 'year', 'balance_days', 'available', 'used', 'pending'
        ]

    def get_leave_type_code(self, obj):
        """Generate a code from the leave type name."""
        return obj.leave_type.name.upper().replace(' ', '_')[:10]

    def get_available(self, obj):
        """Calculate available balance."""
        return max(Decimal('0'), obj.balance_days - self.get_used(obj) - self.get_pending(obj))

    def get_used(self, obj):
        """Calculate used days from approved leave requests."""
        used = LeaveRequest.objects.filter(
            employee=obj.employee,
            leave_type=obj.leave_type,
            start_date__year=obj.year,
            status=LeaveRequest.Status.APPROVED
        ).aggregate(total=Sum('working_days'))['total'] or Decimal('0')
        return used

    def get_pending(self, obj):
        """Calculate pending days from pending leave requests."""
        pending = LeaveRequest.objects.filter(
            employee=obj.employee,
            leave_type=obj.leave_type,
            start_date__year=obj.year,
            status=LeaveRequest.Status.PENDING
        ).aggregate(total=Sum('working_days'))['total'] or Decimal('0')
        return pending


# Alias for HRLeaveBalanceSerializer for consistency in views
HRLeaveBalanceDetailSerializer = HRLeaveBalanceSerializer


class HRLeaveBalanceAdjustSerializer(serializers.Serializer):
    """Serializer for adjusting leave balance."""
    amount = serializers.DecimalField(
        max_digits=5,
        decimal_places=2,
        required=True,
        help_text="Amount to adjust (positive to add, negative to subtract)"
    )
    reason = serializers.CharField(
        required=True,
        max_length=500,
        help_text="Reason for the adjustment"
    )
    effective_date = serializers.DateField(
        required=False,
        allow_null=True,
        help_text="Effective date for the adjustment (defaults to today)"
    )
