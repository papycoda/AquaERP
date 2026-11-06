"""Django settings for workops project."""

import os
import sys
from pathlib import Path

import dj_database_url
from django.core.exceptions import ImproperlyConfigured
from django.core.management.utils import get_random_secret_key


def env_bool(name, default=False):
    """Read a boolean environment variable."""
    value = os.environ.get(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def env_list(name, default=""):
    """Read a comma-separated environment variable as a list."""
    value = os.environ.get(name, default)
    return [item.strip() for item in value.split(",") if item.strip()]

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent
TESTING = 'test' in sys.argv

# Quick-start development settings - unsuitable for production.
DEBUG = env_bool("DEBUG", True)
SECRET_KEY = os.environ.get("SECRET_KEY", "")
if not SECRET_KEY:
    if DEBUG or TESTING:
        SECRET_KEY = get_random_secret_key()
    else:
        raise ImproperlyConfigured("SECRET_KEY must be set when DEBUG=False.")
ALLOWED_HOSTS = env_list("ALLOWED_HOSTS", "localhost,127.0.0.1,tama-parallelepipedic-patchouly.ngrok-free.dev")
CORS_ALLOWED_ORIGINS = env_list(
    "CORS_ALLOWED_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000",
)
CSRF_TRUSTED_ORIGINS = env_list(
    "CSRF_TRUSTED_ORIGINS",
    "http://localhost:8000,http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000",
)

# Application definition
INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'corsheaders',
    'rest_framework',
    'rest_framework.authtoken',
    'drf_spectacular',
    'django_filters',
    'core',
    'attendance',
    'timesheets',
    'leave',
    'holidays',
    'exceptions',
    'hr',
    'audit',
    'notifications',
    'performance',
]

# Multi-tenancy: Paths that skip tenant resolution
# These endpoints should work without tenant context filtering
TENANT_SKIP_PATHS = [
    '/admin/',
    '/api/schema/',
    '/api/docs/',
    '/health/',
    '/metrics/',
    '/static/',
    '/media/',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'core.middleware.TenantMiddleware',  # MUST be after AuthenticationMiddleware
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'workops.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'workops.wsgi.application'

# Database
database_url = os.environ.get("DATABASE_URL")
if database_url:
    DATABASES = {
        "default": dj_database_url.parse(database_url, conn_max_age=600, ssl_require=not DEBUG)
    }
elif env_bool("USE_SQLITE", False):
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": os.environ.get("DB_NAME", "workops"),
            "USER": os.environ.get("DB_USER", "postgres"),
            "PASSWORD": os.environ.get("DB_PASSWORD", "postgres"),
            "HOST": os.environ.get("DB_HOST", "localhost"),
            "PORT": os.environ.get("DB_PORT", "5432"),
        }
    }

# Password validation
AUTH_PASSWORD_VALIDATORS = [
    {
        'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',
    },
    {
        'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',
    },
]

# Custom User Model
AUTH_USER_MODEL = 'core.User'

# Internationalization
LANGUAGE_CODE = 'en-us'

TIME_ZONE = os.environ.get('TIME_ZONE', 'Africa/Lagos')

USE_TZ = True

# Static files (CSS, JavaScript, Images)
STATIC_URL = 'static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'
STORAGES = {
    "default": {
        "BACKEND": "django.core.files.storage.FileSystemStorage",
    },
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage",
    },
}
if TESTING:
    STORAGES["staticfiles"] = {
        "BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage",
    }

# CORS / CSRF
CORS_ALLOW_ALL_ORIGINS = DEBUG
CORS_ALLOW_CREDENTIALS = True

# Security headers and HTTPS settings
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
USE_X_FORWARDED_HOST = env_bool("USE_X_FORWARDED_HOST", False)

secure_defaults_enabled = not DEBUG and not TESTING
SECURE_SSL_REDIRECT = env_bool("SECURE_SSL_REDIRECT", secure_defaults_enabled)
SECURE_HSTS_SECONDS = int(
    os.environ.get("SECURE_HSTS_SECONDS", "31536000" if secure_defaults_enabled else "0")
)
SECURE_HSTS_INCLUDE_SUBDOMAINS = env_bool("SECURE_HSTS_INCLUDE_SUBDOMAINS", secure_defaults_enabled)
SECURE_HSTS_PRELOAD = env_bool("SECURE_HSTS_PRELOAD", secure_defaults_enabled)

SESSION_COOKIE_SECURE = env_bool("SESSION_COOKIE_SECURE", secure_defaults_enabled)
CSRF_COOKIE_SECURE = env_bool("CSRF_COOKIE_SECURE", secure_defaults_enabled)
SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_HTTPONLY = env_bool("CSRF_COOKIE_HTTPONLY", False)

AUTH_TOKEN_COOKIE_NAME = os.environ.get("AUTH_TOKEN_COOKIE_NAME", "aquaerp_auth_token")
AUTH_TOKEN_COOKIE_SECURE = env_bool("AUTH_TOKEN_COOKIE_SECURE", secure_defaults_enabled)
AUTH_TOKEN_COOKIE_SAMESITE = os.environ.get(
    "AUTH_TOKEN_COOKIE_SAMESITE",
    "Lax" if DEBUG or TESTING else "Strict",
)
AUTH_TOKEN_COOKIE_AGE = int(os.environ.get("AUTH_TOKEN_COOKIE_AGE", str(60 * 60 * 24 * 14)))

SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"
X_FRAME_OPTIONS = "DENY"

# Default primary key field type
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# Django REST Framework settings
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'core.authentication.CookieTokenAuthentication',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.IsAuthenticated',
    ],
    'DEFAULT_SCHEMA_CLASS': 'drf_spectacular.openapi.AutoSchema',
    'DEFAULT_FILTER_BACKENDS': [
        'django_filters.rest_framework.DjangoFilterBackend',
    ],
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.PageNumberPagination',
    'PAGE_SIZE': 100,
    'EXCEPTION_HANDLER': 'core.exception_handlers.aquaerp_exception_handler',
    "DEFAULT_THROTTLE_RATES": {
        "login": os.environ.get("LOGIN_THROTTLE_RATE", "10/minute"),
    },
}

# drf-spectacular settings
SPECTACULAR_SETTINGS = {
    'TITLE': 'AquaERP Workforce Operations API',
    'VERSION': '1.0.0',
    'SERVE_INCLUDE_SCHEMA': False,
    'COMPONENT_SPLIT_REQUEST': True,
    'SCHEMA_PATH_PREFIX': '/api',
    'ENUM_NAME_OVERRIDES': {
        'EmployeeRoleEnum': 'core.models.EmployeeProfile.Role',
        'EmployeeOnboardingStatusEnum': 'core.models.EmployeeProfile.OnboardingStatus',
        'AssignmentPolicyEnum': 'core.models.Assignment.Policy',
        'AttendanceEventTypeEnum': 'attendance.models.AttendanceEvent.Type',
        'AttendanceEventStatusEnum': 'attendance.models.AttendanceEvent.Status',
        'TimesheetStatusEnum': 'timesheets.models.Timesheet.Status',
        'ExceptionSeverityEnum': 'exceptions.models.ExceptionFlag.Severity',
        'ExceptionStatusEnum': 'exceptions.models.ExceptionFlag.Status',
        'ExceptionEntityTypeEnum': 'exceptions.models.ExceptionFlag.EntityType',
        'LeaveRequestStatusEnum': 'leave.models.LeaveRequest.Status',
        'NotificationTypeEnum': 'notifications.models.Notification.Type',
        'UserProvisioningStatusEnum': 'hr.models.UserProvisioning.Status',
        'InviteTokenPurposeEnum': 'hr.models.UserInviteToken.Purpose',
        'PerformanceTemplateStatusEnum': 'performance.models.PerformanceTemplate.Status',
        'PerformanceSectionTypeEnum': 'performance.models.PerformanceTemplateSection.SectionType',
        'PerformanceItemTypeEnum': 'performance.models.PerformanceTemplateItem.ItemType',
        'PerformanceCycleStatusEnum': 'performance.models.PerformanceCycle.Status',
        'AppraisalRecordStatusEnum': 'performance.models.AppraisalRecord.Status',
        'ReviewerRoleEnum': 'performance.models.AppraisalReviewerAssignment.ReviewerRole',
        'ReviewerContributionModeEnum': 'performance.models.AppraisalReviewerAssignment.ContributionMode',
        'ReviewerAssignmentStatusEnum': 'performance.models.AppraisalReviewerAssignment.Status',
        'AppraisalScoreContextEnum': 'performance.models.AppraisalSectionScore.ScoreContext',
        'AppraisalSignoffRoleEnum': 'performance.models.AppraisalSignoff.SignoffRole',
        'AppraisalSignoffActionEnum': 'performance.models.AppraisalSignoff.Action',
        'DevelopmentPlanStatusEnum': 'performance.models.DevelopmentPlan.Status',
    },
}

# Email / Invite configuration
EMAIL_BACKEND = os.environ.get('EMAIL_BACKEND', 'django.core.mail.backends.console.EmailBackend')
EMAIL_HOST = os.environ.get('EMAIL_HOST', 'localhost')
EMAIL_PORT = int(os.environ.get('EMAIL_PORT', '587'))
EMAIL_USE_TLS = env_bool('EMAIL_USE_TLS', True)
EMAIL_HOST_USER = os.environ.get('EMAIL_HOST_USER', '')
EMAIL_HOST_PASSWORD = os.environ.get('EMAIL_HOST_PASSWORD', '')
DEFAULT_FROM_EMAIL = os.environ.get('DEFAULT_FROM_EMAIL', 'no-reply@aquaerp.local')

FRONTEND_BASE_URL = os.environ.get('FRONTEND_BASE_URL', 'http://localhost:5173')
INVITE_TOKEN_EXPIRY_HOURS = int(os.environ.get('INVITE_TOKEN_EXPIRY_HOURS', '24'))

# Logging configuration
LOG_LEVEL = os.environ.get('LOG_LEVEL', 'INFO' if not DEBUG else 'DEBUG')

LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {
        'verbose': {
            'format': '{levelname} {asctime} {name} {message}',
            'style': '{',
        },
    },
    'handlers': {
        'console': {
            'level': 'DEBUG',
            'class': 'logging.StreamHandler',
            'formatter': 'verbose',
        },
    },
    'loggers': {
        'django': {
            'handlers': ['console'],
            'level': LOG_LEVEL,
            'propagate': False,
        },
        'core': {
            'handlers': ['console'],
            'level': LOG_LEVEL,
            'propagate': False,
        },
    },
}
