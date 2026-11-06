from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema
from django.utils import timezone
from django.core.exceptions import ObjectDoesNotExist
from .models import Notification
from .serializers import (
    MarkAllReadResponseSerializer,
    MarkReadResponseSerializer,
    MarkReadSerializer,
    NotificationListResponseSerializer,
    NotificationPreferenceSerializer,
    NotificationSerializer,
    UnreadCountSerializer,
)
from .services import get_or_create_preferences


def get_employee_profile(user):
    """Safely get employee profile with error handling."""
    try:
        return user.employee_profile
    except ObjectDoesNotExist:
        return None


class NotificationListView(generics.GenericAPIView):
    """Get list of notifications for the current user."""
    permission_classes = [IsAuthenticated]
    serializer_class = NotificationSerializer

    @extend_schema(
        summary='Get notifications',
        description='Get list of notifications for the current user, most recent first',
        responses={200: NotificationListResponseSerializer},
    )
    def get(self, request):
        employee = get_employee_profile(request.user)
        if employee is None:
            return Response({'notifications': [], 'unread_count': 0})

        base_qs = Notification.objects.filter(
            recipient=request.user,
            employee=employee
        ).order_by('-created_at')

        unread_count = base_qs.filter(is_read=False).count()
        notifications = base_qs[:50]  # Last 50 notifications

        serializer = NotificationSerializer(notifications, many=True)
        return Response({
            'notifications': serializer.data,
            'unread_count': unread_count
        })


class UnreadCountView(generics.GenericAPIView):
    """Get count of unread notifications."""
    permission_classes = [IsAuthenticated]
    serializer_class = NotificationSerializer

    @extend_schema(
        summary='Get unread count',
        description='Get count of unread notifications for the current user',
        responses={200: UnreadCountSerializer},
    )
    def get(self, request):
        employee = get_employee_profile(request.user)
        if employee is None:
            return Response({'unread_count': 0})

        count = Notification.objects.filter(
            recipient=request.user,
            employee=employee,
            is_read=False
        ).count()

        return Response({'unread_count': count})


class MarkReadView(generics.GenericAPIView):
    """Mark a notification as read."""
    permission_classes = [IsAuthenticated]
    serializer_class = MarkReadSerializer

    @extend_schema(
        summary='Mark notification as read',
        description='Mark a specific notification as read',
        request=MarkReadSerializer,
        responses={200: MarkReadResponseSerializer},
    )
    def post(self, request):
        employee = get_employee_profile(request.user)
        if employee is None:
            return Response({'error': 'Employee profile not found'}, status=status.HTTP_404_NOT_FOUND)

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            notification = Notification.objects.get(
                id=serializer.validated_data['notification_id'],
                recipient=request.user,
                employee=employee
            )
            notification.mark_as_read()
            return Response({'status': 'marked as read'})
        except Notification.DoesNotExist:
            return Response(
                {'error': 'Notification not found'},
                status=status.HTTP_404_NOT_FOUND
            )


class MarkAllReadView(generics.GenericAPIView):
    """Mark all notifications as read."""
    permission_classes = [IsAuthenticated]
    serializer_class = NotificationSerializer

    @extend_schema(
        summary='Mark all as read',
        description='Mark all notifications for the current user as read',
        request=None,
        responses={200: MarkAllReadResponseSerializer},
    )
    def post(self, request):
        employee = get_employee_profile(request.user)
        if employee is None:
            return Response({'marked_count': 0})

        updated = Notification.objects.filter(
            recipient=request.user,
            employee=employee,
            is_read=False
        ).update(
            is_read=True,
            read_at=timezone.now()
        )

        return Response({'marked_count': updated})


class NotificationPreferencesView(generics.GenericAPIView):
    """Get or update notification preferences for the current user."""
    permission_classes = [IsAuthenticated]
    serializer_class = NotificationPreferenceSerializer

    @extend_schema(
        summary='Get notification preferences',
        description='Get notification preferences for the current user',
        responses={200: NotificationPreferenceSerializer},
    )
    def get(self, request):
        employee = get_employee_profile(request.user)
        if employee is None:
            return Response({'error': 'Employee profile not found'}, status=status.HTTP_404_NOT_FOUND)

        prefs = get_or_create_preferences(employee)
        serializer = NotificationPreferenceSerializer(prefs)
        return Response(serializer.data)

    @extend_schema(
        summary='Update notification preferences',
        description='Update notification preferences for the current user',
        request=NotificationPreferenceSerializer,
        responses={200: NotificationPreferenceSerializer},
    )
    def put(self, request):
        employee = get_employee_profile(request.user)
        if employee is None:
            return Response({'error': 'Employee profile not found'}, status=status.HTTP_404_NOT_FOUND)

        prefs = get_or_create_preferences(employee)
        serializer = NotificationPreferenceSerializer(prefs, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()

        return Response(serializer.data)
