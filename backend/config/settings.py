import os
import sys
from pathlib import Path

import dj_database_url
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.append(str(BASE_DIR.parent))  # for the ai folder, next to backend


def flag(name: str, default: str) -> bool:
    return os.environ.get(name, default) == "1"


DEBUG = flag("DJANGO_DEBUG", "1")
DEMO_MODE = flag("DEMO_MODE", "1" if DEBUG else "0")
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY") or ("local-development-only" if DEBUG else "")
if not SECRET_KEY:
    raise ImproperlyConfigured("DJANGO_SECRET_KEY must be set when DJANGO_DEBUG=0")
ALLOWED_HOSTS = os.environ.get("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",")

INSTALLED_APPS = [
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "corsheaders",
    "rest_framework",
    "rest_framework.authtoken",
    "core",
]
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]
# The API authenticates with a token header, never a cookie, so a forged cross-site request carries no credentials:
# CSRF middleware has nothing to protect.
SILENCED_SYSTEM_CHECKS = ["security.W003"]
# Behind HTTPS (set HTTPS=1 in production): redirect plain HTTP, ask browsers to stay on HTTPS, trust the proxy.
if flag("HTTPS", "0"):
    SECURE_SSL_REDIRECT = True
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_HSTS_SECONDS = 31536000
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = True
ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
DATABASES = {
    "default": dj_database_url.parse(
        os.environ.get("DATABASE_URL") or f"sqlite:///{(BASE_DIR / 'db.sqlite3').as_posix()}"
    )
}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
AUTH_USER_MODEL = "core.User"
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
]
LANGUAGE_CODE = "fr"
TIME_ZONE = "Africa/Algiers"
USE_TZ = True

CORS_ALLOWED_ORIGINS = [
    o for o in os.environ.get("CORS_ORIGINS", "http://localhost:5173").split(",") if o
]
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework.authentication.TokenAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "EXCEPTION_HANDLER": "core.errors.handler",
    "DEFAULT_THROTTLE_RATES": {"signin": "30/min"},
}
# The FastAPI AI service (ai/service). Empty: the models run inside this process.
AI_SERVICE_URL = os.environ.get("AI_SERVICE_URL", "")
OSRM_URL = os.environ.get("OSRM_URL", "https://router.project-osrm.org")
