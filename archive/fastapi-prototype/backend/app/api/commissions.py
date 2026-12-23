"""A site owner's collection requests.

A commission is editable only while it is `onhold`. Once a collector has
accepted it, the volume and the site they agreed to are fixed — changing them
underneath a collector who is already driving over would be worse than making
the owner cancel and start again.
"""

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from geoalchemy2 import Geometry
from sqlalchemy import cast, func, select
from sqlalchemy.orm import Session

from .. import accounts, events, qr
from ..db import get_db
from ..deps import site_owner
from ..models import Collector, Commission, CommissionStatus, Location
from ..schemas import (
    CommissionIn,
    CommissionOut,
    CommissionUpdate,
    QrTicket,
)

router = APIRouter(prefix="/commissions", tags=["commissions"])

EDITABLE = CommissionStatus.onhold


def _rows(
    db: Session,
    owner_id: uuid.UUID,
    commission_id: uuid.UUID | None = None,
    status_filter: CommissionStatus | None = None,
):
    geom = cast(Location.coordinates, Geometry)
    stmt = (
        select(
            Commission,
            Location.name.label("location_name"),
            Location.formatted_address.label("location_address"),
            func.ST_Y(geom).label("latitude"),
            func.ST_X(geom).label("longitude"),
            Collector.first_name.label("collector_first"),
            Collector.last_name.label("collector_last"),
            Collector.phone_number.label("collector_phone"),
        )
        .join(Location, Location.id == Commission.location_id)
        .outerjoin(Collector, Collector.id == Commission.collector_id)
        .where(Commission.siteowner_id == owner_id)
        .order_by(Commission.created_at.desc())
    )
    if commission_id is not None:
        stmt = stmt.where(Commission.id == commission_id)
    if status_filter is not None:
        stmt = stmt.where(Commission.status == status_filter)
    return db.execute(stmt).all()


def _out(row) -> CommissionOut:
    c = row[0]
    name = (
        f"{row.collector_first} {row.collector_last}"
        if row.collector_first
        else None
    )
    return CommissionOut(
        id=c.id,
        status=c.status,
        volume=c.volume,
        location_id=c.location_id,
        location_name=row.location_name,
        location_address=row.location_address,
        latitude=row.latitude,
        longitude=row.longitude,
        collector_id=c.collector_id,
        collector_name=name,
        collector_phone=row.collector_phone,
        created_at=c.created_at,
        updated_at=c.updated_at,
    )


def _owned_location(db: Session, owner_id: uuid.UUID, location_id: uuid.UUID) -> None:
    exists = db.scalar(
        select(func.count())
        .select_from(Location)
        .where(Location.id == location_id, Location.siteowner_id == owner_id)
    )
    if not exists:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "Pick one of your own sites.",
        )


def _mine(db: Session, owner_id: uuid.UUID, commission_id: uuid.UUID) -> Commission:
    commission = db.scalar(
        select(Commission).where(
            Commission.id == commission_id,
            Commission.siteowner_id == owner_id,
        )
    )
    if commission is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such commission.")
    return commission


@router.get("", response_model=list[CommissionOut])
def list_commissions(
    status_filter: CommissionStatus | None = Query(default=None, alias="status"),
    owner: accounts.Account = Depends(site_owner),
    db: Session = Depends(get_db),
) -> list[CommissionOut]:
    return [_out(r) for r in _rows(db, owner.id, status_filter=status_filter)]


@router.post("", response_model=CommissionOut, status_code=status.HTTP_201_CREATED)
def create_commission(
    payload: CommissionIn,
    owner: accounts.Account = Depends(site_owner),
    db: Session = Depends(get_db),
) -> CommissionOut:
    _owned_location(db, owner.id, payload.location_id)

    commission = Commission(
        siteowner_id=owner.id,
        location_id=payload.location_id,
        volume=payload.volume,
        status=CommissionStatus.onhold,
    )
    db.add(commission)
    db.commit()
    # The pool a collector is watching just changed.
    events.hub.publish()

    return _out(_rows(db, owner.id, commission.id)[0])


@router.get("/{commission_id}", response_model=CommissionOut)
def get_commission(
    commission_id: uuid.UUID,
    owner: accounts.Account = Depends(site_owner),
    db: Session = Depends(get_db),
) -> CommissionOut:
    rows = _rows(db, owner.id, commission_id)
    if not rows:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such commission.")
    return _out(rows[0])


@router.patch("/{commission_id}", response_model=CommissionOut)
def update_commission(
    commission_id: uuid.UUID,
    payload: CommissionUpdate,
    owner: accounts.Account = Depends(site_owner),
    db: Session = Depends(get_db),
) -> CommissionOut:
    commission = _mine(db, owner.id, commission_id)
    if commission.status is not EDITABLE:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "A collector has already taken this on, so it can no longer be changed.",
        )

    if payload.location_id is not None:
        _owned_location(db, owner.id, payload.location_id)
        commission.location_id = payload.location_id
    if payload.volume is not None:
        commission.volume = round(payload.volume, 2)

    db.commit()
    # The pool a collector is watching just changed.
    events.hub.publish()
    return _out(_rows(db, owner.id, commission_id)[0])


@router.delete("/{commission_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_commission(
    commission_id: uuid.UUID,
    owner: accounts.Account = Depends(site_owner),
    db: Session = Depends(get_db),
) -> None:
    commission = _mine(db, owner.id, commission_id)
    if commission.status is not EDITABLE:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "A collector has already taken this on, so it can no longer be withdrawn.",
        )
    db.delete(commission)
    db.commit()
    # The pool a collector is watching just changed.
    events.hub.publish()


@router.post("/{commission_id}/qr", response_model=QrTicket)
def issue_qr(
    commission_id: uuid.UUID,
    owner: accounts.Account = Depends(site_owner),
    db: Session = Depends(get_db),
) -> QrTicket:
    """Mint a short-lived code for the collector to scan.

    Only while the commission is still onhold: once it has been collected or
    cancelled there is nothing left to hand over.
    """
    commission = _mine(db, owner.id, commission_id)
    if commission.status is not CommissionStatus.onhold:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "A code can only be shown while the commission is on hold.",
        )

    token, expires_at, ttl = qr.issue(commission.id)
    return QrTicket(
        token=token,
        expires_at=expires_at,
        expires_in=ttl,
        commission_id=commission.id,
    )
