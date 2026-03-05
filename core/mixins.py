"""
Reusable mixins for Django REST Framework views.

This module provides common mixins to eliminate code duplication across views.
"""

from django.db.models import Q, QuerySet
from rest_framework import status
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied
from rest_framework.negotiation import DefaultContentNegotiation

from .models import EmployeeProfile
from .permissions import get_fresh_employee_profile


class EmployeeFilterMixin:
    """
    Mixin for filtering EmployeeProfile querysets with common parameters.

    Provides standardized filtering for employee listings across different views.

    Supports:
    - Search across first_name, last_name, email (icontains)
    - Filter by legal_entity, department, role, is_active
    - Optional filter by manager (enabled via include_manager_filter attribute)

    Usage:
        class MyEmployeeListView(EmployeeFilterMixin, generics.ListAPIView):
            include_manager_filter = True  # Enable manager_id filter
            serializer_class = MySerializer

            def get_queryset(self):
                return self.apply_filters(self.get_base_queryset())
    """

    include_manager_filter: bool = False

    def get_base_queryset(self) -> 'QuerySet[EmployeeProfile]':
        """
        Get the base EmployeeProfile queryset with org filtering and optimization.
        """
        employee = self.request.user.employee_profile
        return EmployeeProfile.objects.filter(
            org=employee.org
        ).select_related(
            'user', 'department', 'primary_legal_entity', 'manager__user'
        ).order_by('user__first_name', 'user__last_name', 'id')

    def apply_filters(self, queryset: 'QuerySet[EmployeeProfile]') -> 'QuerySet[EmployeeProfile]':
        """
        Apply all enabled filters to the EmployeeProfile queryset.
        """
        queryset = self.filter_search(queryset)
        queryset = self.filter_legal_entity(queryset)
        queryset = self.filter_department(queryset)
        queryset = self.filter_role(queryset)
        queryset = self.filter_is_active(queryset)
        queryset = self.filter_manager(queryset)
        return queryset

    def filter_search(self, queryset: 'QuerySet[EmployeeProfile]') -> 'QuerySet[EmployeeProfile]':
        """Filter by search term across first_name, last_name, and email."""
        search = self.request.query_params.get('search', '').strip()
        if search:
            queryset = queryset.filter(
                Q(user__first_name__icontains=search) |
                Q(user__last_name__icontains=search) |
                Q(user__email__icontains=search)
            )
        return queryset

    def filter_legal_entity(self, queryset: 'QuerySet[EmployeeProfile]') -> 'QuerySet[EmployeeProfile]':
        """Filter by primary legal entity."""
        legal_entity = self.request.query_params.get('legal_entity')
        if legal_entity:
            queryset = queryset.filter(primary_legal_entity_id=legal_entity)
        return queryset

    def filter_department(self, queryset: 'QuerySet[EmployeeProfile]') -> 'QuerySet[EmployeeProfile]':
        """Filter by department."""
        department = self.request.query_params.get('department')
        if department:
            queryset = queryset.filter(department_id=department)
        return queryset

    def filter_role(self, queryset: 'QuerySet[EmployeeProfile]') -> 'QuerySet[EmployeeProfile]':
        """Filter by employee role."""
        role = self.request.query_params.get('role')
        if role:
            queryset = queryset.filter(role=role)
        return queryset

    def filter_is_active(self, queryset: 'QuerySet[EmployeeProfile]') -> 'QuerySet[EmployeeProfile]':
        """Filter by active status."""
        is_active = self.request.query_params.get('is_active')
        if is_active is not None:
            queryset = queryset.filter(is_active=is_active.lower() == 'true')
        return queryset

    def filter_manager(self, queryset: 'QuerySet[EmployeeProfile]') -> 'QuerySet[EmployeeProfile]':
        """Filter by manager (only if include_manager_filter is True)."""
        if self.include_manager_filter:
            manager_id = self.request.query_params.get('manager_id')
            if manager_id:
                queryset = queryset.filter(manager_id=manager_id)
        return queryset


class EmployeeRequiredMixin:
    """
    Mixin for DRF views that require a valid employee profile.

    Automatically resolves a fresh EmployeeProfile from request.user and attaches
    it to the view instance. If no profile is found, returns a standardized 403
    error response before the view method executes.

    Usage:
        class MyView(EmployeeRequiredMixin, generics.ListAPIView):
            permission_classes = [IsAuthenticated]

            def get_queryset(self):
                # self.employee is guaranteed to be non-None here
                return MyModel.objects.filter(org=self.employee.org)

    Note:
        This mixin should be placed before other mixins/base classes in the
        inheritance list to ensure it runs first in the MRO.
    """

    employee_profile_attr = 'employee'
    employee_profile_error = 'Employee profile not found'

    def dispatch(self, request, *args, **kwargs):
        """
        Override dispatch to resolve employee profile before view execution.
        """
        employee = get_fresh_employee_profile(request.user)

        if not employee:
            # Provide a more helpful error message
            error_detail = self.employee_profile_error
            if request.user.is_superuser:
                error_detail = 'Superuser must have an EmployeeProfile to access this endpoint. Create one via the admin panel or HR module.'

            # Use content negotiation to properly render the error response
            negotiator = DefaultContentNegotiation()
            try:
                renderer, media_type = negotiator.select_renderer(request, self.get_renderers(), self.format_kw)
            except Exception:
                # Fallback to JSON renderer if negotiation fails
                from rest_framework.renderers import JSONRenderer
                renderer = JSONRenderer()
                media_type = 'application/json'

            response = Response(
                {'error': error_detail},
                status=status.HTTP_403_FORBIDDEN
            )
            response.accepted_renderer = renderer
            response.accepted_media_type = media_type
            response.renderer_context = self.get_renderer_context()
            return response

        setattr(self, self.employee_profile_attr, employee)
        return super().dispatch(request, *args, **kwargs)
