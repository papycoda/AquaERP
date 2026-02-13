from rest_framework import serializers
from .models import ExceptionFlag
from core.serializers import EmployeeProfileSerializer


class ExceptionFlagSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)
    manager_name = serializers.CharField(source='manager.user.get_full_name', read_only=True)
    resolved_by_name = serializers.CharField(source='resolved_by.user.get_full_name', read_only=True)

    class Meta:
        model = ExceptionFlag
        fields = [
            'id', 'org', 'employee', 'employee_name', 'manager', 'manager_name',
            'severity', 'code', 'entity_type', 'entity_id', 'status',
            'note', 'resolved_by', 'resolved_by_name', 'resolved_at'
        ]
        read_only_fields = ['id', 'resolved_at']


class ExceptionResolveSerializer(serializers.Serializer):
    note = serializers.CharField(required=False, allow_null=True, allow_blank=True)
