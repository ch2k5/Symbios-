import enum
import uuid
from datetime import datetime

from geoalchemy2 import Geography
from sqlalchemy import (
    Boolean,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    func,
)

from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base


class Role(str, enum.Enum):
    """Which table an account lives in."""

    site_owner = "site_owner"
    collector = "collector"


class RequestStatus(str, enum.Enum):
    """Review state of a new account (schema.dbml: requests_status)."""

    reviewed = "reviewed"  # submitted, awaiting a decision
    accepted = "accepted"
    rejected = "rejected"


def _uuid_pk() -> Mapped[uuid.UUID]:
    return mapped_column(PGUUID(as_uuid=True), primary_key=True, default=uuid.uuid4)


class SiteOwner(Base):
    __tablename__ = "siteowner"

    id: Mapped[uuid.UUID] = _uuid_pk()
    phone_number: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)

    first_name: Mapped[str] = mapped_column(String(100), nullable=False)
    last_name: Mapped[str] = mapped_column(String(100), nullable=False)

    site_x: Mapped[float | None] = mapped_column("site_X", Float, nullable=True)
    site_y: Mapped[float | None] = mapped_column("site_Y", Float, nullable=True)

    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class Collector(Base):
    __tablename__ = "collector"

    id: Mapped[uuid.UUID] = _uuid_pk()
    phone_number: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)

    first_name: Mapped[str] = mapped_column(String(100), nullable=False)
    last_name: Mapped[str] = mapped_column(String(100), nullable=False)

    licenseplate: Mapped[str | None] = mapped_column(String(32), nullable=True)

    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class AccountRequest(Base):
    """One review request per new account (schema.dbml: requests)."""

    __tablename__ = "requests"

    user_id: Mapped[uuid.UUID] = mapped_column(
        PGUUID(as_uuid=True), primary_key=True
    )
    role: Mapped[Role] = mapped_column(
        Enum(Role, name="account_role", native_enum=True), nullable=False
    )
    status: Mapped[RequestStatus] = mapped_column(
        Enum(RequestStatus, name="requests_status", native_enum=True),
        nullable=False,
        default=RequestStatus.reviewed,
    )
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    decided_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )


class PhoneVerification(Base):
    """A one-time code sent to a phone number (FR-ACC-01, NFR-01).

    Not in schema.dbml: sign-in is by phone and code, so the codes need to live
    somewhere. Rows are short-lived and safe to purge.
    """

    __tablename__ = "phone_verification"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    phone_number: Mapped[str] = mapped_column(String(20), index=True, nullable=False)
    # Only the hash of the code is stored, never the code itself.
    code_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    purpose: Mapped[str] = mapped_column(String(16), nullable=False)  # signup | login
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    consumed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class Notification(Base):
    """Something the system wanted a human to know about.

    Written by the Celery worker, so the queue path is exercised by a real
    feature rather than a demo. No FK on user_id: it may point at either role
    table, exactly like `requests` in schema.dbml.
    """

    __tablename__ = "notification"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        PGUUID(as_uuid=True), index=True, nullable=True
    )
    role: Mapped[Role | None] = mapped_column(
        Enum(Role, name="account_role", native_enum=True), nullable=True
    )
    kind: Mapped[str] = mapped_column(String(40), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    read_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class DeviceToken(Base):
    """An Expo push token for one installation of the mobile app.

    One account can have several (phone + tablet, or a reinstall). Tokens are
    replaced rather than duplicated: the token string itself is unique.
    """

    __tablename__ = "device_token"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        PGUUID(as_uuid=True), index=True, nullable=False
    )
    role: Mapped[Role] = mapped_column(
        Enum(Role, name="account_role", native_enum=True), nullable=False
    )
    token: Mapped[str] = mapped_column(String(200), unique=True, nullable=False)
    platform: Mapped[str | None] = mapped_column(String(16), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    last_seen_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class CommissionStatus(str, enum.Enum):
    """commision_status in schema.dbml."""

    onhold = "onhold"
    accepted = "accepted"
    cancelled = "cancelled"
    finished = "finished"


class Location(Base):
    """A site a site owner collects used oil at.

    `coordinates` is a PostGIS geography point (lon, lat) in WGS 84, which is
    what schema.dbml asks for and what distance queries will need later.
    `google_place_id` is kept unique so the same place cannot be registered
    twice; it is null when the owner dropped a pin instead of picking a result.
    """

    __tablename__ = "location"

    id: Mapped[uuid.UUID] = mapped_column(
        PGUUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    siteowner_id: Mapped[uuid.UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("siteowner.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )

    name: Mapped[str] = mapped_column(String(120), nullable=False)
    formatted_address: Mapped[str | None] = mapped_column(Text, nullable=True)
    google_place_id: Mapped[str | None] = mapped_column(
        String(255), unique=True, nullable=True
    )
    coordinates: Mapped[object] = mapped_column(
        Geography(geometry_type="POINT", srid=4326), nullable=False
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )


class Commission(Base):
    """A request to have oil collected from one location.

    Starts `onhold` with no collector. The owner may change or withdraw it
    only while it is still onhold — once a collector has accepted, the volume
    they agreed to must not move under them.
    """

    __tablename__ = "commission"

    id: Mapped[uuid.UUID] = mapped_column(
        PGUUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    siteowner_id: Mapped[uuid.UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("siteowner.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    collector_id: Mapped[uuid.UUID | None] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("collector.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    location_id: Mapped[uuid.UUID] = mapped_column(
        PGUUID(as_uuid=True),
        ForeignKey("location.id", ondelete="RESTRICT"),
        index=True,
        nullable=False,
    )

    volume: Mapped[float] = mapped_column(Float, nullable=False)
    status: Mapped[CommissionStatus] = mapped_column(
        Enum(CommissionStatus, name="commission_status", native_enum=True),
        default=CommissionStatus.onhold,
        nullable=False,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(),
        nullable=False,
    )
