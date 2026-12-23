"""Stock, forecast per day and readiness (BR-05 to BR-07)."""

from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta

from django.utils import timezone

from core.models import Request, SiteWaste, StockEntry

from . import bayes, future, rules


def local_day(at: datetime) -> date:
    return timezone.localtime(at).date()


def is_open(site, day: date) -> bool:
    return str(day.weekday()) in site.hours


def starting_rates(site, waste_type: str) -> list[float]:
    """Stage 1: what the owner declared, otherwise a typical value for the site type."""
    if waste_type == "oily_water":
        return [0.0] * 7  # A-14: no default
    if site.services_per_day:
        daily = site.services_per_day * site.litres_per_service
    else:
        daily = rules.TYPICAL_LITRES.get(site.type, 5)
    return [daily if str(d) in site.hours else 0.0 for d in range(7)]


@dataclass
class Outlook:
    """Everything needed to answer "how much oil will be there?" for one waste type."""

    waste: SiteWaste
    entries: list
    request: Request | None
    collections: int
    today: date = field(default_factory=timezone.localdate)
    ahead: future.Ahead | None = None  # the trained forecast, when it is in service
    learned: object = None  # the pickup-based forecast (ai/forecasting/bayes), when it is in service
    cal: object = None

    def __post_init__(self):
        self.site = self.waste.site
        self.rates = self.waste.rates or starting_rates(self.site, self.waste.waste_type)
        anchor = None
        for e in self.entries:
            if e.kind != "activity":
                anchor = e
        self.anchor = anchor
        self.declared = defaultdict(float)
        for e in self.entries:
            if e.kind == "activity" and (anchor is None or e.at > anchor.at):
                self.declared[local_day(e.at)] += e.litres

    def litres_on(self, day: date) -> float:
        """Estimated litres at the end of `day`. Declared days replace expected ones."""
        if self.anchor is None:
            return sum(self.declared.values())
        start = local_day(self.anchor.at)
        total = self.anchor.litres + self.declared.get(start, 0)
        d = start + timedelta(days=1)
        while d <= day:
            total += self.declared[d] if d in self.declared else self.rates[d.weekday()]
            d += timedelta(days=1)
        return max(0.0, total)

    @property
    def stock(self) -> float:
        # Today counts only what was declared: the working day may not be over.
        if self.anchor and local_day(self.anchor.at) >= self.today:
            return self.litres_on(self.today)
        return self.litres_on(self.today - timedelta(days=1)) + self.declared.get(self.today, 0)

    @property
    def known(self) -> float:
        """Only what the workshop entered, without expected production."""
        return max(0.0, (self.anchor.litres if self.anchor else 0) + sum(self.declared.values()))

    def available(self, day: date) -> float:
        """Litres a collector can expect during `day`: production before that day."""
        if day <= self.today:
            return self.stock
        if self.ahead and self.ahead.knows(day):
            return self.ahead.level(day)
        return self.litres_on(day - timedelta(days=1))

    def overdue(self, day: date) -> bool:
        return bool(self.request) and (day - local_day(self.request.created_at)).days > rules.REQUEST_TARGET_DAYS

    def _level(self, day: date) -> str | None:
        litres = self.available(day)
        if litres >= rules.URGENT_SHARE * self.waste.capacity or self.overdue(day):
            return "urgent"
        if self.request or litres >= rules.READY_SHARE * self.waste.capacity or litres >= rules.READY_LITRES:
            return "ready"
        return None

    def readiness(self, day: date) -> str:
        level = self._level(day)
        if level:
            return level
        later = day + timedelta(days=rules.SOON_DAYS)
        return "soon" if self._level(later) else "not_ready"

    def range(self, day: date) -> tuple[float, float] | None:
        """80% range of the litres available during `day`, when the method in service gives one."""
        if day > self.today and self.ahead and self.ahead.knows(day):
            low, high = self.ahead.range(day)
        elif self.learned and self.anchor is not None:
            first, last = local_day(self.anchor.at) + timedelta(days=1), max(day, self.today) - timedelta(days=1)
            mean, lo, hi = self.learned.spread(self.cal.exposure(first, last, frozenset(int(d) for d in self.site.hours)))
            litres = self.available(day)
            low, high = litres - (mean - lo), litres + (hi - mean)
        else:
            return None
        cap = self.waste.capacity
        return max(0.0, min(low, cap)), max(0.0, min(high, cap))

    @property
    def basis(self) -> dict:
        """What the estimate is built on, for the "why" line."""
        if self.learned:
            return {"from": self.learned.method, "pickups_used": self.learned.pickups_used, "rate": round(self.learned.rate, 1)}
        opened = [r for d, r in enumerate(self.rates) if str(d) in self.site.hours]
        return {"from": "starting_estimate" if self.waste.method == "declared" else "history",
                "pickups_used": self.collections, "rate": round(sum(opened) / len(opened), 1) if opened else 0.0}

    @property
    def last_data(self) -> datetime | None:
        return self.entries[-1].at if self.entries else None

    @property
    def confidence(self) -> str:
        now = timezone.now()
        recent = self.last_data and (now - self.last_data).days <= 14
        levels = [e for e in self.entries if e.kind == "level"]
        if self.collections >= 6 and recent:
            return "high"
        if self.collections >= 3 or (levels and (now - levels[-1].at).days <= 7):
            return "medium"
        return "low"

    def summary(self, day: date | None = None, entered: bool = False) -> dict:
        day = day or self.today
        litres = self.known if entered else self.available(day)
        span = None if entered else self.range(day)
        return {
            "waste_type": self.waste.waste_type,
            "capacity": self.waste.capacity,
            "litres": round(litres, 1),
            "share": round(litres / self.waste.capacity, 3),
            "low": round(span[0]) if span else None,
            "high": round(span[1]) if span else None,
            "overflow_risk": bool(span and span[1] >= self.waste.capacity),
            "basis": self.basis,
            "readiness": self.readiness(day),
            "confidence": self.confidence,
            "method": self.waste.method,
            "collections": self.collections,
            "last_data": self.last_data,
        }


def outlooks(sites=None, waste_type: str | None = None) -> list[Outlook]:
    """Loads all outlooks in a fixed number of queries."""
    wastes = SiteWaste.objects.select_related("site").order_by("site__created_at", "id")
    if sites is not None:
        wastes = wastes.filter(site__in=sites)
    if waste_type:
        wastes = wastes.filter(waste_type=waste_type)
    wastes = list(wastes)
    ids = {w.site_id for w in wastes}
    since = timezone.now() - timedelta(days=120)
    entries, counts, requests = defaultdict(list), defaultdict(int), {}
    for e in StockEntry.objects.filter(site__in=ids, at__gte=since).order_by("at", "id"):
        entries[e.site_id, e.waste_type].append(e)
        if e.kind == "collection":
            counts[e.site_id, e.waste_type] += 1
    for r in Request.objects.filter(site__in=ids, status__in=Request.OPEN):
        requests[r.site_id, r.waste_type] = r
    coming = future.ahead()
    learned, cal = bayes.current(future.stamp()) if any(w.method == bayes.METHOD for w in wastes) else ({}, None)
    return [
        Outlook(w, entries[k], requests.get(k), counts[k], ahead=coming.get(w.id), learned=learned.get(w.id), cal=cal)
        for w in wastes
        for k in [(w.site_id, w.waste_type)]
    ]


def outlook(site, waste_type: str) -> Outlook | None:
    found = outlooks([site.id], waste_type)
    return found[0] if found else None


def at_time(day: date, clock: time) -> datetime:
    return timezone.make_aware(datetime.combine(day, clock))
