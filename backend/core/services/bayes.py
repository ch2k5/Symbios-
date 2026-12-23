"""Connects the app to ai/forecasting/bayes: a forecast learned from pickups and drum levels only.

It works without daily activity records, which most workshops will not keep. For each site it gives
a rate per working day (used like the other methods' rates) and an 80% range for any coming day.
"""

import time as clock
from collections import defaultdict
from datetime import date, timedelta

import numpy as np
from django.utils import timezone

from ai.forecasting import calendar as dz
from ai.forecasting.bayes.engine import Calendar, Reading, SiteForecast, SiteInput
from core.models import Collection, SiteWaste, StockEntry

from . import ai_client, rules

METHOD = "bayes"
DAYS = 200
KEEP_S = 300


def local_day(at) -> date:
    return timezone.localtime(at).date()


def weekday_shape(entries) -> np.ndarray:
    """How busy each weekday is compared with an average open day, from all activity records (pooled)."""
    total, count = np.zeros(7), np.zeros(7)
    for e in entries:
        if e.kind == "activity":
            wd = local_day(e.at).weekday()
            total[wd] += e.litres
            count[wd] += 1
    seen = count > 20
    if seen.sum() < 3:
        return np.ones(7)
    mean = np.where(seen, total / np.maximum(count, 1), np.nan)
    shape = mean / np.nanmean(mean)
    return np.where(seen, (shape * count + 1 * 20) / (count + 20), 1.0)  # pulled towards 1 when few records


def make_calendar(shape=None) -> Calendar:
    return Calendar(holiday=dz.holiday, ramadan=dz.ramadan, weekday_shape=shape)


def inputs(wastes: list[SiteWaste], until: date | None = None, entries_by=None, taken=None) -> list[SiteInput]:
    """One engine input per SiteWaste: profile + every drum measure (pickup or level read) up to `until`."""
    since = timezone.now() - timedelta(days=DAYS + 1)
    if entries_by is None:
        entries_by = defaultdict(list)
        for e in StockEntry.objects.filter(at__gte=since).exclude(kind="activity").order_by("at", "id"):
            entries_by[e.site_id, e.waste_type].append(e)
    if taken is None:
        taken = {(s, w, at): litres for s, w, at, litres in
                 Collection.objects.filter(event_at__gte=since).values_list("site_id", "waste_type", "event_at", "litres")}
    out = []
    for w in wastes:
        site, readings = w.site, []
        for e in entries_by[w.site_id, w.waste_type]:
            if e.kind == "activity" or (until and local_day(e.at) > until):
                continue
            got = taken.get((w.site_id, w.waste_type, e.at), 0.0) if e.kind == "collection" else 0.0
            readings.append(Reading(local_day(e.at), e.litres + got, e.litres))
        declared = site.services_per_day * site.litres_per_service if site.services_per_day else None
        out.append(SiteInput(
            key=w.id, kind=site.type, capacity=w.capacity,
            open_days=frozenset(int(d) for d in site.hours), declared_per_day=declared,
            unit=site.litres_per_service if w.waste_type == "oil" else 20.0, readings=readings))
    return out


def typical(waste_type: str) -> dict:
    return rules.TYPICAL_LITRES if waste_type == "oil" else {"car_wash": 55}


def run(wastes: list[SiteWaste], today: date, shape=None, until: date | None = None, **kw) -> dict[int, SiteForecast]:
    """Forecasts by SiteWaste id. Oil and oily water are learned separately."""
    cal, found = make_calendar(shape), {}
    for kind in ("oil", "oily_water"):
        group = [w for w in wastes if w.waste_type == kind]
        if group:
            found.update(ai_client.fit(inputs(group, until, **kw), until or today, typical(kind), cal))
    return found


def rates(f: SiteForecast, site, shape=None) -> list[float]:
    """Litres per weekday (Monday first), the format the rest of the app uses."""
    shape = np.ones(7) if shape is None else shape
    return [round(f.rate * float(shape[d]), 2) if str(d) in site.hours else 0.0 for d in range(7)]


_kept: dict = {}


def current(stamp) -> tuple[dict[int, SiteForecast], Calendar]:
    """All Bayesian forecasts for sites using this method, cached until the data changes."""
    if _kept.get("key") != stamp or clock.monotonic() - _kept["at"] > KEEP_S:
        wastes = list(SiteWaste.objects.select_related("site").filter(method=METHOD))
        activity = StockEntry.objects.filter(kind="activity", at__gte=timezone.now() - timedelta(days=120))
        shape = weekday_shape(activity)
        _kept.update(key=stamp, at=clock.monotonic(), found=run(wastes, stamp[0], shape) if wastes else {},
                     cal=make_calendar(shape))
    return _kept["found"], _kept["cal"]
