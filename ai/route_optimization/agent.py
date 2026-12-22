"""The learning part: an agent that sets the priorities of the optimiser for each decision.

It looks at the situation (how many requests, how full the truck is, what time it is...) and
answers with five multipliers for Weights. The optimiser then builds the list and the plan, so
truck space, fuel and opening hours can never be broken by something the agent learned.

With all parameters at zero every multiplier is 1: the agent starts as the hand-tuned model.
Trained by learn.py; the result is in learned.json.
"""

import json
from dataclasses import replace
from pathlib import Path

import numpy as np

from .model import Collector, Job, Weights

FILE = Path(__file__).parent / "learned.json"
SEES = ("requests per collector", "litres per free space", "truck space left", "time left today", "average wait", "late requests",
        "nearly full drums", "good oil")
DECIDES = ("full", "wait", "minute", "around", "team")
LIMIT = np.log(4)  # a priority can be divided or multiplied by 4 at most, so waiting always keeps counting
SHAPE = (len(DECIDES), len(SEES) + 1)
SIZE = SHAPE[0] * SHAPE[1]


def see(me: Collector, jobs: list[Job], colleagues) -> np.ndarray:
    """The situation in eight numbers, each roughly between -1 and 1."""
    n = max(1, len(jobs))
    litres = sum(j.litres for j in jobs)
    per = len(jobs) / (1 + len(colleagues))
    return np.array([
        np.log((1 + per) / 12) / 1.5,
        np.log((1 + litres) / (1 + max(me.room, 50) * 2)) / 1.5,
        min(1.0, me.room / 1200) * 2 - 1,
        min(1.0, max(0.0, me.until - me.now) / 520) * 2 - 1,
        min(2.0, sum(j.days for j in jobs) / n / 4) - 1,
        min(1.0, 2 * sum(j.days > 7 for j in jobs) / n) * 2 - 1,
        sum(j.fullness >= 0.8 for j in jobs) / n * 2 - 1,
        sum(j.quality == "likely_good" for j in jobs) / n * 2 - 1,
        1.0,
    ])


class Agent:
    def __init__(self, theta=None, base: Weights = Weights()):
        self.theta = np.zeros(SHAPE) if theta is None else np.asarray(theta, dtype=float).reshape(SHAPE)
        self.base = base

    def multipliers(self, me, jobs, colleagues=()) -> dict:
        push = LIMIT * np.tanh(self.theta @ see(me, jobs, colleagues))
        return dict(zip(DECIDES, np.exp(push).tolist()))

    def __call__(self, me, jobs, colleagues=()) -> Weights:
        m = self.multipliers(me, jobs, colleagues)
        return replace(self.base, **{k: getattr(self.base, k) * m[k] for k in DECIDES})


def trained() -> Agent | None:
    return Agent(json.loads(FILE.read_text())["theta"]) if FILE.exists() else None


def in_service() -> Agent | None:
    """The agent the app may use: only after it has won on unseen regions ("in_service" in learned.json)."""
    return trained() if FILE.exists() and json.loads(FILE.read_text()).get("in_service") else None
