"""
Decorators for Django REST Framework views.

This module provides reusable decorators that encapsulate common authentication
and authorization patterns used throughout the application.
"""
from functools import wraps

from rest_framework import status
from rest_framework.response import Response

from .permissions import get_fresh_employee_profile


def require_employee_profile(
    error_message='Employee profile not found',
    status_code=status.HTTP_403_FORBIDDEN,
    arg_name='employee'
):
    """
    Decorator to ensure a valid employee profile exists before view execution.

    Works with both function-based views and individual methods on class-based views.

    Usage on function-based views:
        @api_view(['GET'])
        @require_employee_profile()
        def my_view(request, employee):
            return Response({'org_id': str(employee.org.id)})

    Usage on class-based view methods:
        class MyView(generics.GenericAPIView):
            @require_employee_profile()
            def get(self, request, employee):
                return Response({'org_id': str(employee.org.id)})

    Args:
        error_message: Custom error message when profile is not found.
        status_code: HTTP status code to return on missing profile.
        arg_name: Name of the keyword argument to inject the profile as.
    """
    def decorator(view_func):
        @wraps(view_func)
        def wrapper(*args, **kwargs):
            if not args:
                return Response(
                    {'error': 'Invalid view signature'},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR
                )

            # Determine if this is a method or function
            if hasattr(args[0], 'request'):
                request_obj = args[0].request
            elif len(args) >= 1 and hasattr(args[0], 'user'):
                request_obj = args[0]
            else:
                return Response(
                    {'error': 'Cannot extract request from view'},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR
                )

            employee = get_fresh_employee_profile(request_obj.user)

            if not employee:
                return Response(
                    {'error': error_message},
                    status=status_code
                )

            kwargs[arg_name] = employee
            return view_func(*args, **kwargs)

        return wrapper

    return decorator
