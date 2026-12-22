"""A site owner's collection sites.

Every endpoint here is scoped to the signed-in owner: the account id comes
from the bearer token, never from the request body, so one owner can neither
see nor touch another's sites.
"""

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from geoalchemy2 import Geography, Geometry
from sqlalchemy import cast, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import accounts
from ..db import get_db
from ..deps import site_owner
from ..models import Commission, CommissionStatus, Location
from ..schemas import LocationIn, LocationOut

router = APIRouter(prefix="/locations", tags=["locations"])

#: Statuses that still need the site to exist.
LIVE_STATUSES = (CommissionStatus.onhold, CommissionStatus.accepted)


def _point(latitude: float, longitude: float):
    """A WGS 84 geography point. PostGIS takes longitude first."""
    return func.ST_SetSRID(func.ST_MakePoint(longitude, latitude), 4326)


def _columns():
    """Latitude and longitude read back out of the geography column."""
    geom = cast(Location.coordinates, Geometry)
    return func.ST_Y(geom).label("latitude"), func.ST_X(geom).label("longitude")


def _rows(db: Session, owner_id: uuid.UUID, location_id: uuid.UUID | None = None):
    lat, lon = _columns()
    live = (
        select(func.count())
        .select_from(Commission)
        .where(
            Commission.location_id == Location.id,
            Commission.status.in_(LIVE_STATUSES),
        )
        .correlate(Location)
        .scalar_subquery()
    )
    stmt = (
        select(Location, lat, lon, live.label("commission_count"))
        .where(Location.siteowner_id == owner_id)
        .order_by(Location.created_at.desc())
    )
    if location_id is not None:
        stmt = stmt.where(Location.id == location_id)
    return db.execute(stmt).all()


def _out(row) -> LocationOut:
    location = row[0]
    return LocationOut(
        id=location.id,
        name=location.name,
        formatted_address=location.formatted_address,
        google_place_id=location.google_place_id,
        latitude=row.latitude,
        longitude=row.longitude,
        created_at=location.created_at,
        commission_count=row.commission_count,
    )


@router.get("", response_model=list[LocationOut])
def list_locations(
    owner: accounts.Account = Depends(site_owner),
    db: Session = Depends(get_db),
) -> list[LocationOut]:
    return [_out(r) for r in _rows(db, owner.id)]


@router.post("", response_model=LocationOut, status_code=status.HTTP_201_CREATED)
def create_location(
    payload: LocationIn,
    owner: accounts.Account = Depends(site_owner),
    db: Session = Depends(get_db),
) -> LocationOut:
    location = Location(
        siteowner_id=owner.id,
        name=payload.name,
        formatted_address=payload.formatted_address,
        google_place_id=payload.google_place_id or None,
        coordinates=_point(payload.latitude, payload.longitude),
    )
    db.add(location)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "That place is already registered as a site.",
        ) from exc

    return _out(_rows(db, owner.id, location.id)[0])


@router.get("/{location_id}", response_model=LocationOut)
def get_location(
    location_id: uuid.UUID,
    owner: accounts.Account = Depends(site_owner),
    db: Session = Depends(get_db),
) -> LocationOut:
    rows = _rows(db, owner.id, location_id)
    if not rows:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such site.")
    return _out(rows[0])


@router.put("/{location_id}", response_model=LocationOut)
def update_location(
    location_id: uuid.UUID,
    payload: LocationIn,
    owner: accounts.Account = Depends(site_owner),
    db: Session = Depends(get_db),
) -> LocationOut:
    location = db.scalar(
        select(Location).where(
            Location.id == location_id, Location.siteowner_id == owner.id
        )
    )
    if location is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such site.")

    location.name = payload.name
    location.formatted_address = payload.formatted_address
    location.google_place_id = payload.google_place_id or None
    location.coordinates = _point(payload.latitude, payload.longitude)

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "That place is already registered as a site.",
        ) from exc

    return _out(_rows(db, owner.id, location_id)[0])


@router.delete("/{location_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_location(
    location_id: uuid.UUID,
    owner: accounts.Account = Depends(site_owner),
    db: Session = Depends(get_db),
) -> None:
    location = db.scalar(
        select(Location).where(
            Location.id == location_id, Location.siteowner_id == owner.id
        )
    )
    if location is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such site.")

    # A finished commission is a record of what happened there, so the site
    # cannot simply vanish from under it. Live ones block deletion outright.
    live = db.scalar(
        select(func.count())
        .select_from(Commission)
        .where(
            Commission.location_id == location_id,
            Commission.status.in_(LIVE_STATUSES),
        )
    )
    if live:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "This site has a collection in progress. Cancel it first.",
        )

    past = db.scalar(
        select(func.count())
        .select_from(Commission)
        .where(Commission.location_id == location_id)
    )
    if past:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "This site has past collections, so it cannot be deleted.",
        )

    db.delete(location)
    db.commit()
