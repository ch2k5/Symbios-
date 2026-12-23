"""Litres produced per weekday for each site, and the choice between three forecasts.

1. average: litres between emptyings, shaped by weekday.
2. boosting: the model trained in ai/forecasting (needs daily activity records).
3. bayes: ai/forecasting/bayes, learned from pickups and drum levels only (works without daily records).
All are tried on the last 14 days of real entries, and the best one is used (09, section 12).
"""

from collections import defaultdict
from datetime import time, timedelta

import numpy as np
from django.utils import timezone

from ai.forecasting import load
from core.models import Collection, ForecastRun, SiteWaste, StockEntry

from . import bayes, future
from .stock import at_time, local_day, starting_rates

MIN_ROWS = 100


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


def backtest(wastes, all_entries, collected) -> tuple[int, float | None, float | None, float | None]:
    """Goes back 14 and 7 days, forecasts the week after with each method, and compares with what was written down."""
    model, today = load(), timezone.localdate()
    average, learned, pooled, n = 0.0, 0.0, 0.0, 0
    for back in (14, 7):
        cut = today - timedelta(days=back)
        start = at_time(cut, time(0))
        rows = [(w, h, average_rates(w, [e for e in all_entries[w.site_id, w.waste_type] if e.at < start], collected))
                for w, h, _ in future.histories(wastes, cut - timedelta(days=1))]
        rows = [r for r in rows if r[2]]
        found = model.predict([h for _, h, _ in rows]) if model else []
        before = [e for k in all_entries for e in all_entries[k] if e.at < start]
        shape = bayes.weekday_shape(before)
        cal = bayes.make_calendar(shape)
        drum = defaultdict(list)
        for e in before:
            if e.kind != "activity":
                drum[e.site_id, e.waste_type].append(e)
        learned_rates = bayes.run([w for w, _, _ in rows], cut, shape, until=cut - timedelta(days=1),
                                  entries_by=drum, taken=collected)
        for i, (w, _, rates) in enumerate(rows):
            made = _daily(all_entries[w.site_id, w.waste_type])
            b = learned_rates.get(w.id)
            open_days = frozenset(int(d) for d in w.site.hours)
            for k in range(7):
                day = cut + timedelta(days=k)
                if day not in made:
                    continue
                n += 1
                average += abs(rates[day.weekday()] - made[day])
                if b:
                    pooled += abs(b.rate * cal.weight(day, open_days) - made[day])
                if model:
                    f = found[i].made
                    learned += abs(f[k] - (f[k - 1] if k else 0) - made[day])
    if not n:
        return 0, None, None, None
    return n, average / n, learned / n if model else None, pooled / n


def recalculate() -> ForecastRun:
    now = timezone.now()
    all_entries = _load(now - timedelta(days=120))
    collected = {
        (c.site_id, c.waste_type, c.event_at): c.litres
        for c in Collection.objects.filter(event_at__gte=now - timedelta(days=120))
    }
    wastes = list(SiteWaste.objects.select_related("site"))
    tested, error_average, error_model, error_bayes = backtest(wastes, all_entries, collected)
    # The method with the smallest error on the workshops' own records is used. Without enough records to judge,
    # the pickup-based model is used: it only needs pickups, which every site has.
    errors = {"average": error_average, future.MODEL: error_model, bayes.METHOD: error_bayes}
    errors = {k: v for k, v in errors.items() if v is not None}
    chosen = min(errors, key=errors.get) if tested >= MIN_ROWS and errors else bayes.METHOD
    shape = bayes.weekday_shape([e for k in all_entries for e in all_entries[k]])
    learned = bayes.run(wastes, timezone.localdate(), shape, entries_by=_drums(all_entries), taken=collected) \
        if chosen == bayes.METHOD else {}
    for w in wastes:
        w.method = chosen
        if chosen == bayes.METHOD:
            rates = bayes.rates(learned[w.id], w.site, shape)
        else:
            rates = average_rates(w, all_entries[w.site_id, w.waste_type], collected)
            if rates is None:
                rates, w.method = starting_rates(w.site, w.waste_type), "declared"
        w.rates, w.rates_at = [round(r, 2) for r in rates], now
        w.save(update_fields=["rates", "method", "rates_at"])
    return ForecastRun.objects.create(days_tested=tested, error_average=error_average, error_regression=error_model,
                                      error_bayes=error_bayes, chosen=chosen)


def _drums(all_entries) -> dict:
    out = defaultdict(list)
    for k, items in all_entries.items():
        out[k] = [e for e in items if e.kind != "activity"]
    return out
