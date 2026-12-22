import uuid
from datetime import datetime, timezone

from sqlalchemy import delete, func, select

from .celery_app import celery_app
from . import push
from .db import ReadSessionLocal, SessionLocal
from .models import (
    AccountRequest,
    DeviceToken,
    Notification,
    RequestStatus,
    Role,
)


@celery_app.task(name="app.tasks.heartbeat")
def heartbeat() -> dict:
    """Trivial periodic task, useful to confirm beat + worker are alive."""
    return {"pong": datetime.now(timezone.utc).isoformat()}


@celery_app.task(name="app.tasks.notify_new_account", bind=True, max_retries=3)
def notify_new_account(self, user_id: str, role: str, display_name: str) -> dict:
    """Queue a note for whoever reviews new accounts (FR-SIT-05 / US-S-09).

    Sent on sign-up. Today it writes a row; later it can also push to the
    supervisor's device or send an email.
    """
    try:
        with SessionLocal() as db:
            db.add(
                Notification(
                    user_id=uuid.UUID(user_id),
                    role=Role(role),
                    kind="account_awaiting_review",
                    body=f"{display_name} signed up as {role.replace('_', ' ')} "
                    f"and is waiting for review.",
                )
            )
            db.commit()
    except Exception as exc:  # noqa: BLE001 - retry transient DB problems
        raise self.retry(exc=exc, countdown=10) from exc

    return {"user_id": user_id, "role": role}


@celery_app.task(name="app.tasks.count_pending_reviews")
def count_pending_reviews() -> int:
    """Read-only task: runs against the replica."""
    with ReadSessionLocal() as read_db:
        return (
            read_db.scalar(
                select(func.count())
                .select_from(AccountRequest)
                .where(AccountRequest.status == RequestStatus.reviewed)
            )
            or 0
        )


DECISION_MESSAGES = {
    "accepted": (
        "Your account is active",
        "A supervisor accepted your account. Open Qatra to get started.",
    ),
    "rejected": (
        "Your account was not accepted",
        "A supervisor reviewed your details. Open Qatra to see why.",
    ),
}


@celery_app.task(name="app.tasks.notify_decision", bind=True, max_retries=3)
def notify_decision(
    self, user_id: str, role: str, decision: str, reason: str | None = None
) -> dict:
    """Tell the phone that its account was accepted or rejected.

    Writes the in-app notification first (that must not be lost), then pushes
    to every device registered for the account. Dead tokens are deleted.
    """
    uid = uuid.UUID(user_id)
    title, body = DECISION_MESSAGES.get(
        decision, ("Account update", "Your account was updated.")
    )
    if decision == "rejected" and reason:
        body = f"Reason: {reason}"

    try:
        with SessionLocal() as db:
            db.add(
                Notification(
                    user_id=uid,
                    role=Role(role),
                    kind=f"account_{decision}",
                    body=body,
                )
            )
            db.commit()

            tokens = list(
                db.scalars(select(DeviceToken.token).where(DeviceToken.user_id == uid))
            )
    except Exception as exc:  # noqa: BLE001 - retry transient DB problems
        raise self.retry(exc=exc, countdown=10) from exc

    dead = push.send(
        tokens,
        title=title,
        body=body,
        data={"type": "account_decision", "decision": decision, "user_id": user_id},
    )

    if dead:
        with SessionLocal() as db:
            db.execute(delete(DeviceToken).where(DeviceToken.token.in_(dead)))
            db.commit()

    return {"user_id": user_id, "decision": decision, "pushed": len(tokens) - len(dead)}
