import re
import uuid
from datetime import datetime
from typing import Annotated, Any, Generic, Literal, TypeVar

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from . import phone
from .models import CommissionStatus, RequestStatus, Role

# --------------------------------------------------------------------- shared

# Letters (any script, Arabic included), spaces, apostrophes and hyphens.
# [^\W\d_] is "word character, but not a digit or underscore".
NAME_RE = re.compile(r"^(?:[^\W\d_]|[' \-])+$", re.UNICODE)
HAS_LETTER_RE = re.compile(r"[^\W\d_]", re.UNICODE)
PLATE_RE = re.compile(r"^[0-9]{5,6}[ \-]?[0-9]{3}[ \-]?[0-9]{2}$")

Name = Annotated[str, Field(min_length=2, max_length=100)]


def _clean_name(value: str, field: str) -> str:
    value = " ".join(str(value).split())
    if len(value) < 2:
        raise ValueError(f"{field} must be at least 2 characters.")
    if not NAME_RE.match(value) or not HAS_LETTER_RE.search(value):
        raise ValueError(
            f"{field} may only contain letters, spaces, apostrophes and hyphens."
        )
    return value


class PhoneMixin(BaseModel):
    phone_number: str

    @field_validator("phone_number", mode="before")
    @classmethod
    def _normalize_phone(cls, v: Any) -> str:
        try:
            return phone.normalize(v)
        except phone.InvalidPhoneNumber as exc:
            raise ValueError(str(exc)) from exc


# --------------------------------------------------------------------- signup


class SignupRequest(PhoneMixin):
    """M-03 sign up. `role` decides which table the account is created in."""

    role: Role
    first_name: Name
    last_name: Name

    # Site owner only.
    site_x: float | None = Field(default=None, ge=-180, le=180)
    site_y: float | None = Field(default=None, ge=-90, le=90)

    # Collector only.
    licenseplate: str | None = Field(default=None, max_length=32)

    @field_validator("first_name")
    @classmethod
    def _first(cls, v: str) -> str:
        return _clean_name(v, "First name")

    @field_validator("last_name")
    @classmethod
    def _last(cls, v: str) -> str:
        return _clean_name(v, "Last name")

    @field_validator("licenseplate", mode="before")
    @classmethod
    def _plate(cls, v: Any) -> str | None:
        if v is None or str(v).strip() == "":
            return None
        value = " ".join(str(v).split()).upper()
        if not PLATE_RE.match(value):
            raise ValueError(
                "Enter the plate as it appears on the vehicle, e.g. 01234 116 16."
            )
        return value

    @model_validator(mode="after")
    def _role_fields(self) -> "SignupRequest":
        if self.role is Role.collector:
            if not self.licenseplate:
                raise ValueError("licenseplate: A collector must give a licence plate.")
            self.site_x = self.site_y = None
        else:
            self.licenseplate = None
            if (self.site_x is None) != (self.site_y is None):
                raise ValueError("site_y: Give both site coordinates, or neither.")
        return self


# ---------------------------------------------------------------------- login


class LoginRequest(PhoneMixin):
    """M-03 sign in: ask for a code to be sent."""


class CodeChallenge(BaseModel):
    """What M-03 returns: the number used and when a resend is allowed."""

    phone_number: str
    purpose: Literal["signup", "login"]
    expires_in: int = Field(description="Seconds until the code expires.")
    resend_in: int = Field(description="Seconds until a new code may be requested.")
    # Only populated when the API runs with DEBUG=true and no SMS gateway.
    debug_code: str | None = None


class VerifyRequest(PhoneMixin):
    """M-04: submit the code."""

    code: str = Field(min_length=4, max_length=8)

    @field_validator("code", mode="before")
    @classmethod
    def _digits(cls, v: Any) -> str:
        value = re.sub(r"\D", "", str(v))
        if len(value) < 4:
            raise ValueError("Enter the code you received.")
        return value


# ------------------------------------------------------------------- accounts


class AccountOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    role: Role
    phone_number: str
    first_name: str
    last_name: str
    is_active: bool
    created_at: datetime

    review_status: RequestStatus | None = None
    review_reason: str | None = None

    site_x: float | None = None
    site_y: float | None = None
    licenseplate: str | None = None


class Session(BaseModel):
    """What M-04 returns on success."""

    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int
    account: AccountOut


T = TypeVar("T")


class Page(BaseModel, Generic[T]):
    """One page of results, with enough to render a pager."""

    items: list[T]
    total: int
    limit: int
    offset: int


class AccountRequestRow(BaseModel):
    """A row in the console's review table: request + who it belongs to."""

    model_config = ConfigDict(from_attributes=True)

    user_id: uuid.UUID
    role: Role
    status: RequestStatus
    reason: str | None
    created_at: datetime
    decided_at: datetime | None

    phone_number: str
    first_name: str
    last_name: str
    is_active: bool


class AccountRequestDetail(AccountRequestRow):
    """Everything the console shows on the detail page."""

    account_created_at: datetime
    licenseplate: str | None = None
    site_x: float | None = None
    site_y: float | None = None


class PushTokenIn(BaseModel):
    token: str = Field(min_length=10, max_length=200)
    platform: str | None = Field(default=None, max_length=16)

    @field_validator("token")
    @classmethod
    def _expo_token(cls, v: str) -> str:
        if not v.startswith(("ExponentPushToken[", "ExpoPushToken[")):
            raise ValueError("Not an Expo push token.")
        return v


class ReviewDecision(BaseModel):
    status: Literal[RequestStatus.accepted, RequestStatus.rejected]
    reason: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def _reason_on_reject(self) -> "ReviewDecision":
        if self.status is RequestStatus.rejected and not (self.reason or "").strip():
            raise ValueError("reason: Give a reason when rejecting an account.")
        return self


# ------------------------------------------------------------------ infra/demo


class TaskRef(BaseModel):
    task_id: str


class TaskStatus(BaseModel):
    task_id: str
    state: str
    result: Any | None = None


class Health(BaseModel):
    status: str
    database: str
    replica: str
    broker: str


# ------------------------------------------------------------------ locations

#: Algeria's bounding box, give or take. Stops a mis-typed or swapped
#: coordinate pair from being stored as a site on the other side of the world.
LAT_MIN, LAT_MAX = 18.0, 38.0
LON_MIN, LON_MAX = -9.0, 12.5


class LocationIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    formatted_address: str | None = Field(default=None, max_length=500)
    google_place_id: str | None = Field(default=None, max_length=255)
    latitude: float
    longitude: float

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = " ".join(v.split())
        if not HAS_LETTER_RE.search(v):
            raise ValueError("Give the site a name you will recognise.")
        return v

    @field_validator("latitude")
    @classmethod
    def _lat(cls, v: float) -> float:
        if not LAT_MIN <= v <= LAT_MAX:
            raise ValueError("That point is outside Algeria. Move the pin.")
        return v

    @field_validator("longitude")
    @classmethod
    def _lon(cls, v: float) -> float:
        if not LON_MIN <= v <= LON_MAX:
            raise ValueError("That point is outside Algeria. Move the pin.")
        return v


class LocationOut(BaseModel):
    id: uuid.UUID
    name: str
    formatted_address: str | None
    google_place_id: str | None
    latitude: float
    longitude: float
    created_at: datetime
    commission_count: int = 0


# ---------------------------------------------------------------- commissions


class CommissionIn(BaseModel):
    location_id: uuid.UUID
    volume: float = Field(gt=0, le=100_000)

    @field_validator("volume")
    @classmethod
    def _volume(cls, v: float) -> float:
        return round(v, 2)


class CommissionUpdate(BaseModel):
    location_id: uuid.UUID | None = None
    volume: float | None = Field(default=None, gt=0, le=100_000)


class CommissionOut(BaseModel):
    id: uuid.UUID
    status: CommissionStatus
    volume: float
    location_id: uuid.UUID
    location_name: str
    location_address: str | None
    latitude: float
    longitude: float
    collector_id: uuid.UUID | None
    collector_name: str | None
    collector_phone: str | None
    created_at: datetime
    updated_at: datetime


class QrTicket(BaseModel):
    """A short-lived code the collector scans at the site."""

    token: str
    expires_at: datetime
    expires_in: int  # seconds
    commission_id: uuid.UUID


# ----------------------------------------------------------------- collector


class OpenCommission(BaseModel):
    """A commission as a collector sees it, with how far away it is."""

    id: uuid.UUID
    volume: float
    created_at: datetime
    location_id: uuid.UUID
    location_name: str
    location_address: str | None
    latitude: float
    longitude: float
    owner_name: str
    distance_m: int


class RouteOut(BaseModel):
    #: "road" when a routing service answered, "estimate" for a straight line
    #: scaled by a detour factor. The app says which.
    source: str
    distance_m: int
    duration_s: int
    #: [[latitude, longitude], ...] ready to draw.
    points: list[list[float]]
    destination_latitude: float
    destination_longitude: float
