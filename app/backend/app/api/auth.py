"""Phone sign-up and sign-in for the mobile app (M-03, M-04).

Flow, per FR-ACC-01 / FR-ACC-03:

    POST /auth/signup   name + role (+ role fields) -> account created inactive
    POST /auth/login    known number                -> code sent
    POST /auth/resend   same number                 -> code sent again
    POST /auth/verify   number + code               -> access token + account
    GET  /auth/me       bearer token                -> account and review state

A new account is created with is_active = false and a `requests` row with
status "reviewed". The app shows the under-review screen until a reviewer
accepts it.
"""

import logging
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import accounts, security, sms
from ..config import settings
from ..db import get_db
from ..deps import current_account
from ..models import (
    AccountRequest,
    Collector,
    DeviceToken,
    PhoneVerification,
    RequestStatus,
    Role,
    SiteOwner,
)
from ..tasks import notify_new_account
from ..schemas import (
    AccountOut,
    CodeChallenge,
    LoginRequest,
    PushTokenIn,
    Session as SessionOut,
    SignupRequest,
    VerifyRequest,
)

log = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])

ACCOUNT_NOT_FOUND = (
    "No account uses this number. Create one, or ask your employer to add you."
)


# --------------------------------------------------------------------- helpers


def _issue_code(db: Session, phone_number: str, purpose: str) -> CodeChallenge:
    """Create and send a one-time code, respecting the resend and rate limits."""
    nowish = security.now()

    recent = db.scalars(
        select(PhoneVerification)
        .where(
            PhoneVerification.phone_number == phone_number,
            PhoneVerification.created_at >= nowish - timedelta(hours=1),
        )
        .order_by(PhoneVerification.created_at.desc())
    ).all()

    if len(recent) >= settings.otp_max_sends_per_hour:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Too many codes requested. Try again in an hour.",
        )

    if recent:
        since = (nowish - recent[0].created_at).total_seconds()
        if since < settings.otp_resend_seconds:
            raise HTTPException(
                status.HTTP_429_TOO_MANY_REQUESTS,
                f"Wait {int(settings.otp_resend_seconds - since)}s before asking "
                "for a new code.",
            )

    # Any earlier code for this number stops working.
    for row in recent:
        if row.consumed_at is None:
            row.consumed_at = nowish

    code = security.generate_code()
    db.add(
        PhoneVerification(
            phone_number=phone_number,
            code_hash=security.hash_code(phone_number, code),
            purpose=purpose,
            expires_at=nowish + timedelta(seconds=settings.otp_ttl_seconds),
        )
    )
    db.commit()

    sms.send_code(phone_number, code)

    return CodeChallenge(
        phone_number=phone_number,
        purpose=purpose,  # type: ignore[arg-type]
        expires_in=settings.otp_ttl_seconds,
        resend_in=settings.otp_resend_seconds,
        debug_code=code if settings.expose_otp else None,
    )


def _account_out(db: Session, role: Role, account: accounts.Account) -> AccountOut:
    request = accounts.latest_request(db, account.id)
    return AccountOut.model_validate(accounts.to_out_dict(account, role, request))


# ---------------------------------------------------------------------- signup


@router.post("/signup", response_model=CodeChallenge, status_code=status.HTTP_201_CREATED)
def signup(payload: SignupRequest, db: Session = Depends(get_db)) -> CodeChallenge:
    if accounts.find_by_phone(db, payload.phone_number) is not None:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "This number already has an account. Sign in instead.",
        )

    if payload.role is Role.site_owner:
        account: accounts.Account = SiteOwner(
            phone_number=payload.phone_number,
            first_name=payload.first_name,
            last_name=payload.last_name,
            site_x=payload.site_x,
            site_y=payload.site_y,
            is_active=False,
        )
    else:
        account = Collector(
            phone_number=payload.phone_number,
            first_name=payload.first_name,
            last_name=payload.last_name,
            licenseplate=payload.licenseplate,
            is_active=False,
        )

    db.add(account)
    try:
        db.flush()
        db.add(
            AccountRequest(
                user_id=account.id,
                role=payload.role,
                status=RequestStatus.reviewed,
            )
        )
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "This number already has an account. Sign in instead.",
        ) from None

    log.info("account created %s role=%s (inactive)", account.id, payload.role.value)

    # Tell whoever reviews accounts, via the queue (never blocks sign-up).
    try:
        notify_new_account.delay(
            str(account.id),
            payload.role.value,
            f"{payload.first_name} {payload.last_name}",
        )
    except Exception:  # noqa: BLE001 - broker trouble must not fail sign-up
        log.exception("could not queue review notification for %s", account.id)

    return _issue_code(db, payload.phone_number, "signup")


# ----------------------------------------------------------------------- login


@router.post("/login", response_model=CodeChallenge)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> CodeChallenge:
    if accounts.find_by_phone(db, payload.phone_number) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, ACCOUNT_NOT_FOUND)
    return _issue_code(db, payload.phone_number, "login")


@router.post("/resend", response_model=CodeChallenge)
def resend(payload: LoginRequest, db: Session = Depends(get_db)) -> CodeChallenge:
    found = accounts.find_by_phone(db, payload.phone_number)
    purpose = "login" if found else "signup"
    if not found:
        # Resending for a half-finished sign-up is only valid if a code exists.
        has_history = db.scalar(
            select(PhoneVerification.id)
            .where(PhoneVerification.phone_number == payload.phone_number)
            .limit(1)
        )
        if not has_history:
            raise HTTPException(status.HTTP_404_NOT_FOUND, ACCOUNT_NOT_FOUND)
    return _issue_code(db, payload.phone_number, purpose)


# ---------------------------------------------------------------------- verify


@router.post("/verify", response_model=SessionOut)
def verify(payload: VerifyRequest, db: Session = Depends(get_db)) -> SessionOut:
    nowish = security.now()

    challenge = db.scalar(
        select(PhoneVerification)
        .where(
            PhoneVerification.phone_number == payload.phone_number,
            PhoneVerification.consumed_at.is_(None),
        )
        .order_by(PhoneVerification.created_at.desc())
        .limit(1)
    )

    if challenge is None:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "Ask for a code first."
        )

    if challenge.expires_at <= nowish:
        challenge.consumed_at = nowish
        db.commit()
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "This code has expired. Ask for a new one."
        )

    if challenge.attempts >= settings.otp_max_attempts:
        challenge.consumed_at = nowish
        db.commit()
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Too many wrong codes. Ask for a new one.",
        )

    if not security.verify_code(
        payload.phone_number, payload.code, challenge.code_hash
    ):
        challenge.attempts += 1
        left = settings.otp_max_attempts - challenge.attempts
        db.commit()
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"Wrong code. {left} attempt{'s' if left != 1 else ''} left."
            if left > 0
            else "Wrong code. Ask for a new one.",
        )

    found = accounts.find_by_phone(db, payload.phone_number)
    if found is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, ACCOUNT_NOT_FOUND)
    role, account = found

    challenge.consumed_at = nowish
    db.commit()

    token, expires_in = security.create_access_token(account.id, role)
    return SessionOut(
        access_token=token,
        expires_in=expires_in,
        account=_account_out(db, role, account),
    )


# -------------------------------------------------------------------------- me


@router.get("/me", response_model=AccountOut)
def me(
    resolved: tuple[Role, accounts.Account] = Depends(current_account),
    db: Session = Depends(get_db),
) -> AccountOut:
    role, account = resolved
    return _account_out(db, role, account)


# --------------------------------------------------------------- push tokens


@router.put("/push-token", status_code=status.HTTP_204_NO_CONTENT)
def register_push_token(
    payload: PushTokenIn,
    resolved: tuple[Role, accounts.Account] = Depends(current_account),
    db: Session = Depends(get_db),
) -> None:
    """Register this installation for push.

    Idempotent: the same token re-sent only refreshes `last_seen_at`. A token
    that moved to another account is reassigned, which is what happens when
    two people share a handset.
    """
    role, account = resolved

    existing = db.scalar(
        select(DeviceToken).where(DeviceToken.token == payload.token)
    )
    if existing is None:
        db.add(
            DeviceToken(
                user_id=account.id,
                role=role,
                token=payload.token,
                platform=payload.platform,
            )
        )
    else:
        existing.user_id = account.id
        existing.role = role
        existing.platform = payload.platform or existing.platform
        existing.last_seen_at = security.now()

    db.commit()


@router.delete("/push-token", status_code=status.HTTP_204_NO_CONTENT)
def forget_push_token(
    payload: PushTokenIn,
    resolved: tuple[Role, accounts.Account] = Depends(current_account),
    db: Session = Depends(get_db),
) -> None:
    """Drop the token on sign-out, so the next user does not get these pushes."""
    _, account = resolved
    db.execute(
        delete(DeviceToken).where(
            DeviceToken.token == payload.token,
            DeviceToken.user_id == account.id,
        )
    )
    db.commit()
