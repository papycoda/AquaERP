from django.urls import path
from . import views

urlpatterns = [
    path('types/', views.LeaveTypeListView.as_view(), name='leave_types_list'),
    path('balances/', views.LeaveBalanceListView.as_view(), name='leave_balances_list'),
    path('requests/', views.LeaveRequestListView.as_view(), name='leave_requests_list'),
    path('requests/create/', views.LeaveRequestCreateView.as_view(), name='leave_request_create'),
    path('requests/<uuid:id>/', views.LeaveRequestDetailView.as_view(), name='leave_request_detail'),
    path('requests/<uuid:id>/approve/', views.LeaveRequestApproveView.as_view(), name='leave_request_approve'),
    path('requests/<uuid:id>/reject/', views.LeaveRequestRejectView.as_view(), name='leave_request_reject'),
]
