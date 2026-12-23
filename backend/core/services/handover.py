"""Handover codes: the owner proves, at the gate, that the collector really took the liquid.

Ported from the FastAPI prototype (app/backend/app/qr.py) and finished: there the ticket was issued but never
checked. The owner's phone shows a QR code and, for a collector without a camera, the same proof as six digits.
The collector sends what was scanned or typed with the collection; a valid one confirms the receipt at once,
instead of waiting up to 48 hours for the owner's answer (BR on CONFIRM_HOURS).

Format of the QR: `QATRA.v1.<site id>.<window>.<signature>`. The signature covers everything before it, keyed by
the server secret, so a phone can neither make nor extend one. Nothing secret is inside: it names a site, and the
server decides what may be done with it. Kept short on purpose, because a dense QR is hard to scan in poor light.

Codes change every WINDOW seconds and the previous one is still accepted, so a code lives 2 to 4 minutes. They are
checked against the time of the collection, not the time it reaches the server: a collector without network
records offline and the phone sends it later (mobile/outbox.ts).
"""

import base64
import hmac
from datetime import datetime
from hashlib import sha256

from django.conf import settings
from django.core.cache import cache

from core.errors import Problem

PREFIX = "QATRA.v1"
WINDOW = int(getattr(settings, "HANDOVER_SECONDS", 120))
MAX_WRONG = 5  # six digits are guessable without a limit: 5 tries per stop, then only the QR


def _window(at: datetime) -> int:
    return int(at.timestamp() // WINDOW)


def _tag(site_id: int, window: int) -> bytes:
    body = f"{PREFIX}.{site_id}.{window}".encode()
    return hmac.new(settings.SECRET_KEY.encode(), body, sha256).digest()


def _pair(site_id: int, window: int) -> tuple[str, str]:
    tag = _tag(site_id, window)
    # 12 bytes is 96 bits: far beyond guessing within a few minutes, and the QR stays sparse.
    token = f"{PREFIX}.{site_id}.{window}.{base64.urlsafe_b64encode(tag[:12]).decode().rstrip('=')}"
    code = f"{int.from_bytes(tag[12:16], 'big') % 10**6:06d}"
    return token, code


def issue(site_id: int, now: datetime) -> dict:
    w = _window(now)
    token, code = _pair(site_id, w)
    ends = (w + 1) * WINDOW
    return {"token": token, "code": code, "expires_in": max(1, round(ends - now.timestamp())), "window": WINDOW}


def check(site_id: int, value: str, at: datetime, attempt_key: str) -> str:
    """Return "qr" or "code" for a valid proof of this site at this time; raise Problem otherwise."""
    value = str(value or "").strip()
    w = _window(at)
    if value.startswith(PREFIX + "."):
        parts = value.split(".")
        if len(parts) != 5 or not parts[2].isdigit() or int(parts[2]) != site_id:
            raise Problem("handover_other_site", field="handover")
        if parts[3].isdigit() and int(parts[3]) in (w, w - 1) and hmac.compare_digest(_pair(site_id, int(parts[3]))[0], value):
            return "qr"
        raise Problem("handover_expired", field="handover")
    wrong = cache.get(attempt_key, 0)
    if wrong >= MAX_WRONG:
        raise Problem("handover_locked", 429, field="handover")
    if len(value) == 6 and value.isdigit() and any(hmac.compare_digest(_pair(site_id, x)[1], value) for x in (w, w - 1)):
        return "code"
    cache.set(attempt_key, wrong + 1, 3600)
    raise Problem("handover_wrong", field="handover", left=MAX_WRONG - wrong - 1)
