from django.urls import path
from . import views

urlpatterns = [
    path('', views.NotificationListView.as_view(), name='notifications_list'),
    path('unread-count/', views.UnreadCountView.as_view(), name='notifications_unread_count'),
    path('mark-read/', views.MarkReadView.as_view(), name='notifications_mark_read'),
    path('mark-all-read/', views.MarkAllReadView.as_view(), name='notifications_mark_all_read'),
    path('preferences/', views.NotificationPreferencesView.as_view(), name='notifications_preferences'),
]
