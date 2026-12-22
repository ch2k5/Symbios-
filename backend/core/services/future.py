"""Connects the app to ai/forecasting: stock, range and chance of a request for the coming days."""

import time as clock
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, timedelta

import numpy as np
from django.db.models import Count, Max, Sum
from django.utils import timezone

from ai.forecasting import HORIZON, Forecast, History, load
from core.models import Collection, ForecastRun, SiteWaste, StockEntry

DAYS = 200
KEEP_S = 300
MODEL = "boosting"


def local_day(at) -> date:
    return timezone.localtime(at).date()


@dataclass
class Ahead:
    """The forecast of one workshop, by date."""

    first: date  # first day that is not known yet
    f: Forecast

    def _i(self, day: date) -> int:
        return (day - self.first).days  # days fully over before `day` starts

    def knows(self, day: date) -> bool:
        return 0 <= self._i(day) <= HORIZON

    def level(self, day: date) -> float:
        """Litres in the drum when `day` starts, if nobody collects before."""
        i = self._i(day)
        return self.f.stock if i == 0 else float(self.f.level[i - 1])

    def range(self, day: date) -> tuple[float, float]:
        i = max(1, self._i(day))
        return float(self.f.low[i - 1]), float(self.f.high[i - 1])

    def asks(self, day: date) -> float:
        """Chance that a request has been sent before `day` is over."""
        return float(self.f.asks[min(HORIZON - 1, max(0, self._i(day)))])


def histories(wastes: list[SiteWaste], end: date) -> list[tuple[SiteWaste, History, bool]]:
    """Every workshop with its records up to `end`. The last value tells if something is known about `end` itself."""
    start = end - timedelta(days=DAYS - 1)
    since = timezone.now() - timedelta(days=DAYS + 1)
    entries, taken = defaultdict(list), {}
    for e in StockEntry.objects.filter(at__gte=since).order_by("at", "id"):
        entries[e.site_id, e.waste_type].append(e)
    for site, waste, at, litres in Collection.objects.filter(event_at__gte=since).values_list("site_id", "waste_type", "event_at", "litres"):
        taken[site, waste, at] = litres
    out = []
    for w in wastes:
        made, readings, now = np.full(DAYS, np.nan), [], False
        for e in entries[w.site_id, w.waste_type]:
            i = (local_day(e.at) - start).days
            if not 0 <= i < DAYS:
                continue
            now = now or i == DAYS - 1
            if e.kind == "activity":
                made[i] = e.litres + (0 if np.isnan(made[i]) else made[i])
            elif e.kind == "collection":
                readings.append((i, e.litres + taken.get((w.site_id, w.waste_type, e.at), 0), e.litres, i))
            else:  # a level read in the afternoon already contains the day
                readings.append((i + (timezone.localtime(e.at).hour >= 12), e.litres, e.litres, i))
        out.append((w, History(w.site.type, w.capacity, frozenset(int(d) for d in w.site.hours), start, made, readings), now))
    return out


def predict(wastes: list[SiteWaste], today: date) -> dict[int, Ahead]:
    model = load()
    rows = histories(wastes, today)
    if model is None or not rows:
        return {}
    # Today counts as known only for workshops that wrote something today.
    last = [DAYS - 1 if now else DAYS - 2 for _, _, now in rows]
    found = model.predict([h for _, h, _ in rows], last)
    return {w.id: Ahead(today + timedelta(days=1 if now else 0), f) for (w, _, now), f in zip(rows, found)}


_kept: dict = {}


def stamp() -> tuple:
    """Changes as soon as something that the forecast uses changes."""
    entries = StockEntry.objects.aggregate(Max("id"), Count("id"), Sum("litres"))
    done = Collection.objects.aggregate(Max("id"), Sum("litres"))
    wastes = SiteWaste.objects.aggregate(Max("id"), Count("id"), Max("rates_at"), Sum("capacity"))
    run = ForecastRun.objects.order_by("-at").values_list("id", "at", "chosen").first()
    return timezone.localdate(), *entries.values(), *done.values(), *wastes.values(), run


def ahead() -> dict[int, Ahead]:
    """For all workshops with a history, by SiteWaste id. Empty if the model is not in service."""
    key = stamp()
    if not key[-1] or key[-1][2] != MODEL:
        return {}
    if _kept.get("key") != key or clock.monotonic() - _kept["at"] > KEEP_S:
        wastes = list(SiteWaste.objects.select_related("site").filter(method=MODEL))
        _kept.update(key=key, at=clock.monotonic(), found=predict(wastes, key[0]))
    return _kept["found"]
