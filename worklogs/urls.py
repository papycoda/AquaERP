from django.urls import path
from . import views

urlpatterns = [
    path('', views.WorkLogEntryCreateView.as_view(), name='worklog_create'),
    path('week/', views.WorkLogWeekListView.as_view(), name='worklog_week'),
]
