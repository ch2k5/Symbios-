"""Ephemeral QR tickets for a commission.

The owner shows one on their screen; the collector scans it at the site to
prove they are standing in front of the right commission. It therefore has to
be short-lived and unforgeable, but also small — a dense QR is hard to scan in
poor light, so the payload is kept to a few dozen characters rather than a JWT.

Format: `v1.<commission-id-hex>.<expiry>.<nonce>.<signature>`
The signature covers everything before it, keyed by the server secret, so a
ticket cannot be made or extended on a phone. Nothing secret is inside it: the
QR only names a commission, and the server decides what may be done with it.
"""

import base64
import hmac
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from hashlib import sha256

from .config import settings

PREFIX = "v1"


class InvalidTicket(Exception):
    """The ticket is damaged, forged, or past its expiry."""


def _sign(body: str) -> str:
    digest = hmac.new(
        settings.jwt_secret.encode("utf-8"), body.encode("utf-8"), sha256
    ).digest()
    # 12 bytes is 96 bits of tag: far beyond guessing within a 2-minute life,
    # and it keeps the QR sparse.
    return base64.urlsafe_b64encode(digest[:12]).decode("ascii").rstrip("=")


def issue(commission_id: uuid.UUID) -> tuple[str, datetime, int]:
    """Make a ticket for this commission. Returns (token, expires_at, ttl)."""
    ttl = settings.qr_ttl_seconds
    expires_at = datetime.now(timezone.utc) + timedelta(seconds=ttl)
    body = (
        f"{PREFIX}.{commission_id.hex}."
        f"{int(expires_at.timestamp())}.{secrets.token_urlsafe(6)}"
    )
    return f"{body}.{_sign(body)}", expires_at, ttl


def read(token: str) -> uuid.UUID:
    """Check a scanned ticket and return the commission it names."""
    parts = token.strip().split(".")
    if len(parts) != 5 or parts[0] != PREFIX:
        raise InvalidTicket("This is not a Qatra code.")

    body = ".".join(parts[:4])
    if not hmac.compare_digest(_sign(body), parts[4]):
        raise InvalidTicket("This code is not genuine.")

    try:
        expires_at = int(parts[2])
        commission_id = uuid.UUID(hex=parts[1])
    except ValueError as exc:
        raise InvalidTicket("This code is damaged.") from exc

    if datetime.now(timezone.utc).timestamp() > expires_at:
        raise InvalidTicket("This code has expired. Ask for a new one.")

    return commission_id
