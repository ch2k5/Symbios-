"""How far from the proven best plan? Compares the search with every possible trip, on small cases.

    python -m ai.route_optimization.proof
"""

import json
import random
import time
from multiprocessing import Pool
from pathlib import Path

from .model import Collector, Job, Weights
from .planner import Problem, plan
from .travel import Roads
from .world import DEPOT, PLANT

RESULTS = Path(__file__).parent / "results"


def case(rnd, n):
    jobs = [Job(i, 36.70 + rnd.uniform(-0.05, 0.05), 3.15 + rnd.uniform(-0.1, 0.1), rnd.choice([25, 60, 120, 180, 200, 400]),
                rnd.choice(["likely_good", "not_enough", "to_check", "likely_mixed"]), rnd.uniform(0, 12),
                opens=rnd.choice([480, 480, 780]), closes=rnd.choice([1020, 1020, 720 + 100])) for i in range(n)]
    return Collector(1, *DEPOT, rnd.choice([400, 800, 1200]), 480, 1000), jobs


def one(seed):
    rnd = random.Random(seed)
    c, jobs = case(rnd, 11)
    p = Problem(c, jobs, PLANT, rnd.choice([3, 5, 11]), Roads(), Weights())
    path, best = p.exact()
    return (best - p.worth(p.solve())) / max(1, sum(p.v[i] for i in path))


def main(n=400):
    with Pool(8) as pool:
        gaps = pool.map(one, range(n), chunksize=10)
    c, jobs = case(random.Random(1), 40)
    start = time.perf_counter()
    plan(c, jobs, PLANT, 12, Roads())
    out = {"cases": n, "requests_each": 11, "proven_best_found_percent": round(100 * sum(g < 1e-6 for g in gaps) / n, 1),
           "mean_gap_percent": round(100 * sum(gaps) / n, 2), "worst_gap_percent": round(100 * max(gaps), 1),
           "seconds_for_40_requests": round(time.perf_counter() - start, 2)}
    RESULTS.mkdir(exist_ok=True)
    (RESULTS / "proof.json").write_text(json.dumps(out, indent=1))
    print(out)


if __name__ == "__main__":
    main()
