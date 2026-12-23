import re
import secrets
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.core.management import call_command
from django.db.models import F
from django.utils import timezone
from rest_framework.authtoken.models import Token
from rest_framework.decorators import api_view, authentication_classes, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from core.access import SignInThrottle, phone_number, text
from core.errors import Problem
from core.models import GOVERNMENT, LoginCode, Role, User
from core.places import AREA, COMMUNES

CODE_LIFE = timedelta(minutes=5)
RESEND_AFTER = timedelta(seconds=30)
MAX_ATTEMPTS = 5


def user_data(user) -> dict:
    return {
        "id": user.id, "name": user.name, "role": user.role, "language": user.language,
        "phone": user.phone, "email": user.email,
        "site_id": getattr(getattr(user, "site", None), "id", None),
        "licence_plate": user.licence_plate or None, "review": user.review or None,
        "review_reason": user.review_reason or None,
    }


def session(user) -> Response:
    if not user.is_active:
        raise Problem("suspended", 403)
    user.last_login = timezone.now()
    user.save(update_fields=["last_login"])
    token, _ = Token.objects.get_or_create(user=user)
    return Response({"token": token.key, "user": user_data(user)})


@api_view(["GET"])
@permission_classes([AllowAny])
def config(request):
    return Response({
        "demo": settings.DEMO_MODE,
        "area": AREA,
        "communes": {k: list(v) for k, v in COMMUNES.items()},
    })


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([SignInThrottle])
def send_code(request):
    phone = phone_number(request.data.get("phone"))
    if not settings.DEMO_MODE:
        # No SMS provider is connected (02, section 10). Do not pretend a message was sent.
        raise Problem("sms_unavailable", 503)
    now = timezone.now()
    previous = LoginCode.objects.filter(phone=phone).first()
    if previous and now - previous.sent_at < RESEND_AFTER:
        raise Problem("wait_before_resend", 429)
    code = f"{secrets.randbelow(10**6):06d}"
    LoginCode.objects.update_or_create(
        phone=phone,
        defaults={"code_hash": make_password(code), "expires_at": now + CODE_LIFE, "sent_at": now, "attempts": 0},
    )
    return Response({"phone": phone, "demo_code": code, "resend_after": RESEND_AFTER.seconds})


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([SignInThrottle])
def verify_code(request):
    phone = phone_number(request.data.get("phone"))
    row = LoginCode.objects.filter(phone=phone).first()
    if row is None or row.expires_at < timezone.now():
        raise Problem("code_expired", field="code")
    if row.attempts >= MAX_ATTEMPTS:
        raise Problem("too_many_attempts", 429, field="code")
    LoginCode.objects.filter(pk=row.pk).update(attempts=F("attempts") + 1)
    if not check_password(str(request.data.get("code", "")), row.code_hash):
        raise Problem("code_wrong", field="code", left=MAX_ATTEMPTS - row.attempts - 1)
    user = User.objects.filter(phone=phone).first()
    if user is None and request.data.get("create") is not True:
        raise Problem("no_account", 404)  # a typing mistake must not open a new account
    applicant = collector_application(request.data) if user is None and request.data.get("role") == "collector" else None
    row.delete()  # only now: a mistake in the application form must not burn the code
    if user is None:
        user = User(username=phone, phone=phone, **(applicant or {"role": Role.OWNER}))
        user.set_unusable_password()
        user.save()
    return session(user)


PLATE = re.compile(r"^(\d{5,6})(\d{3})(\d{2})$")


def licence_plate(raw) -> str:
    """Algerian civil plates: serial (5-6 digits), category and year (3), wilaya (2). Stored as 12345-116-16."""
    digits = re.sub(r"[\s\-.]", "", str(raw or ""))
    m = PLATE.match(digits)
    if not m or not 1 <= int(m.group(3)) <= 69:
        raise Problem("plate_invalid", field="licence_plate")
    plate = "-".join(m.groups())
    if User.objects.filter(licence_plate=plate).exists():
        raise Problem("plate_taken", field="licence_plate")
    return plate


def collector_application(data) -> dict:
    """A collector with their own truck applies; a supervisor decides (gov/collectors)."""
    first, last = text(data, "first_name", 40), text(data, "last_name", 40)
    if not first:
        raise Problem("required", field="first_name")
    if not last:
        raise Problem("required", field="last_name")
    return {"role": Role.COLLECTOR, "name": f"{first} {last}", "licence_plate": licence_plate(data.get("licence_plate")),
            "review": "awaiting", "applied_at": timezone.now()}


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([SignInThrottle])
def sign_in(request):
    email = str(request.data.get("email", "")).strip().lower()
    password = str(request.data.get("password", ""))
    user = User.objects.filter(username=email, role__in=GOVERNMENT).first()
    # Hash even when the account is unknown, so timing does not reveal it.
    valid = check_password(password, user.password) if user else (make_password(password), False)[1]
    if not valid:
        raise Problem("sign_in_failed", 400)
    return session(user)


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([SignInThrottle])
def demo_sign_in(request):
    """One-tap sign-in with the simulated accounts. Exists only in demo mode."""
    if not settings.DEMO_MODE:
        raise Problem("not_found", 404)
    role = request.data.get("role")
    if role == "owner":
        user = User.objects.filter(role="owner", site__isnull=False, phone="0550000000").first()
    elif role == "owner_random":
        user = User.objects.filter(role="owner", site__status="verified", site__wastes__waste_type="oil").order_by("?").first()
    elif role == "owner_new":  # registers a workshop, without the phone step
        phone = f"0558{secrets.randbelow(10**6):06d}"
        while User.objects.filter(phone=phone).exists():
            phone = f"0558{secrets.randbelow(10**6):06d}"
        user = User(username=phone, phone=phone, role=Role.OWNER)
        user.set_unusable_password()
        user.save()
    elif role == "collector_new":  # a collector who just applied, to see the waiting screen and the review
        phone = f"0669{secrets.randbelow(10**6):06d}"
        while User.objects.filter(phone=phone).exists():
            phone = f"0669{secrets.randbelow(10**6):06d}"
        plate = f"{secrets.randbelow(90000) + 10000}-1{secrets.randbelow(10)}{secrets.randbelow(10)}-16"
        user = User(username=phone, phone=phone, role=Role.COLLECTOR, name="Nouveau collecteur (démo)",
                    licence_plate=plate, review="awaiting", applied_at=timezone.now())
        user.set_unusable_password()
        user.save()
    elif role == "collector2":  # to try two collectors on the same list
        user = User.objects.filter(role=Role.COLLECTOR, phone="0660000002").first()
    elif role in Role.values:
        user = User.objects.filter(role=role, username__contains="demo" if role in GOVERNMENT else "0660").order_by("id").first()
    else:
        user = None
    if user is None:
        raise Problem("no_demo_data", 404)
    return session(user)


@api_view(["POST"])
@authentication_classes([])  # an old token must not prevent a reset
@permission_classes([AllowAny])
@throttle_classes([SignInThrottle])
def demo_reset(request):
    """Deletes everything and recreates the simulated data. Exists only in demo mode."""
    if not settings.DEMO_MODE:
        raise Problem("not_found", 404)
    call_command("seed_demo", yes=True)
    return Response(status=204)


@api_view(["GET", "PATCH"])
def me(request):
    if request.method == "PATCH":
        if request.data.get("language") not in ("fr", "ar"):
            raise Problem("choose_one", field="language")
        request.user.language = request.data["language"]
        request.user.save(update_fields=["language"])
    return Response(user_data(request.user))


@api_view(["POST"])
def sign_out(request):
    Token.objects.filter(user=request.user).delete()
    return Response(status=204)


@api_view(["GET", "POST"])
def notifications(request):
    rows = request.user.notifications.order_by("-at", "-id")
    if request.method == "POST":
        rows.filter(read=False).update(read=True)
    return Response({
        "unread": rows.filter(read=False).count(),
        "items": list(rows.values("id", "type", "params", "link", "read", "at")[:50]),
    })
