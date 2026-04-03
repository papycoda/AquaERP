"""
URL configuration for workops project.
"""
from django.urls import path, include
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView

# Use custom superuser-only admin site
from core.admin import admin_site

urlpatterns = [
    path('admin/', admin_site.urls),
    path('api/', include('core.urls')),
    path('api/schema/', SpectacularAPIView.as_view(), name='schema'),
    path('api/docs/', SpectacularRedocView.as_view(url='/api/schema/'), name='docs'),
]
