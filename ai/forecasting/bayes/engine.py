"""
Pickup-based forecast: how much oil a workshop produces per working day, learned from its pickups.

This is the production version of the model tested in this folder (models.py: "M3 Bayes +calendar
+full-drum fix"). It needs no simulator and no daily records: only the site profile and the
moments when its drum was measured (a pickup, or a level read by the owner).

Method (empirical-Bayes Gamma-Poisson, explained in docs/12):
  1. Starting estimate per site: declared litres per working day, or a typical value for the type.
     Corrected for the whole type with what all sites of that type really produced.
  2. Every pair of consecutive drum measures gives "X litres in E working days". Each one updates the
     site's rate (alpha += X / unit, beta += E). Older pairs count less (half-life in days).
  3. A drum found full at a pickup means "at least X litres": counted as max(X, current estimate x E).
  4. The future is a Negative Binomial count of "units" over the coming working days -> mean and an
     80% range.

Everything here is plain Python + numpy + scipy so it can run inside the Django backend or be
wrapped later in its own service (see predict()).
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, timedelta

import numpy as np
from scipy import stats

N0 = 7.0               # weight of the starting estimate, in working days
HALF_LIFE = 90.0       # days after which a measure counts half
FULL_SHARE = 0.97      # drum this full at a pickup = it probably overflowed
TYPE_PSEUDO_DAYS = 30.0  # how hard the type correction is pulled towards 1


@dataclass
class Reading:
    """A moment when the drum was measured. For a pickup: before = collected + left, after = left."""
    day: date
    before: float
    after: float


@dataclass
class SiteInput:
    key: object                       # anything that identifies the site (e.g. SiteWaste id)
    kind: str                         # site type, e.g. "oil_change"
    capacity: float
    open_days: frozenset              # 0 = Monday
    declared_per_day: float | None    # litres per working day declared by the owner, if any
    unit: float = 4.0                 # litres per oil change (counting unit)
    readings: list[Reading] = field(default_factory=list)


@dataclass
class SiteForecast:
    key: object
    rate: float                       # litres per ordinary working day
    alpha: float
    beta: float
    unit: float                       # litres per counted unit (includes the dispersion phi)
    method: str                       # "history" or "starting_estimate"
    pickups_used: int
    starting_rate: float

    def spread(self, exposure: float) -> tuple[float, float, float]:
        """Litres produced over `exposure` working days: (mean, low 10%, high 90%)."""
        if exposure <= 0:
            return 0.0, 0.0, 0.0
        p = self.beta / (self.beta + exposure)
        q10, q90 = stats.nbinom.ppf([0.10, 0.90], self.alpha, p)
        return self.alpha / self.beta * exposure * self.unit, float(q10) * self.unit, float(q90) * self.unit


class Calendar:
    """Weight of each day: 0 when closed or a public holiday, lower during Ramadan, and a weekday shape."""

    def __init__(self, holiday=None, ramadan=None, ramadan_factor=0.85, weekday_shape=None):
        self.holiday = holiday or (lambda d: False)
        self.ramadan = ramadan or (lambda d: False)
        self.ramadan_factor = ramadan_factor
        self.shape = np.ones(7) if weekday_shape is None else np.asarray(weekday_shape, float)

    def weight(self, day: date, open_days) -> float:
        if day.weekday() not in open_days or self.holiday(day):
            return 0.0
        return float(self.shape[day.weekday()]) * (self.ramadan_factor if self.ramadan(day) else 1.0)

    def exposure(self, first: date, last: date, open_days) -> float:
        """Working days from `first` to `last`, both included."""
        n = (last - first).days + 1
        return sum(self.weight(first + timedelta(days=i), open_days) for i in range(max(0, n)))


def _intervals(site: SiteInput, cal: Calendar, today: date):
    """(litres, exposure, censored, age_days) between consecutive readings up to today."""
    rd = sorted((r for r in site.readings if r.day <= today), key=lambda r: r.day)
    out = []
    for a, b in zip(rd, rd[1:]):
        e = cal.exposure(a.day + timedelta(days=1), b.day, site.open_days)
        if e < 0.5:
            continue
        litres = max(0.0, b.before - a.after)
        out.append((litres, e, b.before >= FULL_SHARE * site.capacity, (today - b.day).days))
    return out


def fit(sites: list[SiteInput], today: date, typical: dict, cal: Calendar | None = None) -> dict:
    """One forecast per site, by key. `typical`: litres per working day by site type, used when nothing is declared."""
    cal = cal or Calendar()
    iv = {s.key: _intervals(s, cal, today) for s in sites}
    start = {s.key: (s.declared_per_day if s.declared_per_day else typical.get(s.kind, 5.0)) for s in sites}

    # 1. Type correction: what sites of a type really produce compared with their starting estimate
    num, den = {}, {}
    for s in sites:
        for litres, e, cens, _ in iv[s.key]:
            if not cens:
                num[s.kind] = num.get(s.kind, 0.0) + litres
                den[s.kind] = den.get(s.kind, 0.0) + start[s.key] * e
    factor = {k: (num[k] + TYPE_PSEUDO_DAYS * 10) / (den[k] + TYPE_PSEUDO_DAYS * 10) for k in num}

    # 2. Dispersion phi: how much more the litres vary than a Poisson count would
    pearson, dof = 0.0, 0
    for s in sites:
        clean = [(l, e) for l, e, c, _ in iv[s.key] if not c]
        if len(clean) >= 3:
            r = sum(l for l, _ in clean) / sum(e for _, e in clean)
            pearson += sum((l - r * e) ** 2 / max(r * e * s.unit, 1e-6) for l, e in clean)
            dof += len(clean) - 1
    phi = float(np.clip(pearson / dof, 1.0, 20.0)) if dof >= 20 else 2.0

    out = {}
    for s in sites:
        u = s.unit * phi
        r0 = start[s.key] * factor.get(s.kind, 1.0)
        alpha, beta = N0 * r0 / u, N0
        used = 0
        clean = [(l, e, a) for l, e, c, a in iv[s.key] if not c]
        for litres, e, age in clean:
            w = 0.5 ** (age / HALF_LIFE)
            alpha += w * litres / u
            beta += w * e
            used += 1
        for litres, e, cens, age in iv[s.key]:      # full drums: "at least" this much
            if cens:
                w = 0.5 ** (age / HALF_LIFE)
                alpha += w * max(litres, alpha / beta * u * e) / u
                beta += w * e
                used += 1
        out[s.key] = SiteForecast(s.key, alpha / beta * u, alpha, beta, u,
                                  "history" if used else "starting_estimate", used, r0)
    return out


def predict(sites: list[SiteInput], today: date, typical: dict, horizon: int = 7, cal: Calendar | None = None) -> dict:
    """
    Service-style entry point: for each site, the stock on each of the next `horizon` days if nobody
    collects, with an 80% range. Returns {key: {"rate", "method", "pickups_used", "days": [...]}}.
    This is the function to expose if the forecast is ever split into its own HTTP service.
    """
    cal = cal or Calendar()
    found = fit(sites, today, typical, cal)
    result = {}
    for s in sites:
        f = found[s.key]
        rd = sorted((r for r in s.readings if r.day <= today), key=lambda r: r.day)
        a_day, left = (rd[-1].day, rd[-1].after) if rd else (today, 0.0)
        days = []
        for h in range(1, horizon + 1):
            d = today + timedelta(days=h)
            mean, lo, hi = f.spread(cal.exposure(a_day + timedelta(days=1), d, s.open_days))
            days.append({"day": d.isoformat(),
                         "litres": round(min(s.capacity, left + mean), 1),
                         "low": round(min(s.capacity, left + lo), 1),
                         "high": round(min(s.capacity, left + hi), 1)})
        result[s.key] = {"rate": round(f.rate, 2), "method": f.method, "pickups_used": f.pickups_used, "days": days}
    return result
