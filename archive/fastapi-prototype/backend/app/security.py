"""Token issuing and one-time-code hashing."""

import hashlib
import hmac
import secrets
import uuid
from datetime import datetime, timedelta, timezone

import jwt

from .config import settings
from .models import Role


def now() -> datetime:
    return datetime.now(timezone.utc)


# ------------------------------------------------------------------ one-time codes


def generate_code() -> str:
    """A zero-padded numeric code, e.g. '042913'."""
    upper = 10**settings.otp_length
    return str(secrets.randbelow(upper)).zfill(settings.otp_length)


def hash_code(phone_number: str, code: str) -> str:
    """HMAC of the code, keyed by the app secret and bound to the number."""
    msg = f"{phone_number}:{code}".encode()
    return hmac.new(settings.jwt_secret.encode(), msg, hashlib.sha256).hexdigest()


def verify_code(phone_number: str, code: str, code_hash: str) -> bool:
    return hmac.compare_digest(hash_code(phone_number, code), code_hash)


# ------------------------------------------------------------------ access tokens


def create_access_token(account_id: uuid.UUID, role: Role) -> tuple[str, int]:
    """Return (token, seconds_until_expiry)."""
    ttl = timedelta(minutes=settings.access_token_ttl_minutes)
    issued = now()
    payload = {
        "sub": str(account_id),
        "role": role.value,
        "iat": int(issued.timestamp()),
        "exp": int((issued + ttl).timestamp()),
    }
    token = jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)
    return token, int(ttl.total_seconds())


class InvalidToken(Exception):
    pass


def decode_access_token(token: str) -> dict:
    try:
        return jwt.decode(
            token, settings.jwt_secret, algorithms=[settings.jwt_algorithm]
        )
    except jwt.PyJWTError as exc:
        raise InvalidToken(str(exc)) from exc
