"""Authentication helpers for API token cookies."""

from django.conf import settings
from rest_framework.authentication import TokenAuthentication


class CookieTokenAuthentication(TokenAuthentication):
    """Authenticate DRF token credentials from a header or an HttpOnly cookie.

    The Authorization header remains supported for scripts, tests, and external
    API clients. Browser clients should rely on the HttpOnly cookie set by the
    login endpoint so the raw token is not persisted in JavaScript-accessible
    storage.
    """

    def authenticate(self, request):
        header_auth = super().authenticate(request)
        if header_auth is not None:
            return header_auth

        token = request.COOKIES.get(settings.AUTH_TOKEN_COOKIE_NAME)
        if not token:
            return None

        return self.authenticate_credentials(token)
