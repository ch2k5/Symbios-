"""How a collector could choose the next request. All of them face the same limits (World.possible)."""

import random

from .model import Weights
from .planner import plan
from .ranking import rank
from .world import PLANT


def at_random(seed=0):
    rnd = random.Random(seed)
    return lambda t, jobs, others, world: rnd.choice(jobs).id


def nearest(t, jobs, others, world):
    return min(jobs, key=lambda j: world.roads.pair(t.place, j.place)[0]).id


def largest(t, jobs, others, world):
    return max(jobs, key=lambda j: (j.litres, -j.id)).id


def oldest(t, jobs, others, world):
    return max(jobs, key=lambda j: (j.days, -j.id)).id


def our_list(w=Weights(), team=True):
    """Always takes the first request of our list."""

    def choose(t, jobs, others, world):
        near = [o.as_collector() for o in others] if team else []
        return next((r.job.id for r in rank(t.as_collector(), jobs, world.roads, near, w) if r.fits), None)

    return choose


def our_plan(w=Weights(), count=8, rounds=12, team=True, fill=True):
    """Follows our plan, calculated again after each stop, like the app when something changes."""

    def choose(t, jobs, others, world):
        near = [o.as_collector() for o in others] if team else []
        p = plan(t.as_collector(), jobs, PLANT, count, world.roads, w, colleagues=near, rounds=rounds, fill=fill)
        return p.jobs[0].id if p.jobs else None

    return choose


BASELINES = {"random": at_random(), "nearest": nearest, "largest": largest, "oldest": oldest}


def our_agent(agent, count=8, rounds=12):
    """The same plan, with priorities set by the learned agent before each decision."""

    def choose(t, jobs, others, world):
        near, me = [o.as_collector() for o in others], t.as_collector()
        p = plan(me, jobs, PLANT, count, world.roads, agent(me, jobs, near), colleagues=near, rounds=rounds)
        return p.jobs[0].id if p.jobs else None

    return choose
