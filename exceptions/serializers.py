from rest_framework import serializers
from drf_spectacular.utils import extend_schema_field
from .models import ExceptionFlag
from .codes import get_legacy_exception_code


class ExceptionFlagSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)
    manager_name = serializers.CharField(source='manager.user.get_full_name', read_only=True)
    resolved_by_name = serializers.CharField(source='resolved_by.user.get_full_name', read_only=True)
    code = serializers.SerializerMethodField()
    raw_code = serializers.CharField(source='code', read_only=True)

    @extend_schema_field(serializers.CharField())
    def get_code(self, obj):
        return get_legacy_exception_code(obj.code)

    class Meta:
        model = ExceptionFlag
        fields = [
            'id', 'org', 'employee', 'employee_name', 'manager', 'manager_name',
            'severity', 'code', 'raw_code', 'entity_type', 'entity_id', 'status',
            'note', 'resolved_by', 'resolved_by_name', 'resolved_at'
        ]
        read_only_fields = ['id', 'resolved_at']


class ExceptionResolveSerializer(serializers.Serializer):
    note = serializers.CharField(required=False, allow_null=True, allow_blank=True)
