"""Chooses the trade-offs in Weights by trial, on simulated days used for nothing else (seeds 9000+).

    python -m ai.route_optimization.tune [trials]
"""

import os

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")  # one thread each: the work is shared between processes

import random
import sys
from multiprocessing import Pool

from .methods import nearest, our_plan
from .model import Weights
from .world import World

SEEDS = range(9000, 9004)
KM_IN_LITRES = 2.0  # what one km costs, in litres of oil. A choice, not a fact


def goal(r) -> float:
    """Oil that can be recycled, minus what workshops had no room for, minus the road."""
    return r.useful - r.lost - KM_IN_LITRES * r.km


def one(task):
    w, seed = task
    world = World(seed, workshops=(300, 400, 500, 600)[seed % 4])
    return goal(world.run(our_plan(w, rounds=6) if w else nearest, days=10, warm=3))


def main(trials=48):
    rnd = random.Random(1)
    tries = [None, Weights()] + [
        Weights(full=rnd.choice([0, 0.3, 0.6, 1.0, 1.5]), wait=rnd.choice([10, 25, 50, 80]), minute=rnd.choice([2, 3, 4, 5, 6, 8]),
                around=rnd.choice([0, 0.05, 0.1, 0.15, 0.25]), team=rnd.choice([0, 30, 60, 100]), near_min=rnd.choice([4, 6, 8, 12]))
        for _ in range(trials)
    ]
    tasks = [(w, s) for w in tries for s in SEEDS]
    with Pool(10) as pool:
        got = pool.map(one, tasks, chunksize=2)
    n = len(SEEDS)
    table = sorted(((sum(got[i * n:(i + 1) * n]) / n, w) for i, w in enumerate(tries)), key=lambda x: -x[0])
    for x, w in table[:8] + [t for t in table if t[1] in (None, Weights())]:
        print(round(x), w or "nearest first")


if __name__ == "__main__":
    main(*map(int, sys.argv[1:]))
