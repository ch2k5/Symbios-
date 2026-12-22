"""Account lookup across the two role tables.

schema.dbml keeps site owners and collectors in separate tables, each with a
unique phone number. A phone number must identify exactly one account overall,
so uniqueness across the two tables is enforced here (each table also has its
own UNIQUE constraint, which catches the race).
"""

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import AccountRequest, Collector, RequestStatus, Role, SiteOwner

Account = SiteOwner | Collector

MODEL_FOR_ROLE: dict[Role, type[Account]] = {
    Role.site_owner: SiteOwner,
    Role.collector: Collector,
}


def role_of(account: Account) -> Role:
    return Role.site_owner if isinstance(account, SiteOwner) else Role.collector


def find_by_phone(db: Session, phone_number: str) -> tuple[Role, Account] | None:
    for role, model in MODEL_FOR_ROLE.items():
        found = db.scalar(select(model).where(model.phone_number == phone_number))
        if found is not None:
            return role, found
    return None


def get_by_id(db: Session, role: Role, account_id: uuid.UUID) -> Account | None:
    return db.get(MODEL_FOR_ROLE[role], account_id)


def latest_request(db: Session, account_id: uuid.UUID) -> AccountRequest | None:
    return db.get(AccountRequest, account_id)


def to_out_dict(
    account: Account, role: Role, request: AccountRequest | None
) -> dict:
    """Flatten an account + its review row into the AccountOut shape."""
    data = {
        "id": account.id,
        "role": role,
        "phone_number": account.phone_number,
        "first_name": account.first_name,
        "last_name": account.last_name,
        "is_active": account.is_active,
        "created_at": account.created_at,
        "review_status": request.status if request else None,
        "review_reason": request.reason if request else None,
        "site_x": getattr(account, "site_x", None),
        "site_y": getattr(account, "site_y", None),
        "licenseplate": getattr(account, "licenseplate", None),
    }
    return data


def pending_status(account: Account, request: AccountRequest | None) -> RequestStatus:
    if request is not None:
        return request.status
    return RequestStatus.accepted if account.is_active else RequestStatus.reviewed
