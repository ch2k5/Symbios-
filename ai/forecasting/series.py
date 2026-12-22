"""What is known about one workshop, and the facts a model can use. Same code in training and in the app."""

import math
from dataclasses import dataclass, field
from datetime import date, timedelta

import numpy as np

from . import calendar

KINDS = ["oil_change", "mechanic", "service_station", "dealership", "heavy_vehicle", "fleet", "motorcycle", "agricultural",
         "scrapyard", "body_shop", "car_wash", "other"]
TYPICAL = {"oil_change": 26, "mechanic": 10, "service_station": 16, "dealership": 22, "heavy_vehicle": 28, "fleet": 18,
           "motorcycle": 4, "agricultural": 7, "scrapyard": 6, "body_shop": 2, "car_wash": 55, "other": 5}
FACTS = ["ahead", "open_days", "log_rate", "last_7", "last_28", "last_84", "last_batch", "typical", "spread", "entries_28",
         "ramadan", "holidays", "season_sin", "season_cos", "weekday_mix", "drum_30", "drum_60", "drum_200", "written_trend", "measured_days", "kind"]


@dataclass
class History:
    """`made[i]` is the litres recorded on day start+i, NaN if nothing was written (closed, idle or forgotten)."""

    kind: str
    capacity: float
    open_days: frozenset  # 0 = Monday
    start: date
    made: np.ndarray
    # (day that starts with this level, litres before, litres after, day it became known): an emptying, or a level read
    readings: list = field(default_factory=list)

    def __post_init__(self):
        self.weekday = (self.start.weekday() + np.arange(len(self.made))) % 7
        self.opened = np.isin(self.weekday, list(self.open_days))


@dataclass
class State:
    """Everything known at the end of one day."""

    h: History
    last: int  # index of the last known day
    rate: float  # litres per open day
    shape: np.ndarray  # by weekday, 1 = an ordinary open day
    stock: float
    since: int  # days since the drum was last measured
    unseen: int  # open days since then without an entry
    facts: dict
    fills: list  # share of the drum at past emptyings
    gaps: list  # days between them

    def day(self, ahead: int) -> date:
        return self.h.start + timedelta(days=self.last + ahead)

    def expected(self, ahead: int) -> np.ndarray:
        """Weekday average, day by day."""
        wd = (self.h.start.weekday() + self.last + np.arange(1, ahead + 1)) % 7
        return self.rate * self.shape[wd] * np.isin(wd, list(self.h.open_days))


def state(h: History, last: int) -> State:
    made, opened = h.made[: last + 1], h.opened[: last + 1]
    past = [r for r in h.readings if r[3] <= last]

    def mean(window):
        x = made[max(0, last + 1 - window):]
        x = x[~np.isnan(x)]
        return (x.mean(), len(x)) if len(x) else (np.nan, 0)

    # Between two measures of the drum the production is exact, even on days nobody wrote down.
    recent = [r for r in past if r[0] > last - 90]
    litres = days = 0.0
    batch = np.nan
    for a, b in zip(recent, recent[1:]):
        n = int(h.opened[a[0]: b[0]].sum())
        if n:
            grown = max(0.0, b[1] - a[2])
            litres, days, batch = litres + grown, days + n, grown / n
    def drum(window):
        """Litres per open day between the measures of the last `window` days. It also counts the days nobody wrote down."""
        got = [r for r in past if r[0] > last - window]
        n = sum(int(h.opened[a[0]: b[0]].sum()) for a, b in zip(got, got[1:]))
        return sum(max(0.0, b[1] - a[2]) for a, b in zip(got, got[1:])) / n if n >= 4 else np.nan

    m7, _ = mean(7)
    m28, n28 = mean(28)
    m84, n84 = mean(84)
    m200, _ = mean(200)
    typical = TYPICAL.get(h.kind, 5)
    rate = litres / days if days >= 7 and litres > 0 else m84 if n84 >= 7 else typical
    # Weekday habits, pulled towards 1 when there are few entries
    shape = np.ones(7)
    if n84:
        lo = max(0, last + 1 - 120)
        x, wd = made[lo:], h.weekday[lo: last + 1]
        seen = ~np.isnan(x)
        overall = x[seen].mean()
        if overall > 0:
            for d in range(7):
                v = x[seen & (wd == d)]
                shape[d] = (v.sum() / overall + 4) / (len(v) + 4)
    inside = [d for d in range(7) if d in h.open_days]
    if inside:
        shape = shape / shape[inside].mean()
    if past:
        a = past[-1]
        gap = slice(a[0], last + 1)
        written, wd = made[gap], h.weekday[gap]
        forgotten = np.isnan(written) & opened[gap]
        stock = a[2] + np.nansum(written) + float((rate * shape[wd] * forgotten).sum())
        since, unseen = last + 1 - a[0], int(forgotten.sum())
    else:
        stock, since, unseen = float(np.nansum(made)), 90, 0
    x = made[max(0, last - 83):]
    x = x[~np.isnan(x)]
    ratio = lambda v: v / rate if rate > 0 and v == v else np.nan
    facts = {"log_rate": math.log1p(rate), "last_7": ratio(m7), "last_28": ratio(m28), "last_84": ratio(m84), "last_batch": ratio(batch),
             "typical": ratio(typical), "spread": x.std() / x.mean() if len(x) > 3 and x.mean() > 0 else np.nan, "entries_28": n28, "drum_30": ratio(drum(30)), "drum_60": ratio(drum(60)), "drum_200": ratio(drum(200)),
             "written_trend": m28 / m200 if m200 > 0 else np.nan, "measured_days": days,
             "kind": KINDS.index(h.kind) if h.kind in KINDS else len(KINDS) - 1}
    empt = [r for r in past if r[1] - r[2] > 0.3 * r[1] > 0]
    return State(h, last, rate, shape, max(0.0, stock), since, unseen, facts, [r[1] / h.capacity for r in empt[-6:]],
                 [b[0] - a[0] for a, b in zip(empt[-7:], empt[-6:])])


def rows(s: State, horizon: int) -> tuple[np.ndarray, np.ndarray]:
    """One line of facts for each number of days ahead, and the weekday average of the total made by then."""
    daily = s.expected(horizon)
    total = np.cumsum(daily)
    coming = [s.day(i) for i in range(1, horizon + 1)]
    opened = np.cumsum([d.weekday() in s.h.open_days for d in coming])
    fast = np.cumsum([calendar.ramadan(d) for d in coming])
    off = np.cumsum([calendar.holiday(d) and d.weekday() in s.h.open_days for d in coming])
    out = np.empty((horizon, len(FACTS)))
    f = s.facts
    for i, d in enumerate(coming):
        n, angle = i + 1, 2 * math.pi * d.timetuple().tm_yday / 365
        out[i] = (n, opened[i], f["log_rate"], f["last_7"], f["last_28"], f["last_84"], f["last_batch"], f["typical"], f["spread"],
                  f["entries_28"], fast[i] / n, off[i] / max(1, opened[i]), math.sin(angle), math.cos(angle),
                  total[i] / (s.rate * opened[i]) if s.rate and opened[i] else 1, f["drum_30"], f["drum_60"], f["drum_200"],
                  f["written_trend"], f["measured_days"], f["kind"])
    return out, total
