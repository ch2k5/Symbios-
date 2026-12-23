import re
from functools import wraps

from rest_framework.decorators import api_view
from rest_framework.throttling import SimpleRateThrottle

from .errors import Problem
from .models import AuditEntry, Notification


class SignInThrottle(SimpleRateThrottle):
    scope = "signin"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


def endpoint(roles, *methods):
    """An API view limited to some roles. Permissions live here, on the server (NFR-02)."""

    def wrap(fn):
        @wraps(fn)
        def inner(request, *args, **kwargs):
            if request.user.role not in roles:
                raise Problem("forbidden", 403)
            if request.user.under_review:  # signed in, but no work until a supervisor accepts (FR-ACC-01)
                raise Problem("under_review", 403)
            return fn(request, *args, **kwargs)

        return api_view(methods or ["GET"])(inner)

    return wrap


def phone_number(raw) -> str:
    value = re.sub(r"[\s.\-]", "", str(raw or ""))
    value = re.sub(r"^(\+213|00213)0?", "0", value)
    if not re.fullmatch(r"0[567]\d{8}", value):
        raise Problem("phone_invalid", field="phone")
    return value


def number(data, name, low=None, high=None, above=None, required=True) -> float | None:
    raw = data.get(name)
    if raw in (None, ""):
        if required:
            raise Problem("required", field=name)
        return None
    try:
        value = float(raw)
    except (TypeError, ValueError):
        raise Problem("not_a_number", field=name)
    if value != value or value in (float("inf"), float("-inf")):
        raise Problem("not_a_number", field=name)
    if above is not None and value <= above:
        raise Problem("must_be_above", field=name, value=above)
    if low is not None and value < low:
        raise Problem("too_low", field=name, value=low)
    if high is not None and value > high:
        raise Problem("too_high", field=name, value=high)
    return value


def text(data, name, high=300) -> str:
    value = str(data.get(name) or "").strip()
    if len(value) > high:
        raise Problem("too_long", field=name, value=high)
    return value


def one_of(data, name, allowed) -> str:
    value = data.get(name)
    if value not in allowed:
        raise Problem("choose_one", field=name)
    return value


def notify(user, type_, link="", **params):
    Notification.objects.create(user=user, type=type_, link=link, params=params)


def audit(person, action, item, old=None, new=None):
    AuditEntry.objects.create(person=person, action=action, item=item, old=old, new=new)
