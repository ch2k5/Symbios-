"""Invented workshops for training, because nobody has recorded this in Algeria yet.

What makes it close to real life: different trades, weekday habits, slow growth or decline, sudden changes, seasons,
Ramadan, holidays, summer closing, days that go well or badly for a whole town, and above all days nobody writes down.
Every effect size here is an assumption. Real records must replace this file: `History` is all a model needs.
"""

import random
from dataclasses import dataclass
from datetime import date

import numpy as np

from . import calendar
from .series import KINDS, TYPICAL, History

START, DAYS = date(2025, 1, 4), 700
WEEK = np.array([1.0, 0.9, 0.9, 1.0, 0.6, 1.3, 1.25])  # busy Saturday and Sunday
DRUM = {"oil_change": 240, "mechanic": 200, "service_station": 400, "dealership": 500, "heavy_vehicle": 600, "fleet": 400,
        "motorcycle": 60, "agricultural": 200, "scrapyard": 200, "body_shop": 60, "car_wash": 600, "other": 200}
SHARE = [28, 26, 9, 5, 6, 5, 5, 3, 4, 4, 5, 0]
# How much more in the busiest season, and in which month
SEASON = {"agricultural": (0.35, 6), "car_wash": (0.25, 7), "motorcycle": (0.3, 7), "heavy_vehicle": (0.1, 9)}
TOWNS = 10


@dataclass
class Shop:
    history: History
    real: np.ndarray  # litres really made each day
    mean: np.ndarray  # what somebody who knows everything except chance would expect
    asked: list  # days a collection was requested
    waiting: np.ndarray  # True while a request is open


def town_days(seed: int) -> np.ndarray:
    rnd = np.random.default_rng(seed)
    out = np.zeros((TOWNS, DAYS))
    for d in range(1, DAYS):
        out[:, d] = 0.9 * out[:, d - 1] + rnd.normal(0, 0.035, TOWNS)
    return np.exp(out)


def shop(seed: int, towns: np.ndarray) -> Shop:
    rnd, np_rnd = random.Random(seed), np.random.default_rng(seed)
    kind = rnd.choices(KINDS, SHARE)[0]
    days = calendar.days(START, DAYS)
    weekday = np.array([d.weekday() for d in days])
    open_days = {5, 6, 0, 1, 2, 3} if rnd.random() < 0.7 else {6, 0, 1, 2, 3}
    level = np.log(TYPICAL[kind] * rnd.uniform(0.5, 1.7))
    path = level + np.cumsum(np_rnd.normal(0, 0.012, DAYS)) + np.arange(DAYS) / 365 * rnd.gauss(0, 0.12)
    if rnd.random() < 0.35:  # a worker leaves, a second lift is installed
        path[rnd.randrange(100, DAYS):] += np.log(rnd.choice([rnd.uniform(0.5, 0.8), rnd.uniform(1.25, 1.8)]))
    size, month = SEASON.get(kind, (0.08, 7))
    year = np.array([d.timetuple().tm_yday for d in days])
    effect = np.exp(path) * (1 + size * np.cos(2 * np.pi * (year / 365 - (month - 0.5) / 12)))
    habit = WEEK * np_rnd.lognormal(0, 0.15, 7)
    effect *= habit[weekday] * towns[rnd.randrange(TOWNS)]
    effect *= np.where([calendar.ramadan(d) for d in days], rnd.uniform(0.6, 0.85), 1)
    works = np.isin(weekday, list(open_days)) & ~np.array([calendar.holiday(d) for d in days])
    if rnd.random() < 0.3:
        for y in (2025, 2026):
            first = (date(y, 8, rnd.randint(1, 17)) - START).days
            works[first: first + rnd.randint(7, 15)] = False
    each = 12 if kind in ("heavy_vehicle", "fleet", "agricultural") else 1.2 if kind == "motorcycle" else 20 if kind == "car_wash" else 4.3
    mean = effect / each
    busy = np_rnd.poisson(np_rnd.gamma(6, mean / 6))  # more irregular than pure chance
    real = np.where(works, busy * each * np_rnd.normal(1, 0.06, DAYS).clip(0.7), 0.0)
    writes = rnd.uniform(0.3, 0.9)
    made = np.where((real > 0) & (np_rnd.random(DAYS) < writes), np.round(real), np.nan)

    capacity, asks = DRUM[kind], rnd.uniform(0.5, 1.0)
    stock, open_since, readings, asked, waiting = capacity * rnd.uniform(0, 0.5), None, [], [], np.zeros(DAYS, bool)
    readings.append((0, stock, stock, 0))
    pickup = 0
    for d in range(1, DAYS):
        if open_since is not None and d >= pickup and works[d]:
            left = 0.0 if rnd.random() < 0.95 else 0.1 * stock
            readings.append((d, round(stock), round(left), d))
            stock, open_since = left, None
        stock += real[d]
        if open_since is None and works[d] and stock >= capacity * asks * rnd.gauss(1, 0.07):
            open_since, pickup = d, d + 1 + min(9, int(rnd.expovariate(0.4)))
            asked.append(d)
        waiting[d] = open_since is not None
    return Shop(History(kind, capacity, frozenset(open_days), START, made, readings), real, np.where(works, effect, 0), asked, waiting)


def shops(count: int, seed: int, first=0) -> list[Shop]:
    towns = town_days(seed)
    return [shop(seed * 100_000 + n, towns) for n in range(first, first + count)]
