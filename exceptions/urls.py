from django.urls import path
from . import views

urlpatterns = [
    path('', views.ExceptionListView.as_view(), name='exceptions_list'),
    path('<uuid:id>/', views.ExceptionDetailView.as_view(), name='exception_detail'),
    path('<uuid:id>/resolve/', views.ExceptionResolveView.as_view(), name='exception_resolve'),
]
