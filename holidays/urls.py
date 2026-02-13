from django.urls import path
from . import views

urlpatterns = [
    path('', views.HolidayListView.as_view(), name='holidays_list'),
    path('<uuid:id>/', views.HolidayDetailView.as_view(), name='holiday_detail'),
    path('override/', views.HolidayOverrideView.as_view(), name='holiday_override'),
]
