"""Shared FastAPI dependencies."""

import uuid

from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from . import accounts, security
from .config import settings
from .db import get_db
from .models import Role

bearer_scheme = HTTPBearer(auto_error=False)


def current_account(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> tuple[Role, accounts.Account]:
    """Resolve the bearer token to an account. Does not check is_active."""
    if credentials is None:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Sign in to continue.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        payload = security.decode_access_token(credentials.credentials)
        role = Role(payload["role"])
        account_id = uuid.UUID(payload["sub"])
    except (security.InvalidToken, KeyError, ValueError) as exc:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Your session has expired. Sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    account = accounts.get_by_id(db, role, account_id)
    if account is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Account no longer exists.")
    return role, account


def active_account(
    resolved: tuple[Role, accounts.Account] = Depends(current_account),
) -> tuple[Role, accounts.Account]:
    """Like current_account, but refuses accounts still under review."""
    _, account = resolved
    if not account.is_active:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Your account is still under review.",
        )
    return resolved


def require_admin(x_admin_token: str = Header(default="")) -> None:
    """Placeholder gate for the review endpoints.

    Real government/admin sign-in is email + password on the web (A-10) and is
    not built yet. Until then these endpoints need a shared token so they are
    not open to the internet.
    """
    expected = settings.admin_token
    if not expected or x_admin_token != expected:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin token required.")


def site_owner(
    resolved: tuple[Role, accounts.Account] = Depends(active_account),
) -> accounts.Account:
    """An active site owner. Sites and commissions belong to them alone."""
    role, account = resolved
    if role is not Role.site_owner:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Only site owners can do this.",
        )
    return account


def collector_account(
    resolved: tuple[Role, accounts.Account] = Depends(active_account),
) -> accounts.Account:
    """An active collector. The board and the accept button are theirs alone."""
    role, account = resolved
    if role is not Role.collector:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Only collectors can do this.",
        )
    return account
