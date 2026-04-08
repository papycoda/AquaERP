"""Global exception handler for consistent error responses."""

from rest_framework.views import exception_handler
import logging

logger = logging.getLogger(__name__)


def aquaerp_exception_handler(exc, context):
    """Custom exception handler that returns consistent error format.

    All API errors follow the format:
    {
        "error": "Human-readable message"
    }
    """
    # Call REST framework's default exception handler first
    response = exception_handler(exc, context)

    if response is not None:
        # Convert to our standard format
        if isinstance(response.data, dict):
            if 'detail' in response.data:
                # Convert DRF's default format to ours
                error_msg = response.data['detail']
                # Extract string from ErrorDetail if needed
                if hasattr(error_msg, '__str__'):
                    error_msg = str(error_msg)
                response.data = {'error': error_msg}

        # Log the error
        view = context.get('view', None)
        logger.error(
            f"API Error in {view.__class__.__name__ if view else 'unknown'}: {exc}",
            exc_info=True
        )

    return response
