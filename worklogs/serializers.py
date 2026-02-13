from rest_framework import serializers
from .models import WorkLogEntry
from core.models import Project, Task
from core.serializers import ProjectSerializer, TaskSerializer


class WorkLogEntrySerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)
    project_details = ProjectSerializer(source='project', read_only=True)
    task_details = TaskSerializer(source='task', read_only=True)

    class Meta:
        model = WorkLogEntry
        fields = [
            'id', 'org', 'employee', 'employee_name', 'assignment', 'date',
            'project', 'project_details', 'task', 'task_details',
            'minutes', 'note'
        ]
        read_only_fields = ['id']


class WorkLogEntryCreateSerializer(serializers.Serializer):
    assignment_id = serializers.UUIDField()
    date = serializers.DateField()
    project_id = serializers.UUIDField()
    task_id = serializers.UUIDField(required=False, allow_null=True)
    minutes = serializers.IntegerField(min_value=1, max_value=1440)
    note = serializers.CharField(required=False, allow_null=True, allow_blank=True)

    def validate_minutes(self, value):
        if value <= 0:
            raise serializers.ValidationError("Minutes must be greater than 0")
        if value > 24 * 60:
            raise serializers.ValidationError("Minutes cannot exceed 24 hours (1440 minutes)")
        return value


class WorkLogDaySerializer(serializers.Serializer):
    date = serializers.DateField()
    total_minutes = serializers.IntegerField()
    entries = WorkLogEntrySerializer(many=True)
