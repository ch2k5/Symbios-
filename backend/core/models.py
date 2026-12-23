import uuid

from django.contrib.auth.models import AbstractUser
from django.db import models
from django.db.models import Q
from django.utils import timezone


class Role(models.TextChoices):
    OWNER = "owner"
    COLLECTOR = "collector"
    SUPERVISOR = "supervisor"
    DECISION = "decision_maker"
    ADMIN = "administrator"


GOVERNMENT = (Role.SUPERVISOR, Role.DECISION, Role.ADMIN)


class Waste(models.TextChoices):
    OIL = "oil"
    WATER = "oily_water"


class User(AbstractUser):
    """username holds the phone number (mobile users) or the email (government)."""

    name = models.CharField(max_length=80, blank=True)
    phone = models.CharField(max_length=13, unique=True, null=True, blank=True)
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.OWNER)
    language = models.CharField(max_length=2, default="fr")
    # Collectors who sign up themselves (with their own truck) wait for a supervisor. Accounts made by an employer or
    # the demo have review "" and work at once. awaiting -> accepted | rejected; rejected can apply again.
    licence_plate = models.CharField(max_length=16, blank=True)
    review = models.CharField(max_length=10, blank=True)
    review_reason = models.CharField(max_length=300, blank=True)
    applied_at = models.DateTimeField(null=True, blank=True)

    @property
    def under_review(self) -> bool:
        return self.role == Role.COLLECTOR and self.review in ("awaiting", "rejected")


class LoginCode(models.Model):
    phone = models.CharField(max_length=13, unique=True)
    code_hash = models.CharField(max_length=128)
    expires_at = models.DateTimeField()
    sent_at = models.DateTimeField()
    attempts = models.PositiveSmallIntegerField(default=0)


class Vehicle(models.Model):
    registration = models.CharField(max_length=20, unique=True)
    capacity = models.PositiveIntegerField()
    fuel_per_100km = models.FloatField(default=18)
    active = models.BooleanField(default=True)


class Facility(models.Model):
    name = models.CharField(max_length=80)
    is_depot = models.BooleanField(default=False)
    is_delivery = models.BooleanField(default=False)
    waste_types = models.JSONField(default=list)
    lat = models.FloatField()
    lng = models.FloatField()
    active = models.BooleanField(default=True)


class Site(models.Model):
    TYPES = [
        "oil_change", "mechanic", "service_station", "dealership", "heavy_vehicle", "fleet",
        "motorcycle", "agricultural", "scrapyard", "body_shop", "car_wash", "other",
    ]
    owner = models.OneToOneField(User, on_delete=models.PROTECT, related_name="site")
    name = models.CharField(max_length=80)
    type = models.CharField(max_length=20)
    type_other = models.CharField(max_length=80, blank=True)
    lat = models.FloatField()
    lng = models.FloatField()
    commune = models.CharField(max_length=60)
    contact_phone = models.CharField(max_length=13)
    # {"0": ["08:00", "17:00"]}, 0 = Monday. A missing day is closed.
    hours = models.JSONField(default=dict)
    litres_per_service = models.FloatField(default=4)
    services_per_day = models.FloatField(null=True, blank=True)
    status = models.CharField(max_length=12, default="awaiting")  # awaiting verified rejected closed
    status_reason = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(default=timezone.now)


class SiteWaste(models.Model):
    site = models.ForeignKey(Site, on_delete=models.CASCADE, related_name="wastes")
    waste_type = models.CharField(max_length=12, choices=Waste.choices)
    capacity = models.FloatField()
    # Learned production, litres per weekday (Monday first). See services/forecast.py.
    rates = models.JSONField(null=True, blank=True)
    method = models.CharField(max_length=12, default="declared")  # declared average boosting bayes
    rates_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["site", "waste_type"], name="one_per_waste")]


class StockEntry(models.Model):
    """activity: litres added. level and collection: litres present at that time."""

    site = models.ForeignKey(Site, on_delete=models.CASCADE, related_name="stock_entries")
    waste_type = models.CharField(max_length=12, choices=Waste.choices)
    kind = models.CharField(max_length=10)
    litres = models.FloatField()
    services = models.PositiveIntegerField(null=True, blank=True)
    at = models.DateTimeField(default=timezone.now)

    class Meta:
        indexes = [models.Index(fields=["site", "waste_type", "at"])]


class Request(models.Model):
    OPEN = ("submitted", "planned", "on_the_way")
    site = models.ForeignKey(Site, on_delete=models.CASCADE, related_name="requests")
    waste_type = models.CharField(max_length=12, choices=Waste.choices)
    litres = models.FloatField()
    mixing = models.JSONField(default=list)
    note = models.CharField(max_length=300, blank=True)
    status = models.CharField(max_length=14, default="submitted")
    reason = models.CharField(max_length=20, blank=True)
    history = models.JSONField(default=list)
    created_at = models.DateTimeField(default=timezone.now)
    changed_at = models.DateTimeField(default=timezone.now)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["site", "waste_type"],
                condition=Q(status__in=("submitted", "planned", "on_the_way")),
                name="one_open_request_per_waste",
            )
        ]

    def move(self, status: str, reason: str = "", at=None):
        at = at or timezone.now()
        self.status, self.reason, self.changed_at = status, reason, at
        self.history = [*self.history, {"status": status, "at": at.isoformat(), "reason": reason}]
        self.save()


class Route(models.Model):
    ACTIVE = ("published", "in_progress")
    day = models.DateField()
    waste_type = models.CharField(max_length=12, choices=Waste.choices)
    collector = models.ForeignKey(User, on_delete=models.PROTECT, related_name="routes")
    vehicle = models.ForeignKey(Vehicle, on_delete=models.PROTECT, related_name="routes")
    depot = models.ForeignKey(Facility, on_delete=models.PROTECT, related_name="+")
    delivery = models.ForeignKey(Facility, on_delete=models.PROTECT, related_name="+")
    status = models.CharField(max_length=12, default="draft")
    manual = models.BooleanField(default=False)
    self_made = models.BooleanField(default=False)  # built by the collector from the shared list
    planned_litres = models.FloatField(default=0)
    distance_m = models.FloatField(default=0)
    duration_s = models.FloatField(default=0)
    distance_source = models.CharField(max_length=10, default="road")  # road, estimate
    geometry = models.JSONField(default=list)
    baseline = models.JSONField(default=dict)
    left_out = models.JSONField(default=list)
    version = models.PositiveIntegerField(default=1)
    created_at = models.DateTimeField(default=timezone.now)
    published_at = models.DateTimeField(null=True, blank=True)
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)


class Stop(models.Model):
    route = models.ForeignKey(Route, on_delete=models.CASCADE, related_name="stops")
    order = models.PositiveSmallIntegerField()
    site = models.ForeignKey(Site, on_delete=models.PROTECT, related_name="stops")
    request = models.ForeignKey(Request, on_delete=models.SET_NULL, null=True, related_name="stops")
    planned_litres = models.FloatField()
    forecast_litres = models.FloatField(null=True)
    reasons = models.JSONField(default=list)
    warnings = models.JSONField(default=list)
    eta_s = models.FloatField(default=0)  # seconds after midnight
    locked = models.BooleanField(default=True)  # False: in a plan, other collectors may still take it
    status = models.CharField(max_length=14, default="pending")
    missed_reason = models.CharField(max_length=20, blank=True)
    comment = models.CharField(max_length=300, blank=True)
    done_at = models.DateTimeField(null=True, blank=True)
    client_id = models.UUIDField(null=True, blank=True, unique=True)

    class Meta:
        ordering = ["order"]


class Collection(models.Model):
    client_id = models.UUIDField(unique=True, default=uuid.uuid4)
    reference = models.CharField(max_length=20, unique=True)
    stop = models.OneToOneField(Stop, on_delete=models.PROTECT, related_name="collection")
    site = models.ForeignKey(Site, on_delete=models.PROTECT, related_name="collections")
    collector = models.ForeignKey(User, on_delete=models.PROTECT, related_name="collections")
    vehicle = models.ForeignKey(Vehicle, on_delete=models.PROTECT, related_name="collections")
    waste_type = models.CharField(max_length=12, choices=Waste.choices)
    litres = models.FloatField()
    checks = models.JSONField(default=dict)
    emptied = models.BooleanField(default=True)
    litres_left = models.FloatField(null=True)
    observation = models.CharField(max_length=300, blank=True)
    event_at = models.DateTimeField()
    received_at = models.DateTimeField(default=timezone.now)
    lat = models.FloatField(null=True)
    lng = models.FloatField(null=True)
    answer = models.CharField(max_length=12, default="awaiting")  # confirmed disputed resolved
    answer_litres = models.FloatField(null=True)
    answer_comment = models.CharField(max_length=300, blank=True)
    answer_from = models.DateTimeField(default=timezone.now)  # start of the 48 hours
    handover = models.CharField(max_length=4, blank=True)  # "qr" or "code": the owner proved it at the gate

    class Meta:
        indexes = [models.Index(fields=["event_at"])]


class Correction(models.Model):
    collection = models.ForeignKey(Collection, on_delete=models.CASCADE, related_name="corrections")
    old = models.FloatField()
    new = models.FloatField()
    reason = models.CharField(max_length=300)
    author = models.ForeignKey(User, on_delete=models.PROTECT)
    at = models.DateTimeField(default=timezone.now)


class QualityEstimate(models.Model):
    """Never changed. A new one is added when more is known."""

    request = models.ForeignKey(Request, on_delete=models.CASCADE, null=True, related_name="quality")
    collection = models.ForeignKey(Collection, on_delete=models.CASCADE, null=True, related_name="quality")
    level = models.CharField(max_length=14)
    reasons = models.JSONField(default=list)
    method = models.CharField(max_length=10, default="rules-1")
    at = models.DateTimeField(default=timezone.now)


class DropOff(models.Model):
    client_id = models.UUIDField(unique=True, default=uuid.uuid4)
    route = models.ForeignKey(Route, on_delete=models.PROTECT, related_name="drop_offs")
    facility = models.ForeignKey(Facility, on_delete=models.PROTECT, related_name="drop_offs")
    litres = models.FloatField()
    partial = models.BooleanField(default=False)
    comment = models.CharField(max_length=300, blank=True)
    at = models.DateTimeField()


class DropOffLine(models.Model):
    """load: litres of the collection this drop-off accounts for. litres: its delivered share."""

    drop_off = models.ForeignKey(DropOff, on_delete=models.CASCADE, related_name="lines")
    collection = models.ForeignKey(Collection, on_delete=models.PROTECT, related_name="drop_lines")
    load = models.FloatField()
    litres = models.FloatField()


class Alert(models.Model):
    type = models.CharField(max_length=20)
    site = models.ForeignKey(Site, on_delete=models.CASCADE, null=True)
    route = models.ForeignKey(Route, on_delete=models.CASCADE, null=True)
    collection = models.ForeignKey(Collection, on_delete=models.CASCADE, null=True)
    params = models.JSONField(default=dict)
    status = models.CharField(max_length=10, default="open")
    at = models.DateTimeField(default=timezone.now)


class Notification(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="notifications")
    type = models.CharField(max_length=20)
    params = models.JSONField(default=dict)
    link = models.CharField(max_length=80, blank=True)
    read = models.BooleanField(default=False)
    at = models.DateTimeField(default=timezone.now)


class AuditEntry(models.Model):
    person = models.ForeignKey(User, on_delete=models.PROTECT)
    action = models.CharField(max_length=30)
    item = models.CharField(max_length=60)
    old = models.JSONField(null=True)
    new = models.JSONField(null=True)
    at = models.DateTimeField(default=timezone.now)


class ForecastRun(models.Model):
    """Result of comparing the regression with plain averages on held-out days."""

    at = models.DateTimeField(default=timezone.now)
    days_tested = models.PositiveIntegerField(default=0)
    error_average = models.FloatField(null=True)
    error_regression = models.FloatField(null=True)
    error_bayes = models.FloatField(null=True)  # pickup-based model, ai/forecasting/bayes
    chosen = models.CharField(max_length=12)
