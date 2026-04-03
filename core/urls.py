from django.urls import path, include
from rest_framework.routers import DefaultRouter
from . import views

router = DefaultRouter()

# Auth endpoints
urlpatterns = [
    path('auth/login/', views.AuthLoginView.as_view(), name='auth_login'),
    path('auth/set-password/', views.AuthSetPasswordView.as_view(), name='auth_set_password'),
    path('auth/logout/', views.AuthLogoutView.as_view(), name='auth_logout'),
    path('auth/me/', views.CurrentUserView.as_view(), name='auth_me'),
    path('me/', views.CurrentUserView.as_view(), name='current_user'),

    # Context endpoints
    path('assignments/active/', views.ActiveAssignmentListView.as_view(), name='active_assignments'),
    path('clients/', views.ClientListView.as_view(), name='clients_list'),
    path('clients/<uuid:id>/', views.ClientDetailView.as_view(), name='clients_detail'),
    path('projects/', views.ProjectListView.as_view(), name='projects_list'),
    path('sites/', views.ClientSiteListView.as_view(), name='sites_list'),
    path('sites/<uuid:id>/', views.ClientSiteDetailView.as_view(), name='sites_detail'),

    # Manager endpoints
    path('manager/team/status/', views.ManagerTeamStatusView.as_view(), name='manager_team_status'),

    # Attendance endpoints
    path('attendance/', include('attendance.urls')),

    # Timesheets endpoints
    path('timesheets/', include('timesheets.urls')),

    # Leave endpoints
    path('leave/', include('leave.urls')),

    # Holidays endpoints
    path('holidays/', include('holidays.urls')),

    # Exceptions endpoints
    path('exceptions/', include('exceptions.urls')),

    # HR endpoints
    path('hr/', include('hr.urls')),

    # Notifications endpoints
    path('notifications/', include('notifications.urls')),

    # Performance Appraisal endpoints
    path('performance/', include('performance.urls')),
]
