"""The list each collector sees: best first, and different for each one."""

import math
from dataclasses import dataclass

import numpy as np
from scipy.optimize import linear_sum_assignment

from .model import SERVICE_MIN, Collector, Job, Travel, Weights, value

ROUNDS = 3  # how many requests are set aside for each colleague


@dataclass
class Ranked:
    job: Job
    score: float
    minutes: float
    km: float
    fits: bool
    reasons: list[str]  # most important first


def scores(collectors: list[Collector], jobs: list[Job], travel: Travel, w: Weights):
    """score[c][j] = value + part of the neighbours' value - time to get there and serve it."""
    minutes, km = (np.array(m, dtype=float) for m in travel([c.place for c in collectors] + [j.place for j in jobs]))
    n = len(collectors)
    worth = np.array([value(j, w) for j in jobs])
    between = minutes[n:, n:]
    close = np.exp(-between / w.near_min)
    np.fill_diagonal(close, 0)
    around = w.around * np.minimum(close @ worth, 1000)
    to = minutes[:n, n:]
    score = worth + around - w.minute * (to + SERVICE_MIN)
    for a, c in enumerate(collectors):
        score[a, [j.litres > c.room for j in jobs]] -= 1e6  # cannot be loaded now: shown last
    return score, to, km[:n, n:], around


def rank(collector: Collector, jobs: list[Job], travel: Travel, colleagues: list[Collector] = (), w: Weights = Weights()) -> list[Ranked]:
    """Colleagues are collectors at work now. Their best requests move down in this list."""
    if not jobs:
        return []
    everyone = sorted([collector, *colleagues], key=lambda c: str(c.id))  # same answer whoever asks
    me = everyone.index(collector)
    score, to, km, around = scores(everyone, jobs, travel, w)
    lowered = np.zeros(len(jobs), dtype=bool)
    if len(everyone) > 1:
        # Best share of the next requests between everyone (assignment problem), a few times over.
        left = score.copy()
        for _ in range(min(ROUNDS, len(jobs) // len(everyone))):
            who, what = linear_sum_assignment(left, maximize=True)
            for a, j in zip(who, what):
                if a != me and score[a, j] > -1e5:
                    lowered[j] = True
                left[:, j] = -1e9
    mine = score[me] - w.team * lowered
    many = np.percentile(around, 75)  # more neighbours than most
    order = sorted(range(len(jobs)), key=lambda j: (-mine[j], str(jobs[j].id)))
    return [
        Ranked(jobs[j], float(mine[j]), float(to[me, j]), float(km[me, j]), jobs[j].litres <= collector.room,
               reasons(jobs[j], to[me, j], around[j] > many, lowered[j]))
        for j in order
    ]


def reasons(job: Job, minutes: float, neighbours: bool, lowered: bool) -> list[str]:
    """In words a collector can check, not a number."""
    found = [
        (job.days / 7, "waiting", job.days >= 5),
        (job.fullness, "nearly_full", job.fullness >= 0.8),
        (0.95 - minutes / 40, "close", minutes <= 10),
        (0.55, "neighbours", neighbours),
        (0.5, "clean", job.quality == "likely_good"),
        (0.4, "mixed", job.quality == "likely_mixed"),
        (0.3, "colleague", lowered),
    ]
    return [code for _, code, true in sorted(found, key=lambda f: -f[0]) if true and not math.isnan(minutes)]
