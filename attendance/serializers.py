from rest_framework import serializers
from .models import AttendanceEvent
from core.models import Assignment
from core.serializers import AssignmentSerializer


class AttendanceEventSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)
    assignment_details = AssignmentSerializer(source='assignment', read_only=True)

    class Meta:
        model = AttendanceEvent
        fields = [
            'id', 'org', 'employee', 'employee_name', 'assignment', 'assignment_details',
            'type', 'server_ts', 'client_ts', 'lat', 'lng', 'accuracy_m',
            'device_id', 'ip', 'user_agent', 'status'
        ]
        read_only_fields = ['id', 'server_ts']


class AttendanceEventCreateSerializer(serializers.Serializer):
    assignment_id = serializers.UUIDField(error_messages={'required': 'assignment required'})
    type = serializers.ChoiceField(choices=AttendanceEvent.Type.choices)
    client_ts = serializers.DateTimeField(required=False, allow_null=True)
    lat = serializers.DecimalField(max_digits=10, decimal_places=7, required=False, allow_null=True)
    lng = serializers.DecimalField(max_digits=10, decimal_places=7, required=False, allow_null=True)
    accuracy_m = serializers.IntegerField(required=False, allow_null=True)
    device_id = serializers.CharField(max_length=64)
    ip = serializers.CharField(max_length=45, required=False, allow_null=True)
    user_agent = serializers.CharField(required=False, allow_null=True)
    work_note = serializers.CharField(required=False, allow_null=True, allow_blank=True)


class AttendanceDaySerializer(serializers.Serializer):
    date = serializers.DateField()
    minutes_worked = serializers.IntegerField()
    minutes_break = serializers.IntegerField()
    extra_minutes = serializers.IntegerField(required=False)
    last_event_type = serializers.CharField(required=False, allow_null=True)
    last_event_time = serializers.CharField(required=False, allow_null=True)
    events = AttendanceEventSerializer(many=True, required=False)
    flags = serializers.ListField(child=serializers.CharField())
    status = serializers.CharField()


class AttendanceWeekSerializer(serializers.Serializer):
    week_start = serializers.DateField()
    days = AttendanceDaySerializer(many=True)
