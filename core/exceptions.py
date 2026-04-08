"""Custom exceptions and error handling for AquaERP."""

from rest_framework.exceptions import APIException
from rest_framework import status


class ValidationError(APIException):
    """Standard validation error with consistent format."""
    status_code = status.HTTP_400_BAD_REQUEST
    default_detail = "Invalid input."
    default_code = "validation_error"


class NotFoundError(APIException):
    """Standard not found error with consistent format."""
    status_code = status.HTTP_404_NOT_FOUND
    default_detail = "Resource not found."
    default_code = "not_found"


class PermissionDeniedError(APIException):
    """Standard permission denied error with consistent format."""
    status_code = status.HTTP_403_FORBIDDEN
    default_detail = "You do not have permission to perform this action."
    default_code = "permission_denied"


class ConflictError(APIException):
    """Standard conflict error with consistent format."""
    status_code = status.HTTP_409_CONFLICT
    default_detail = "Resource conflict."
    default_code = "conflict"
