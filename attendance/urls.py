from django.urls import path
from . import views

urlpatterns = [
    path('events/', views.AttendanceEventCreateView.as_view(), name='attendance_create'),
    path('day/', views.AttendanceDayView.as_view(), name='attendance_day'),
    path('week/', views.AttendanceWeekView.as_view(), name='attendance_week'),
]
