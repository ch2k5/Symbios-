"""Learns litres produced per weekday for each site.

Stage 2 is an average between emptyings, shaped by weekday. Stage 3 is a regression, used
only if it beats stage 2 on the last 14 days, which are kept out of training (09, section 12).
"""

from collections import defaultdict
from datetime import timedelta

import numpy as np
from django.utils import timezone

from core.models import ForecastRun, Site, SiteWaste, StockEntry

from .stock import local_day, starting_rates

TEST_DAYS = 14
MIN_ROWS = 300
MIN_GAIN = 0.02  # a smaller improvement is noise, so the simpler method stays


def _load(since):
    by_key = defaultdict(list)
    for e in StockEntry.objects.filter(at__gte=since).order_by("at", "id"):
        by_key[e.site_id, e.waste_type].append(e)
    return by_key


def _daily(entries) -> dict:
    days = defaultdict(float)
    for e in entries:
        if e.kind == "activity":
            days[local_day(e.at)] += e.litres
    return days


def average_rates(waste: SiteWaste, entries, collected: dict) -> list[float] | None:
    """Stage 2. `collected` maps a stock entry time to the litres taken then."""
    site, daily = waste.site, _daily(entries)
    anchors = [e for e in entries if e.kind == "collection"]
    produced, open_days = 0.0, 0
    for a, b in zip(anchors, anchors[1:]):
        litres = collected.get((site.id, waste.waste_type, b.at))
        if litres is None:
            continue
        produced += max(0.0, litres + b.litres - a.litres)
        first, last = local_day(a.at), local_day(b.at)
        open_days += sum(
            str((first + timedelta(days=i)).weekday()) in site.hours for i in range((last - first).days)
        )
    if open_days < 7:
        if len(daily) < 7:
            return None
        base = float(np.mean(list(daily.values())))
    else:
        base = produced / open_days
    shape = np.ones(7)
    overall = np.mean(list(daily.values())) if daily else 0
    if overall > 0:
        for wd in range(7):
            values = [v for d, v in daily.items() if d.weekday() == wd]
            if len(values) >= 3:
                shape[wd] = np.mean(values) / overall
    opened = [wd for wd in range(7) if str(wd) in site.hours]
    if opened and shape[opened].mean() > 0:
        shape = shape / shape[opened].mean()
    return [float(base * shape[wd]) if wd in opened else 0.0 for wd in range(7)]


def _features(site, average: list[float], weekday: int) -> list[float]:
    kinds = [float(site.type == t) for t in Site.TYPES]
    days = [float(weekday == d) for d in range(7)]
    level = float(np.mean([r for r in average if r] or [0]))
    return [average[weekday], level, *days, *kinds]


def recalculate() -> ForecastRun:
    from sklearn.linear_model import Ridge

    from core.models import Collection

    now = timezone.now()
    cutoff = now - timedelta(days=TEST_DAYS)
    all_entries = _load(now - timedelta(days=120))
    collected = {
        (c.site_id, c.waste_type, c.event_at): c.litres
        for c in Collection.objects.filter(event_at__gte=now - timedelta(days=120))
    }
    wastes = list(SiteWaste.objects.select_related("site"))
    train_x, train_y, test = [], [], []
    for w in wastes:
        if w.waste_type != "oil":
            continue
        entries = all_entries[w.site_id, "oil"]
        before = [e for e in entries if e.at < cutoff]
        rates = average_rates(w, before, collected)
        if rates is None:
            continue
        for day, litres in _daily(entries).items():
            row = _features(w.site, rates, day.weekday())
            if day < local_day(cutoff):
                train_x.append(row)
                train_y.append(litres)
            else:
                test.append((row, rates[day.weekday()], litres))

    model, error_avg, error_reg = None, None, None
    if test:
        error_avg = float(np.mean([abs(avg - y) for _, avg, y in test]))
    if len(train_x) >= MIN_ROWS and len(test) >= 50:
        candidate = Ridge(alpha=1.0).fit(train_x, train_y)
        guess = np.clip(candidate.predict([row for row, _, _ in test]), 0, None)
        error_reg = float(np.mean(np.abs(guess - np.array([y for _, _, y in test]))))
        if error_reg < error_avg * (1 - MIN_GAIN):
            model = candidate

    for w in wastes:
        rates = average_rates(w, all_entries[w.site_id, w.waste_type], collected)
        w.method = "average"
        if rates is None:
            rates, w.method = starting_rates(w.site, w.waste_type), "declared"
        elif model is not None and w.waste_type == "oil":
            guess = np.clip(model.predict([_features(w.site, rates, d) for d in range(7)]), 0, None)
            rates = [float(guess[d]) if str(d) in w.site.hours else 0.0 for d in range(7)]
            w.method = "regression"
        w.rates, w.rates_at = [round(r, 2) for r in rates], now
        w.save(update_fields=["rates", "method", "rates_at"])
    return ForecastRun.objects.create(
        days_tested=len(test),
        error_average=error_avg,
        error_regression=error_reg,
        chosen="regression" if model is not None else "average",
    )
