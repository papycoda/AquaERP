from rest_framework import serializers
from .models import Notification, NotificationPreference


class NotificationSerializer(serializers.ModelSerializer):
    recipient_name = serializers.CharField(source='recipient.get_full_name', read_only=True)
    recipient_email = serializers.EmailField(source='recipient.email', read_only=True)

    class Meta:
        model = Notification
        fields = [
            'id', 'type', 'title', 'message', 'action_link', 'action_label',
            'is_read', 'read_at', 'created_at', 'recipient_name', 'recipient_email'
        ]


class NotificationPreferenceSerializer(serializers.ModelSerializer):
    employee_name = serializers.CharField(source='employee.user.get_full_name', read_only=True)
    employee_email = serializers.EmailField(source='employee.user.email', read_only=True)

    class Meta:
        model = NotificationPreference
        fields = [
            'id', 'employee', 'employee_name', 'employee_email',
            'enable_in_app', 'enable_missed_clock_in', 'enable_forgot_clock_out', 'enable_still_clocked_in',
            'enable_email', 'email_missed_clock_in', 'email_forgot_clock_out',
            'email_still_clocked_in', 'email_daily_summary',
            'work_start_time', 'work_end_time', 'late_threshold'
        ]
        read_only_fields = ['id', 'employee', 'employee_name', 'employee_email']


class MarkReadSerializer(serializers.Serializer):
    notification_id = serializers.UUIDField()


class NotificationListResponseSerializer(serializers.Serializer):
    notifications = NotificationSerializer(many=True)
    unread_count = serializers.IntegerField()


class UnreadCountSerializer(serializers.Serializer):
    unread_count = serializers.IntegerField()


class MarkReadResponseSerializer(serializers.Serializer):
    status = serializers.CharField()


class MarkAllReadResponseSerializer(serializers.Serializer):
    marked_count = serializers.IntegerField()
