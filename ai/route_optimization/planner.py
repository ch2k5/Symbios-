"""The plan: which requests, in what order (orienteering problem with capacity and time windows).

maximise    sum of values of the requests taken  -  minute * duration of the trip
subject to  litres <= free room,  requests <= count,  km <= reach,
            arrival inside opening hours,  back at the reception centre before the end of the day

Solved by insertion, then an iterated local search: remove a few requests at random, insert
better ones, reorder, keep the best. `exact()` proves how good it is on small cases.
"""

import random
from dataclasses import dataclass, field, replace

from .model import SERVICE_MIN, Collector, Job, Travel, Weights, value
from .ranking import rank

CANDIDATES = 30  # the top of the collector's list
ROUNDS = 60
STARTS = 6
PRICES = (1, 0.5, 0.2, 0.05)  # share of Weights.minute


@dataclass
class Plan:
    jobs: list[Job]
    arrivals: list[float]
    minutes: float
    km: float
    worth: float
    skipped: dict = field(default_factory=dict)  # high in the list but not in the plan, and why


class Problem:
    """Index 0 is the start, 1 the end, then the jobs."""

    def __init__(self, c: Collector, jobs: list[Job], end, count: int, travel: Travel, w: Weights, fixed: list[Job] = ()):
        self.c, self.jobs, self.count, self.w = c, [*fixed, *jobs], count + len(fixed), w
        self.fixed = set(range(2, len(fixed) + 2))
        self.t, self.d = travel([c.place, end, *(j.place for j in self.jobs)])
        self.v = [0, 0, *(value(j, w) for j in self.jobs)]
        # What is already taken has its own place in the truck.
        self.q = [0, 0, *(0.0 if i < len(fixed) else j.litres for i, j in enumerate(self.jobs))]

        self.late = {i + 2 for i, j in enumerate(self.jobs) if j.opens > c.now}

    def job(self, i) -> Job:
        return self.jobs[i - 2]

    def schedule(self, path):
        """Arrival at each stop and at the end, or None if a limit is broken."""
        at, km, a, times = self.c.now, 0.0, 0, []
        for i in path:
            at += self.t[a][i]
            km += self.d[a][i]
            j = self.job(i)
            at = max(at, j.opens)
            if at > j.closes and i not in self.fixed:
                return None
            times.append(at)
            at += SERVICE_MIN
            a = i
        at += self.t[a][1]
        km += self.d[a][1]
        if (at > self.c.until or km > self.c.reach) and any(i not in self.fixed for i in path):
            return None
        return times, at - self.c.now, km

    def ok(self, path) -> bool:
        return len(path) <= self.count and sum(self.q[i] for i in path) <= self.c.room + 1e-6

    def worth(self, path) -> float:
        s = self.schedule(path) if self.ok(path) else None
        return -1e18 if s is None else sum(self.v[i] for i in path) - self.w.minute * s[1]

    def insert(self, path, pool):
        """Adds the most profitable request at its best place, until nothing more pays."""
        path, pool = list(path), set(pool) - set(path)
        load = sum(self.q[i] for i in path)
        while pool and len(path) < self.count:
            moves = []
            line = [0, *path, 1]
            waits = any(i in self.late for i in path)
            for i in pool:
                if load + self.q[i] > self.c.room + 1e-6:
                    continue
                if waits or i in self.late:  # somebody opens later: waiting at the door counts too
                    before = self.schedule(path)
                    trips = [(self.schedule([*path[:p], i, *path[p:]]), p) for p in range(len(path) + 1)]
                    extra, at = min(((x[1] - before[1], p) for x, p in trips if x), default=(None, 0))
                    if extra is None:
                        continue
                    gain = self.v[i] - self.w.minute * extra
                else:
                    extra, at = min((self.t[a][i] + self.t[i][b] - self.t[a][b], p) for p, (a, b) in enumerate(zip(line, line[1:])))
                    gain = self.v[i] - self.w.minute * (extra + SERVICE_MIN)
                if gain > 0 or i in self.fixed:
                    moves.append((gain + (1e9 if i in self.fixed else 0), i, at))
            for _, i, at in sorted(moves, key=lambda m: (-m[0], m[1])):
                trial = [*path[:at], i, *path[at:]]
                if self.schedule(trial):
                    path = trial
                    pool.discard(i)
                    load += self.q[i]
                    break
            else:
                break
        return path

    def reorder(self, path):
        """Turns parts of the trip around, or moves one stop, while it saves time."""
        best, now = path, self.worth(path)
        better = True
        while better:
            better = False
            n = len(best)
            trials = [[*best[:a], *reversed(best[a:b]), *best[b:]] for a in range(n) for b in range(a + 2, n + 1)]
            for a in range(n):
                rest = [*best[:a], *best[a + 1:]]
                trials += [[*rest[:b], best[a], *rest[b:]] for b in range(n) if b != a]
            for trial in trials:
                x = self.worth(trial)
                if x > now + 1e-6:
                    best, now, better = trial, x, True
                    break
        return best

    def trim(self, path):
        """Removes stops that cost more than they bring."""
        while True:
            shorter = [[*path[:k], *path[k + 1:]] for k, i in enumerate(path) if i not in self.fixed]
            best = max(shorter, key=self.worth, default=path)
            if self.worth(best) <= self.worth(path) + 1e-6:
                return path
            path = best

    def solve(self, rounds=ROUNDS):
        rnd = random.Random(0)  # the same question always gets the same answer
        pool = range(2, len(self.jobs) + 2)
        # One request alone may not pay for the trip when three close together do. So the search
        # also starts from each of the most valuable ones.
        firsts = sorted((i for i in pool if i not in self.fixed), key=lambda i: -self.v[i])[:STARTS]
        begun = [self.insert([], pool)]
        if not self.fixed:
            begun += [self.insert([i], pool) for i in firsts if self.ok([i]) and self.schedule([i])]
        best = now = self.trim(self.reorder(max(begun, key=self.worth)))
        top = worth = self.worth(best)
        for _ in range(rounds if len(self.jobs) > 1 else 0):
            loose = [i for i in now if i not in self.fixed]
            if not loose:
                break
            out = set(rnd.sample(loose, min(len(loose), rnd.randint(1, 3))))
            banned = set(rnd.sample(sorted(out), 1)) if rnd.random() < 0.6 else set()
            trial = self.insert([i for i in now if i not in out], [i for i in pool if i not in banned])
            trial = self.trim(self.reorder(self.insert(trial, pool)))
            x = self.worth(trial)
            if x > worth - 0.02 * abs(worth):  # small steps back help to leave a dead end
                now, worth = trial, x
            if x > top + 1e-6:
                best, top = trial, x
        return best

    def exact(self):
        """Every possible trip (dynamic programming over sets). Small cases only, no fuel limit."""
        n = len(self.jobs)
        first, best, top = {}, [], self.worth([])
        layer = {(0, 0): (self.c.now, None)}
        back = {}
        for _ in range(min(n, self.count)):
            after = {}
            for (mask, a), (at, _) in layer.items():
                left = at + (SERVICE_MIN if a else 0)
                load = sum(self.q[i + 2] for i in range(n) if mask >> i & 1)
                for i in range(n):
                    if mask >> i & 1 or load + self.q[i + 2] > self.c.room + 1e-6:
                        continue
                    t = max(left + self.t[a][i + 2], self.jobs[i].opens)
                    if t > self.jobs[i].closes:
                        continue
                    key = (mask | 1 << i, i + 2)
                    if key not in after or t < after[key][0]:
                        after[key] = (t, a)
            back.update({k: v[1] for k, v in after.items()})
            for (mask, a), (at, _) in after.items():
                end = at + SERVICE_MIN + self.t[a][1]
                if end <= self.c.until:
                    x = sum(self.v[i + 2] for i in range(n) if mask >> i & 1) - self.w.minute * (end - self.c.now)
                    if x > top:
                        top, best = x, (mask, a)
            layer = after
        path = []
        while best:
            mask, a = best
            path.append(a)
            prev = back[best]
            best = (mask ^ 1 << (a - 2), prev) if prev else None
        return path[::-1], top


def plan(collector: Collector, jobs: list[Job], end: tuple[float, float], count: int, travel: Travel, w: Weights = Weights(),
         fixed: list[Job] = (), colleagues: list[Collector] = (), rounds: int = ROUNDS,
         fill: bool = True) -> Plan:
    """`fixed`: requests this collector has already taken. They stay in the plan."""
    ranked = rank(collector, jobs, travel, colleagues, w)
    listed = [r.job for r in ranked if r.fits][:CANDIDATES]
    # On a quiet day a collector's time is worth less. If the number asked for is not reached,
    # a minute is made cheaper, step by step, until it is or until a real limit stops it.
    p = path = None
    for cheaper in PRICES if fill else PRICES[:1]:
        q = Problem(collector, listed, end, count, travel, replace(w, minute=w.minute * cheaper), fixed)
        got = q.solve(rounds)
        if path is None or len(got) > len(path):
            p, path = q, got
        if len(path) >= min(q.count, len(q.jobs)):
            break
    if not path:
        return Plan([], [], 0, 0, 0, explain(p, [], ranked, count))
    times, minutes, km = p.schedule(path)
    return Plan([p.job(i) for i in path], times, minutes, km, p.worth(path), explain(p, path, ranked, count))


def explain(p: Problem, path, ranked, count) -> dict:
    """Why a request high in the list (the first five, or above the last one taken) is not in the plan."""
    chosen = {p.job(i).id for i in path}
    index = {j.id: i + 2 for i, j in enumerate(p.jobs)}
    last = max([4, *(n for n, r in enumerate(ranked) if r.job.id in chosen)])
    load = sum(p.q[i] for i in path)
    out = {}
    for r in ranked[: last + 1]:
        j = r.job
        if j.id in chosen:
            continue
        i = index.get(j.id)
        if not r.fits or load + j.litres > p.c.room + 1e-6:
            out[j.id] = "room"
        elif i is None:
            out[j.id] = "detour"
        elif p.c.now + p.t[0][i] > j.closes or j.opens > p.c.until:
            out[j.id] = "closed"
        elif len(path) >= p.count:
            out[j.id] = "count"
        else:
            trips = [p.schedule([*path[:k], i, *path[k:]]) for k in range(len(path) + 1)]
            out[j.id] = "detour" if any(trips) else "limits"
    return out


def shortest(start, places: list, end, travel: Travel) -> list[int]:
    """Best order when every stop must be made. Used when a plan changes on the way."""
    jobs = [Job(n, *place, litres=0) for n, place in enumerate(places)]
    p = Problem(Collector("me", *start, room=0), [], end, 0, travel, Weights(), jobs)
    return [p.job(i).id for i in p.solve(rounds=0)] if jobs else []
