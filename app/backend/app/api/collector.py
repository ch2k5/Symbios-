"""What a collector sees: open commissions near them, and the one they took.

The list is the collector's side of the market, so it is read from the replica
and kept narrow — only commissions that are still on hold and unclaimed.
Accepting is a write, and is written so that two collectors tapping at the
same moment cannot both win.
"""

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from geoalchemy2 import Geography, Geometry
from sqlalchemy import and_, cast, func, select, update
from sqlalchemy.orm import Session

from .. import accounts, events, routing
from ..db import get_db, get_read_db
from ..deps import collector_account
from ..models import Commission, CommissionStatus, Location, SiteOwner
from ..schemas import OpenCommission, RouteOut

router = APIRouter(prefix="/collector", tags=["collector"])


def point(latitude: float, longitude: float):
    """A geography point. PostGIS takes longitude first."""
    return cast(
        func.ST_SetSRID(func.ST_MakePoint(longitude, latitude), 4326), Geography
    )


def open_commissions_query(
    latitude: float,
    longitude: float,
    radius_km: float,
    min_volume: float | None,
    max_volume: float | None,
):
    """Commissions still going begging, nearest first."""
    here = point(latitude, longitude)
    distance = func.ST_Distance(Location.coordinates, here).label("distance_m")
    geom = cast(Location.coordinates, Geometry)

    stmt = (
        select(
            Commission.id,
            Commission.volume,
            Commission.created_at,
            Location.id.label("location_id"),
            Location.name.label("location_name"),
            Location.formatted_address.label("location_address"),
            func.ST_Y(geom).label("latitude"),
            func.ST_X(geom).label("longitude"),
            SiteOwner.first_name.label("owner_first"),
            SiteOwner.last_name.label("owner_last"),
            distance,
        )
        .join(Location, Location.id == Commission.location_id)
        .join(SiteOwner, SiteOwner.id == Commission.siteowner_id)
        .where(
            Commission.status == CommissionStatus.onhold,
            Commission.collector_id.is_(None),
            # ST_DWithin uses the spatial index; ST_Distance alone would not.
            func.ST_DWithin(Location.coordinates, here, radius_km * 1000),
        )
        .order_by(distance)
    )

    if min_volume is not None:
        stmt = stmt.where(Commission.volume >= min_volume)
    if max_volume is not None:
        stmt = stmt.where(Commission.volume <= max_volume)

    return stmt


def to_open(row) -> OpenCommission:
    return OpenCommission(
        id=row.id,
        volume=row.volume,
        created_at=row.created_at,
        location_id=row.location_id,
        location_name=row.location_name,
        location_address=row.location_address,
        latitude=row.latitude,
        longitude=row.longitude,
        owner_name=f"{row.owner_first} {row.owner_last}",
        distance_m=round(row.distance_m),
    )


def list_open(
    db: Session,
    latitude: float,
    longitude: float,
    radius_km: float,
    min_volume: float | None,
    max_volume: float | None,
    limit: int = 100,
) -> list[OpenCommission]:
    stmt = open_commissions_query(
        latitude, longitude, radius_km, min_volume, max_volume
    ).limit(limit)
    return [to_open(r) for r in db.execute(stmt).all()]


@router.get("/available", response_model=list[OpenCommission])
def available(
    lat: float = Query(ge=-90, le=90),
    lng: float = Query(ge=-180, le=180),
    radius_km: float = Query(default=25, gt=0, le=500),
    min_volume: float | None = Query(default=None, ge=0),
    max_volume: float | None = Query(default=None, ge=0),
    limit: int = Query(default=100, ge=1, le=200),
    _: accounts.Account = Depends(collector_account),
    db: Session = Depends(get_read_db),  # replica
) -> list[OpenCommission]:
    return list_open(db, lat, lng, radius_km, min_volume, max_volume, limit)


@router.post("/commissions/{commission_id}/accept", response_model=OpenCommission)
def accept(
    commission_id: uuid.UUID,
    lat: float = Query(ge=-90, le=90),
    lng: float = Query(ge=-180, le=180),
    me: accounts.Account = Depends(collector_account),
    db: Session = Depends(get_db),  # primary
) -> OpenCommission:
    """Claim a commission.

    The claim is a single conditional UPDATE: whoever matches the row while it
    is still on hold and unclaimed wins, and the loser is told plainly rather
    than finding out at the site.
    """
    claimed = db.execute(
        update(Commission)
        .where(
            and_(
                Commission.id == commission_id,
                Commission.status == CommissionStatus.onhold,
                Commission.collector_id.is_(None),
            )
        )
        .values(collector_id=me.id, status=CommissionStatus.accepted)
        .returning(Commission.id)
    ).first()

    if claimed is None:
        db.rollback()
        exists = db.get(Commission, commission_id)
        raise HTTPException(
            status.HTTP_404_NOT_FOUND if exists is None else status.HTTP_409_CONFLICT,
            "No such collection."
            if exists is None
            else "Another collector took this one first.",
        )

    db.commit()

    # It has left the pool: tell everyone still looking at the list.
    events.hub.publish()

    row = db.execute(
        select(
            Commission.id,
            Commission.volume,
            Commission.created_at,
            Location.id.label("location_id"),
            Location.name.label("location_name"),
            Location.formatted_address.label("location_address"),
            func.ST_Y(cast(Location.coordinates, Geometry)).label("latitude"),
            func.ST_X(cast(Location.coordinates, Geometry)).label("longitude"),
            SiteOwner.first_name.label("owner_first"),
            SiteOwner.last_name.label("owner_last"),
            func.ST_Distance(Location.coordinates, point(lat, lng)).label(
                "distance_m"
            ),
        )
        .join(Location, Location.id == Commission.location_id)
        .join(SiteOwner, SiteOwner.id == Commission.siteowner_id)
        .where(Commission.id == commission_id)
    ).one()

    return to_open(row)


@router.get("/commissions/{commission_id}/route", response_model=RouteOut)
def route_to(
    commission_id: uuid.UUID,
    lat: float = Query(ge=-90, le=90),
    lng: float = Query(ge=-180, le=180),
    me: accounts.Account = Depends(collector_account),
    db: Session = Depends(get_read_db),
) -> RouteOut:
    """The line to drive, from where the collector is to the site."""
    row = db.execute(
        select(
            func.ST_Y(cast(Location.coordinates, Geometry)).label("latitude"),
            func.ST_X(cast(Location.coordinates, Geometry)).label("longitude"),
            Commission.collector_id,
            Commission.status,
        )
        .join(Location, Location.id == Commission.location_id)
        .where(Commission.id == commission_id)
    ).first()

    if row is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No such collection.")
    if row.collector_id != me.id:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "This collection is not yours."
        )

    found = routing.route((lat, lng), (row.latitude, row.longitude))
    return RouteOut(
        **found,
        destination_latitude=row.latitude,
        destination_longitude=row.longitude,
    )


@router.get("/mine", response_model=list[OpenCommission])
def mine(
    lat: float = Query(ge=-90, le=90),
    lng: float = Query(ge=-180, le=180),
    me: accounts.Account = Depends(collector_account),
    db: Session = Depends(get_read_db),
) -> list[OpenCommission]:
    """Collections this collector has taken on and not yet finished."""
    geom = cast(Location.coordinates, Geometry)
    rows = db.execute(
        select(
            Commission.id,
            Commission.volume,
            Commission.created_at,
            Location.id.label("location_id"),
            Location.name.label("location_name"),
            Location.formatted_address.label("location_address"),
            func.ST_Y(geom).label("latitude"),
            func.ST_X(geom).label("longitude"),
            SiteOwner.first_name.label("owner_first"),
            SiteOwner.last_name.label("owner_last"),
            func.ST_Distance(Location.coordinates, point(lat, lng)).label(
                "distance_m"
            ),
        )
        .join(Location, Location.id == Commission.location_id)
        .join(SiteOwner, SiteOwner.id == Commission.siteowner_id)
        .where(
            Commission.collector_id == me.id,
            Commission.status == CommissionStatus.accepted,
        )
        .order_by(Commission.updated_at.desc())
    ).all()
    return [to_open(r) for r in rows]
