from django.urls import path
from . import views

urlpatterns = [
    path('', views.HolidayListView.as_view(), name='holidays_list'),
    path('import/', views.HolidayImportView.as_view(), name='holiday_import'),
    path('impact/', views.HolidayImpactView.as_view(), name='holiday_impact'),
    path('override/', views.HolidayOverrideView.as_view(), name='holiday_override'),
    path('<uuid:id>/', views.HolidayDetailView.as_view(), name='holiday_detail'),
]
