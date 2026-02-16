from django.urls import path
from . import views

urlpatterns = [
    path('current/', views.CurrentTimesheetView.as_view(), name='timesheet_current'),
    path('submitted/', views.ManagerSubmittedTimesheetListView.as_view(), name='timesheet_submitted_list'),
    path('<uuid:id>/', views.TimesheetDetailView.as_view(), name='timesheet_detail'),
    path('<uuid:id>/submit/', views.TimesheetSubmitView.as_view(), name='timesheet_submit'),
    path('<uuid:id>/approve/', views.TimesheetApproveView.as_view(), name='timesheet_approve'),
    path('<uuid:id>/reject/', views.TimesheetRejectView.as_view(), name='timesheet_reject'),
    path('bulk-approve/', views.TimesheetBulkApproveView.as_view(), name='timesheet_bulk_approve'),
]
