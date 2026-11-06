"""
URL configuration for Performance Appraisal Module.

Uses DRF Router to register ViewSets for all performance-related endpoints.
All endpoints are prefixed with /api/performance/
"""
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    AppraisalDevelopmentPlanListView,
    RatingScaleViewSet,
    RatingScaleOptionViewSet,
    PerformanceTemplateViewSet,
    PerformanceTemplateSectionViewSet,
    PerformanceTemplateItemViewSet,
    PerformanceTemplateScopeViewSet,
    PerformanceCycleViewSet,
    AppraisalRecordViewSet,
    AppraisalReviewerAssignmentViewSet,
    AppraisalResponseViewSet,
    DevelopmentPlanViewSet,
    HRPerformanceDashboardView,
    ManagerPerformanceDashboardView,
    PerformancePeopleView,
)

# Create router for ViewSets
router = DefaultRouter()

# Rating Scales
router.register(r'rating-scales', RatingScaleViewSet, basename='ratingscale')
router.register(r'rating-scale-options', RatingScaleOptionViewSet, basename='ratingscaleoption')

# Templates
router.register(r'templates', PerformanceTemplateViewSet, basename='performancetemplate')
router.register(r'template-sections', PerformanceTemplateSectionViewSet, basename='performancetemplatesection')
router.register(r'template-items', PerformanceTemplateItemViewSet, basename='performancetemplateitem')
router.register(r'template-scopes', PerformanceTemplateScopeViewSet, basename='performancetemplatescope')

# Cycles
router.register(r'cycles', PerformanceCycleViewSet, basename='performancecycle')

# Appraisals
router.register(r'appraisals', AppraisalRecordViewSet, basename='appraisalrecord')
router.register(r'reviewer-assignments', AppraisalReviewerAssignmentViewSet, basename='appraisalreviewerassignment')
router.register(r'responses', AppraisalResponseViewSet, basename='appraisalresponse')

# Development Plans
router.register(r'development-plans', DevelopmentPlanViewSet, basename='developmentplan')

# URL patterns
urlpatterns = [
    path('people/', PerformancePeopleView.as_view(), name='performance_people'),
    path('dashboard/hr/', HRPerformanceDashboardView.as_view(), name='performance_dashboard_hr'),
    path(
        'dashboard/managers/',
        ManagerPerformanceDashboardView.as_view(),
        name='performance_dashboard_managers',
    ),
    path(
        'appraisals/<uuid:appraisal_id>/development-plans/',
        AppraisalDevelopmentPlanListView.as_view(),
        name='performance_appraisal_development_plans',
    ),
    path('', include(router.urls)),
]
