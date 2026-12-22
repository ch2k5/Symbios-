"""python -m unittest ai.route_optimization.tests"""

import csv
import random
import unittest
from itertools import permutations

from .agent import SIZE, Agent
from .cases import DATA
from .model import Collector, Job, Weights, value
from .planner import Problem, plan, shortest
from .ranking import rank
from .travel import Roads

DEPOT, PLANT = (36.7012, 3.1745), (36.6720, 3.1050)


def roads(points):
    return Roads()(points)


def some(rnd, n, **more):
    return [Job(i, 36.70 + rnd.uniform(-0.05, 0.05), 3.15 + rnd.uniform(-0.1, 0.1), rnd.choice([25, 60, 120, 180, 200, 400]),
                rnd.choice(["likely_good", "not_enough", "to_check", "likely_mixed"]), rnd.uniform(0, 12),
                opens=rnd.choice([480, 480, 780]), closes=rnd.choice([1020, 1020, 720 + 300]), **more) for i in range(n)]


def me(**k):
    return Collector(**{"id": 1, "lat": DEPOT[0], "lng": DEPOT[1], "room": 1200, "now": 480, "until": 1000, **k})


class Value(unittest.TestCase):
    base = dict(id=0, lat=0, lng=0)

    def test_each_goal_counts(self):
        v = lambda **k: value(Job(**self.base, **{"litres": 150, "quality": "likely_good", "days": 1, **k}))
        self.assertGreater(v(litres=190), v())
        self.assertGreater(v(), v(quality="likely_mixed"))
        self.assertGreater(v(days=6), v())

    def test_a_nearly_full_drum_is_worth_more_per_litre(self):
        per = lambda n: value(Job(**self.base, litres=n)) / n
        self.assertAlmostEqual(per(40), per(100))
        self.assertGreater(per(190), per(120))

    def test_nothing_waits_for_ever(self):
        worst = lambda d: value(Job(**self.base, litres=10, quality="likely_mixed", days=d))
        best_today = value(Job(**self.base, litres=800, quality="likely_good", days=0))
        self.assertGreater(worst(45), best_today)


class List(unittest.TestCase):
    def test_depends_on_the_collector(self):
        jobs = some(random.Random(1), 20)
        west, east = me(lng=3.05), me(id=2, lng=3.27)
        self.assertNotEqual([r.job.id for r in rank(west, jobs, roads)][:8], [r.job.id for r in rank(east, jobs, roads)][:8])

    def test_two_collectors_at_one_place_do_not_get_the_same_first(self):
        jobs = some(random.Random(2), 20)
        a, b = me(), me(id=2)
        self.assertEqual(rank(a, jobs, roads)[0].job.id, rank(b, jobs, roads)[0].job.id)  # without a team: a conflict
        self.assertNotEqual(rank(a, jobs, roads, [b])[0].job.id, rank(b, jobs, roads, [a])[0].job.id)

    def test_complete_and_what_does_not_fit_is_last(self):
        jobs = some(random.Random(3), 25)
        got = rank(me(room=100), jobs, roads)
        self.assertEqual({r.job.id for r in got}, set(range(25)))
        fits = [r.fits for r in got]
        self.assertEqual(fits, sorted(fits, reverse=True))


class Plans(unittest.TestCase):
    def test_limits_always_hold(self):
        for seed in range(60):
            rnd = random.Random(seed)
            jobs = some(rnd, 30)
            c = me(room=rnd.choice([200, 600, 1200]), reach=rnd.choice([15, 40, 1000]), now=rnd.choice([480, 700, 900]))
            count = rnd.choice([1, 3, 8, 12])
            p = plan(c, jobs, PLANT, count, roads, rounds=10)
            self.assertLessEqual(len(p.jobs), count)
            self.assertLessEqual(sum(j.litres for j in p.jobs), c.room)
            self.assertEqual(len({j.id for j in p.jobs}), len(p.jobs))
            if p.jobs:
                self.assertLessEqual(p.km, c.reach)
                self.assertLessEqual(c.now + p.minutes, c.until + 1e-6)
            for j, at in zip(p.jobs, p.arrivals):
                self.assertTrue(j.opens - 1e-6 <= at <= j.closes)

    def test_close_to_the_proven_best(self):
        gaps = []
        for seed in range(40):
            rnd = random.Random(seed)
            p = Problem(me(room=rnd.choice([400, 800, 1200])), some(rnd, 9), PLANT, rnd.choice([3, 5, 9]), roads, Weights())
            path, best = p.exact()
            gaps.append((best - p.worth(p.solve())) / max(100, sum(p.v[i] for i in path)))  # share of the oil value
        self.assertLess(max(gaps), 0.10)
        self.assertLess(sum(gaps) / len(gaps), 0.01)
        self.assertGreaterEqual(min(gaps), -1e-9)  # nothing beats the proof

    def test_exact_agrees_with_trying_everything(self):
        for seed in range(6):
            p = Problem(me(room=600), some(random.Random(seed), 5), PLANT, 4, roads, Weights())
            brute = max(p.worth(list(x)) for n in range(5) for x in permutations(range(2, 7), n))
            self.assertAlmostEqual(p.exact()[1], brute, places=6)

    def test_taken_requests_stay(self):
        jobs = some(random.Random(4), 12)
        p = plan(me(room=500), jobs[2:], PLANT, 3, roads, fixed=jobs[:2])
        self.assertTrue({0, 1} <= {j.id for j in p.jobs})
        self.assertLessEqual(sum(j.litres for j in p.jobs if j.id > 1), 500)
        self.assertLessEqual(len(p.jobs), 5)

    def test_says_why_a_good_request_is_left_out(self):
        near = [Job(i, 36.70 + i / 500, 3.17, 180, "likely_good", 2) for i in range(4)]
        big = Job("big", 36.701, 3.171, 600, "likely_good", 0)
        self.assertEqual(set(plan(me(room=700), [*near, big], PLANT, 4, roads).skipped.values()), {"room"})
        self.assertEqual(set(plan(me(), near, PLANT, 2, roads).skipped.values()) | {"count"}, {"count"})

    def test_a_quiet_day_still_fills_the_plan(self):
        poor = [Job(i, 36.70, 3.10 + i / 30, 40, "likely_mixed", 0) for i in range(6)]  # none pays for its trip on a busy day
        self.assertEqual(len(plan(me(), poor, PLANT, 4, roads, fill=False).jobs), 0)
        self.assertEqual(len(plan(me(), poor, PLANT, 4, roads).jobs), 4)

    def test_same_question_same_answer(self):
        jobs = some(random.Random(5), 25)
        self.assertEqual(*([j.id for j in plan(me(), jobs, PLANT, 8, roads).jobs] for _ in range(2)))

    def test_shortest_order(self):
        rnd = random.Random(6)
        places = [j.place for j in some(rnd, 6)]
        length = lambda order: sum(Roads().pair(a, b)[0] for a, b in zip([DEPOT, *(places[i] for i in order)], [*(places[i] for i in order), PLANT]))
        got = shortest(DEPOT, places, PLANT, roads)
        self.assertEqual(sorted(got), list(range(6)))
        self.assertLess(length(got), 1.03 * min(map(length, permutations(range(6)))))

    def test_empty(self):
        self.assertEqual(plan(me(), [], PLANT, 5, roads).jobs, [])
        self.assertEqual(shortest(DEPOT, [], PLANT, roads), [])


class Learned(unittest.TestCase):
    """Whatever the agent has learned, the rules still hold."""

    def test_an_untrained_agent_is_the_model(self):
        jobs = some(random.Random(8), 15)
        self.assertEqual(Agent()(me(), jobs), Weights())

    def test_limits_hold_for_any_agent(self):
        for seed in range(25):
            rnd = random.Random(seed)
            jobs, c = some(rnd, 25), me(room=rnd.choice([300, 900]), reach=rnd.choice([20, 1000]))
            wild = Agent([rnd.gauss(0, 5) for _ in range(SIZE)])
            p = plan(c, jobs, PLANT, 6, roads, wild(c, jobs), rounds=5)
            self.assertLessEqual(sum(j.litres for j in p.jobs), c.room)
            self.assertLessEqual(p.km, c.reach)
            self.assertLessEqual(len(p.jobs), 6)

    def test_waiting_always_counts(self):
        rnd = random.Random(9)
        for _ in range(50):
            jobs = some(rnd, 12)
            w = Agent([rnd.gauss(0, 9) for _ in range(SIZE)])(me(), jobs)
            self.assertGreaterEqual(w.wait, Weights().wait / 4 - 1e-9)
            self.assertLessEqual(w.minute, Weights().minute * 4 + 1e-9)


class Cases(unittest.TestCase):
    def test_every_case_is_there_and_can_be_ranked_and_planned(self):
        with open(DATA / "requests.csv", encoding="utf-8") as f:
            rows = [r for r in csv.DictReader(f) if r["liquid"] == "oil"]
        self.assertEqual(len({(r["quality"], r["age"], r["fill"]) for r in rows}), 4 * 6 * 5)
        minutes = lambda t, other: int(t[:2]) * 60 + int(t[3:]) if t else other
        jobs = [Job(r["id"], float(r["lat"]), float(r["lng"]), float(r["litres"]), r["quality"], float(r["days_waiting"]),
                    minutes(r["opens"], 1), minutes(r["closes"], 0)) for r in rows]
        self.assertEqual(len(rank(me(), jobs, roads)), len(jobs))
        p = plan(me(), jobs, PLANT, 8, roads)
        self.assertGreater(len(p.jobs), 3)
        self.assertFalse(any(j.closes == 0 for j in p.jobs))  # never a closed workshop


if __name__ == "__main__":
    unittest.main()
