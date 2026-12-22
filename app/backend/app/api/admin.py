"""Account review — the console's API.

Stands in for the supervisor screens (S-xx) until government sign-in exists.
Guarded by the X-Admin-Token header.

Site owners and collectors live in separate tables (schema.dbml), so the list
is built from a UNION of the two, joined to `requests`. That keeps filtering,
sorting and paging in one query instead of merging two result sets in Python.
"""

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import String, func, literal, or_, select, union_all
from sqlalchemy.orm import Session

from .. import accounts
from ..db import get_db, get_read_db
from ..deps import require_admin
from ..models import AccountRequest, Collector, RequestStatus, Role, SiteOwner
from ..schemas import (
    AccountOut,
    AccountRequestDetail,
    AccountRequestRow,
    Page,
    ReviewDecision,
)
from ..security import now
from ..tasks import notify_decision

router = APIRouter(
    prefix="/admin",
    tags=["admin"],
    dependencies=[Depends(require_admin)],
)

SortField = Literal["created_at", "name", "status"]


def _accounts_union():
    """One row per account, whichever table it lives in."""
    owners = select(
        SiteOwner.id.label("user_id"),
        literal(Role.site_owner.value, String).label("role_value"),
        SiteOwner.phone_number.label("phone_number"),
        SiteOwner.first_name.label("first_name"),
        SiteOwner.last_name.label("last_name"),
        SiteOwner.is_active.label("is_active"),
        SiteOwner.created_at.label("account_created_at"),
    )
    collectors = select(
        Collector.id.label("user_id"),
        literal(Role.collector.value, String).label("role_value"),
        Collector.phone_number.label("phone_number"),
        Collector.first_name.label("first_name"),
        Collector.last_name.label("last_name"),
        Collector.is_active.label("is_active"),
        Collector.created_at.label("account_created_at"),
    )
    return union_all(owners, collectors).subquery("accounts")


@router.get("/requests", response_model=Page[AccountRequestRow])
def list_requests(
    status_filter: RequestStatus | None = Query(default=None, alias="status"),
    role: Role | None = Query(default=None),
    q: str | None = Query(default=None, description="Name or phone number"),
    is_active: bool | None = Query(default=None),
    sort: SortField = Query(default="created_at"),
    order: Literal["asc", "desc"] = Query(default="desc"),
    limit: int = Query(default=25, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_read_db),  # replica
) -> Page[AccountRequestRow]:
    acc = _accounts_union()

    base = select(
        AccountRequest.user_id,
        AccountRequest.status,
        AccountRequest.reason,
        AccountRequest.created_at,
        AccountRequest.decided_at,
        acc.c.role_value,
        acc.c.phone_number,
        acc.c.first_name,
        acc.c.last_name,
        acc.c.is_active,
    ).join(acc, acc.c.user_id == AccountRequest.user_id)

    if status_filter is not None:
        base = base.where(AccountRequest.status == status_filter)
    if role is not None:
        base = base.where(acc.c.role_value == role.value)
    if is_active is not None:
        base = base.where(acc.c.is_active.is_(is_active))
    if q and q.strip():
        needle = f"%{q.strip()}%"
        base = base.where(
            or_(
                acc.c.first_name.ilike(needle),
                acc.c.last_name.ilike(needle),
                acc.c.phone_number.ilike(needle),
                (acc.c.first_name + " " + acc.c.last_name).ilike(needle),
            )
        )

    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0

    sort_column = {
        "created_at": AccountRequest.created_at,
        "name": acc.c.first_name,
        "status": AccountRequest.status,
    }[sort]
    base = base.order_by(
        sort_column.desc() if order == "desc" else sort_column.asc(),
        AccountRequest.user_id,  # stable tie-break, so paging never repeats
    )

    rows = db.execute(base.limit(limit).offset(offset)).all()

    items = [
        AccountRequestRow(
            user_id=r.user_id,
            role=Role(r.role_value),
            status=r.status,
            reason=r.reason,
            created_at=r.created_at,
            decided_at=r.decided_at,
            phone_number=r.phone_number,
            first_name=r.first_name,
            last_name=r.last_name,
            is_active=r.is_active,
        )
        for r in rows
    ]

    return Page[AccountRequestRow](
        items=items, total=total, limit=limit, offset=offset
    )


@router.get("/requests/counts", response_model=dict[str, int])
def counts(db: Session = Depends(get_read_db)) -> dict[str, int]:
    """Totals per status, for the tab badges."""
    rows = db.execute(
        select(AccountRequest.status, func.count()).group_by(AccountRequest.status)
    ).all()
    out = {s.value: 0 for s in RequestStatus}
    for value, count in rows:
        out[value.value if hasattr(value, "value") else str(value)] = count
    out["all"] = sum(out[s.value] for s in RequestStatus)
    return out


@router.get("/requests/{user_id}", response_model=AccountRequestDetail)
def get_request(
    user_id: uuid.UUID,
    db: Session = Depends(get_read_db),
) -> AccountRequestDetail:
    request = db.get(AccountRequest, user_id)
    if request is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No review request for this id.")

    account = accounts.get_by_id(db, request.role, user_id)
    if account is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Account not found.")

    return AccountRequestDetail(
        user_id=user_id,
        role=request.role,
        status=request.status,
        reason=request.reason,
        created_at=request.created_at,
        decided_at=request.decided_at,
        phone_number=account.phone_number,
        first_name=account.first_name,
        last_name=account.last_name,
        is_active=account.is_active,
        account_created_at=account.created_at,
        licenseplate=getattr(account, "licenseplate", None),
        site_x=getattr(account, "site_x", None),
        site_y=getattr(account, "site_y", None),
    )


@router.post("/requests/{user_id}/decision", response_model=AccountOut)
def decide(
    user_id: uuid.UUID,
    decision: ReviewDecision,
    db: Session = Depends(get_db),  # primary
) -> AccountOut:
    request = db.get(AccountRequest, user_id)
    if request is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No review request for this id.")

    account = accounts.get_by_id(db, request.role, user_id)
    if account is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Account not found.")

    accepted = decision.status is RequestStatus.accepted
    changed = request.status != decision.status or account.is_active != accepted

    request.status = decision.status
    request.reason = decision.reason
    request.decided_at = now()
    account.is_active = accepted

    db.commit()
    db.refresh(account)
    db.refresh(request)

    # Tell the phone. Queued, so a slow push service never blocks the console.
    if changed:
        try:
            notify_decision.delay(
                str(user_id),
                request.role.value,
                decision.status.value,
                decision.reason,
            )
        except Exception:  # noqa: BLE001 - broker trouble must not fail the decision
            pass

    return AccountOut.model_validate(
        accounts.to_out_dict(account, request.role, request)
    )
