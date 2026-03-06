"""URL configuration for HR module."""
from django.urls import path
from . import views

urlpatterns = [
    # People Management
    path('legal-entities/', views.HRLeaveTypeListView.as_view(), name='hr_legal_entities_list'),
    path('people/', views.HRPeopleListView.as_view(), name='hr_people_list'),
    path('people/<uuid:id>/', views.HRPeopleDetailView.as_view(), name='hr_people_detail'),
    path('people/<uuid:id>/offboard/', views.EmployeeOffboardView.as_view(), name='hr_people_offboard'),

    # Staff Directory (HR Admin only, cross-legal-entity search)
    path('staff-directory/', views.StaffDirectoryListView.as_view(), name='hr_staff_directory'),
    path('staff-directory/<uuid:id>/', views.StaffDirectoryDetailView.as_view(), name='hr_staff_directory_detail'),

    # Leave Type Management (HR Admin)
    path('leave/types/', views.HRLeaveTypeListView.as_view(), name='hr_leave_types_list'),
    path('leave/types/create/', views.HRLeaveTypeCreateView.as_view(), name='hr_leave_type_create'),
    path('leave/types/<uuid:id>/', views.HRLeaveTypeDetailView.as_view(), name='hr_leave_type_detail'),

    # Leave Balance Management (HR)
    path('leave/balances/', views.HRLeaveBalanceListView.as_view(), name='hr_leave_balances_list'),
    path('leave/balances/<uuid:id>/', views.HRLeaveBalanceDetailView.as_view(), name='hr_leave_balance_detail'),
    path('leave/balances/<uuid:id>/adjust/', views.HRLeaveBalanceAdjustView.as_view(), name='hr_leave_balance_adjust'),

    # Leave Requests (HR view - all org requests)
    path('leave/requests/', views.HRLeaveRequestListView.as_view(), name='hr_leave_requests_list'),

    # Assignment Management
    path('assignments/', views.HRAssignmentListView.as_view(), name='hr_assignments_list'),
    path('assignments/<uuid:id>/', views.HRAssignmentDetailView.as_view(), name='hr_assignment_detail'),
    path('assignments/<uuid:id>/end/', views.HREndAssignmentView.as_view(), name='hr_assignment_end'),
    # Bulk Assignment Management
    path('assignments/bulk/', views.HRAssignmentBulkCreateView.as_view(), name='hr_assignment_bulk_create'),

    # Weekly Flights
    path('flights/', views.WeeklyFlightListView.as_view(), name='hr_weekly_flights'),
    path('flights/bulk/', views.WeeklyFlightBulkView.as_view(), name='hr_weekly_flights_bulk'),
    path('flights/<uuid:id>/', views.WeeklyFlightDetailView.as_view(), name='hr_weekly_flight_detail'),

    # User Provisioning (HR + IT workflow)
    path('provisioning/create/', views.ProvisioningCreateView.as_view(), name='hr_provisioning_create'),
    path('provisioning/pending/', views.ProvisioningPendingListView.as_view(), name='hr_provisioning_pending'),
    path('provisioning/my-requests/', views.ProvisioningMyRequestsView.as_view(), name='hr_provisioning_my_requests'),
    path('provisioning/<uuid:id>/resend-invite/', views.ProvisioningResendInviteView.as_view(), name='hr_provisioning_resend_invite'),
    path('provisioning/<uuid:id>/approve/', views.ProvisioningApproveView.as_view(), name='hr_provisioning_approve'),
    path('provisioning/<uuid:id>/reject/', views.ProvisioningRejectView.as_view(), name='hr_provisioning_reject'),
]
