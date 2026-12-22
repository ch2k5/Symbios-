"""Trains the agent by reinforcement learning, in the simulated region.

    python -m ai.route_optimization.learn [generations]

State:   agent.see()          Action: five priorities          Episode: 12 working days of a new region
Reward:  useful litres - litres with no room - 2 x km, compared with the hand-tuned model on the same days

Method: evolution strategies (Salimans et al., 2017), a policy search that needs no gradient of the
simulator. Each generation tries pairs of opposite random changes on new regions, and moves the agent
towards the changes that earned more. Every few generations it is checked on validation regions, and
only the best checked agent is saved. The regions of benchmark.py are never used here.
"""

import json
import os
import sys
import time

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")

from multiprocessing import Pool
from pathlib import Path

import numpy as np

from .agent import DECIDES, FILE, SEES, SIZE, Agent
from .methods import our_agent
from .tune import goal
from .world import World

RESULTS = Path(__file__).parent / "results"
PAIRS, REGIONS = 12, 3
SPREAD, STEP = 0.15, 0.12
CHECK_EVERY = 3
VALIDATION = [(8000 + n, w) for n, w in enumerate((250, 320, 400, 400, 480, 550, 600, 350, 450, 280))]


def episode(task):
    theta, seed, workshops = task
    world = World(seed, workshops=workshops)
    return goal(world.run(our_agent(Agent(theta), rounds=0), days=10, warm=2))


def main(generations=24):
    rng = np.random.default_rng(3)
    theta, m, v = np.zeros(SIZE), np.zeros(SIZE), np.zeros(SIZE)
    curve, start = [], time.time()
    with Pool(9) as pool:
        plain = np.array(pool.map(episode, [(np.zeros(SIZE), *r) for r in VALIDATION], chunksize=1))
        best, best_gain = theta.copy(), 0.0
        for g in range(1, generations + 1):
            regions = [(20000 + 100 * g + n, int(rng.integers(250, 620))) for n in range(REGIONS)]
            noise = rng.standard_normal((PAIRS, SIZE))
            tries = np.concatenate([theta + SPREAD * noise, theta - SPREAD * noise])
            got = np.array(pool.map(episode, [(t, *r) for t in tries for r in regions], chunksize=1)).reshape(2 * PAIRS, REGIONS)
            # Rank inside each region: a big region does not count more than a small one.
            ranks = got.argsort(0).argsort(0) / (2 * PAIRS - 1) - 0.5
            score = ranks.mean(1)
            slope = (score[:PAIRS] - score[PAIRS:]) @ noise / (PAIRS * SPREAD)
            m, v = 0.8 * m + 0.2 * slope, 0.95 * v + 0.05 * slope**2  # Adam
            theta = theta + STEP * (m / (1 - 0.8**g)) / (np.sqrt(v / (1 - 0.95**g)) + 1e-8) * 0.5
            if g % CHECK_EVERY == 0 or g == generations:
                now = np.array(pool.map(episode, [(theta, *r) for r in VALIDATION], chunksize=1))
                gain = float(100 * (now.sum() / plain.sum() - 1))
                curve.append({"generation": g, "gain_percent": round(gain, 2)})
                if gain > best_gain:
                    best, best_gain = theta.copy(), gain
                    FILE.write_text(json.dumps({"theta": np.round(best, 4).tolist(), "sees": SEES, "decides": DECIDES, "generation": g,
                                                "validation_gain_percent": round(gain, 2), "in_service": False}, indent=1))
                RESULTS.mkdir(exist_ok=True)
                (RESULTS / "learning.json").write_text(json.dumps({"curve": curve, "episodes_per_generation": 2 * PAIRS * REGIONS}))
                print(f"generation {g}: {gain:+.2f}% on validation, {time.time() - start:.0f} s", flush=True)
    print("best", round(best_gain, 2))


if __name__ == "__main__":
    main(*map(int, sys.argv[1:]))
