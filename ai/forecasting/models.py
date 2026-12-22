"""The forecasts. Three trained parts, one simple idea each:

1. litres: how far from its weekday average will this workshop be? (gradient boosting)
2. range: how wrong can the stock be, in both directions? (quantile boosting, then corrected on days not used to train)
3. request: will the workshop have asked for a collection by that day? (gradient boosting, always rising with the level)
"""

from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import numpy as np

from .series import FACTS, History, State, rows, state

HORIZON = 10
FILE = Path(__file__).parent / "trained.joblib"
ASK_FACTS = ["level_now", "level_then", "level_high", "against_usual", "usual", "times_seen", "since", "usual_gap", "ahead", "opened"]


@dataclass
class Forecast:
    """Lists by number of days ahead: [0] is the first day after the last known one."""

    stock: float  # today's estimate
    made: np.ndarray  # total made by then
    low: np.ndarray  # stock by then if nobody collects, 8 chances in 10 to be between low and high
    high: np.ndarray
    asks: np.ndarray  # chance that a request has been sent by then

    @property
    def level(self):
        return self.stock + self.made


def same_day_last_week(s: State, horizon: int) -> np.ndarray:
    out, made = [], s.h.made
    for i in range(1, horizon + 1):
        d = s.last + i
        value = next((made[d - 7 * k] for k in range(1, 6) if 0 <= d - 7 * k <= s.last and made[d - 7 * k] == made[d - 7 * k]), None)
        opened = (s.h.start.weekday() + d) % 7 in s.h.open_days
        out.append((s.rate if value is None else value) if opened else 0)
    return np.cumsum(out)


def moving_average(s: State, horizon: int) -> np.ndarray:
    r = s.facts["last_28"]
    opened = s.expected(horizon) > 0
    return np.cumsum(opened * s.rate * (r if r == r else 1))


def weekday_average(s: State, horizon: int) -> np.ndarray:
    return np.cumsum(s.expected(horizon))


def smoothing(s: State, horizon: int, alpha=0.06) -> np.ndarray:
    """Exponential smoothing (Holt-Winters without trend): recent days count more, weekday habits are kept."""
    lo = max(0, s.last - 180)
    x, wd = s.h.made[lo: s.last + 1], s.h.weekday[lo: s.last + 1]
    seen = ~np.isnan(x)
    x, wd = x[seen], wd[seen]
    if len(x) < 7 or not s.facts["last_84"] > 0:
        return weekday_average(s, horizon)
    level = usual = x[:7].mean()
    for value, d in zip(x, wd):
        level += alpha * (value / max(0.3, s.shape[d]) - level)
    usual = x[-60:].mean()  # days nobody wrote down are often empty days, the drum tells: keep its average
    return weekday_average(s, horizon) * np.clip(level / usual if usual else 1, 0.4, 2.5)


SIMPLE = {"last_week": same_day_last_week, "moving_average": moving_average, "weekday_average": weekday_average, "smoothing": smoothing}


def ask_rows(s: State, level: np.ndarray, high: np.ndarray) -> np.ndarray:
    c, n = s.h.capacity, len(level)
    usual = float(np.mean(s.fills)) if s.fills else 0.75
    gap = float(np.mean(s.gaps)) if s.gaps else np.nan
    opened = np.cumsum([s.day(i).weekday() in s.h.open_days for i in range(1, n + 1)])
    return np.column_stack([np.full(n, s.stock / c), level / c, high / c, level / c / max(0.2, usual), np.full(n, usual),
                            np.full(n, len(s.fills)), np.full(n, s.since), np.full(n, gap), np.arange(1, n + 1), opened])


class Forecaster:
    def __init__(self, litres, low, high, widen, asks, report):
        self.litres, self.low, self.high, self.widen, self.asks, self.report = litres, low, high, widen, asks, report

    def made(self, states: list[State], horizon=HORIZON):
        parts = [rows(s, horizon) for s in states]
        x, usual = np.vstack([p[0] for p in parts]), np.concatenate([p[1] for p in parts])
        total = (np.clip(self.litres.predict(x), 0, 5) * usual).reshape(len(states), horizon)
        return np.maximum.accumulate(total, axis=1), x  # a total never goes down

    def predict(self, histories: list[History], last: list[int] | None = None) -> list[Forecast]:
        """`last`: index of the last known day of each history. By default its end."""
        if not histories:
            return []
        states = [state(h, len(h.made) - 1 if last is None else last[i]) for i, h in enumerate(histories)]
        return self.from_states(states)

    def from_states(self, states: list[State], asks=True) -> list[Forecast]:
        made, x = self.made(states)
        more = np.vstack([error_rows(s, HORIZON) for s in states])
        x = np.hstack([x, more])
        unit = np.array([max(1.0, s.rate) for s in states])[:, None]
        stock = np.array([s.stock for s in states])[:, None]
        shape = made.shape
        low = stock + made + unit * (self.low.predict(x).reshape(shape) - self.widen)
        high = stock + made + unit * (self.high.predict(x).reshape(shape) + self.widen)
        level = stock + made
        low, high = np.clip(np.minimum(low, level), 0, None), np.maximum(high, level)
        chance = np.zeros(shape)
        if asks:
            z = np.vstack([ask_rows(s, level[i], high[i]) for i, s in enumerate(states)])
            chance = np.maximum.accumulate(self.asks.predict_proba(z)[:, 1].reshape(shape), axis=1)
        return [Forecast(s.stock, made[i], low[i], high[i], chance[i]) for i, s in enumerate(states)]


def error_rows(s: State, horizon: int) -> np.ndarray:
    return np.tile([s.since, s.unseen, s.stock / max(1.0, s.rate)], (horizon, 1))


@lru_cache(1)
def load() -> Forecaster | None:
    """The trained models, or None if they were never trained or were made with other library versions."""
    if not FILE.exists():
        return None
    import joblib
    import sklearn

    kept = joblib.load(FILE)
    return Forecaster(**kept["parts"]) if kept["sklearn"] == sklearn.__version__ and kept["facts"] == FACTS else None
