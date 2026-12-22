"""A simulated region: workshops that keep producing oil, collectors that work real days.

Invented, but with plausible orders of magnitude. The same days are given to every method,
so the only difference between two results is how collectors choose.
"""

import random
from dataclasses import dataclass, field

from .model import DRUM, QUALITY, SERVICE_MIN, Collector, Job
from .travel import Roads

CENTRES = {  # lat, lng, share of the workshops
    "Bab Ezzouar": (36.7206, 3.1828, 12), "Dar El Beïda": (36.7133, 3.2125, 12), "El Harrach": (36.7167, 3.1333, 14),
    "Oued Smar": (36.7090, 3.1660, 10), "Baraki": (36.6666, 3.0960, 10), "Bachdjerrah": (36.7230, 3.1130, 8),
    "Kouba": (36.7250, 3.0850, 10), "Birkhadem": (36.7150, 3.0500, 8), "Rouïba": (36.7380, 3.2800, 10), "Les Eucalyptus": (36.6640, 3.1480, 6),
}
# litres a day, share of the workshops, chances of good / to check / mixed oil. All assumed.
KINDS = {
    "oil_change": (26, 30, (0.80, 0.14, 0.06)), "mechanic": (10, 30, (0.70, 0.20, 0.10)), "service_station": (16, 10, (0.80, 0.14, 0.06)),
    "dealership": (22, 5, (0.90, 0.08, 0.02)), "heavy_vehicle": (28, 6, (0.60, 0.25, 0.15)), "motorcycle": (4, 6, (0.75, 0.17, 0.08)),
    "agricultural": (7, 3, (0.50, 0.30, 0.20)), "scrapyard": (6, 5, (0.25, 0.35, 0.40)), "body_shop": (2, 5, (0.55, 0.25, 0.20)),
}
DEPOT = (36.7012, 3.1745)
PLANT = (36.6720, 3.1050)
OPEN, CLOSE = 8 * 60, 17 * 60
UNLOAD_MIN = 20
FUEL_PER_100KM = 18
FRIDAY = 4


def place_near(rnd, area):
    lat, lng, _ = CENTRES[area]
    return lat + rnd.gauss(0, 0.012), lng + rnd.gauss(0, 0.015)


@dataclass
class Workshop:
    id: int
    kind: str
    place: tuple
    daily: float
    asks_at: float  # litres: some ask early, some when it already overflows
    hours: tuple
    quality: str = "likely_good"
    predicted: str = "likely_good"
    level: float = 0.0
    asked: float | None = None  # day, with the hour as a fraction
    litres: float = 0.0  # written in the request


@dataclass
class Truck:
    id: int
    capacity: float
    place: tuple = DEPOT
    now: float = OPEN
    load: float = 0.0
    done: bool = False

    def as_collector(self, reserve=0.0) -> Collector:
        return Collector(self.id, *self.place, self.capacity - self.load, self.now, CLOSE - UNLOAD_MIN - reserve)


@dataclass
class Tally:
    litres: float = 0.0
    useful: float = 0.0  # litres x share that can be recycled well
    clean: float = 0.0  # litres of good quality
    km: float = 0.0
    driving: float = 0.0  # minutes
    stops: int = 0
    lost: float = 0.0  # litres produced while the drum was full
    waits: list = field(default_factory=list)
    open_late: int = 0  # requests waiting more than 7 days at the end


class World:
    def __init__(self, seed: int, workshops=400, trucks=(1200, 1000), accuracy=0.8):
        self.rnd = random.Random(seed)
        self.roads = Roads()
        self.accuracy = accuracy  # share of right quality predictions
        self.trucks = trucks
        rnd, self.shops = self.rnd, []
        for n in range(workshops):
            kind = rnd.choices(list(KINDS), weights=[k[1] for k in KINDS.values()])[0]
            area = rnd.choices(list(CENTRES), weights=[c[2] for c in CENTRES.values()])[0]
            hours = rnd.choices([(480, 1020), (480, 720), (780, 1020), (540, 960)], weights=[80, 5, 5, 10])[0]
            s = Workshop(n, kind, place_near(rnd, area), KINDS[kind][0] * rnd.uniform(0.6, 1.5), DRUM * rnd.uniform(0.35, 1.0), hours)
            s.level = rnd.uniform(0, s.asks_at)
            self.batch(s)
            self.shops.append(s)
        self.roads.add([DEPOT, PLANT, *(s.place for s in self.shops)])
        # Everything random about the future is drawn now, so each method meets the same days.
        self.noise = [[rnd.gauss(1, 0.25) for _ in range(60)] for _ in self.shops]
        self.hour = [[rnd.random() for _ in range(60)] for _ in self.shops]
        self.next = [[self.draw(s) for _ in range(60)] for s in self.shops]
        self.used = [0] * len(self.shops)

    def draw(self, s):
        real = self.rnd.choices(["likely_good", "to_check", "likely_mixed"], weights=KINDS[s.kind][2])[0]
        guess = real if self.rnd.random() < self.accuracy else self.rnd.choice(list(QUALITY))
        return real, guess

    def batch(self, s):
        s.quality, s.predicted = self.draw(s)

    def produce(self, day: int, tally: Tally | None):
        for s in self.shops:
            made = max(0.0, s.daily * self.noise[s.id][day % 60])
            over = max(0.0, s.level + made - DRUM)
            s.level = min(DRUM, s.level + made)
            if tally:
                tally.lost += over
            if s.asked is None and s.level >= s.asks_at:
                s.asked, s.litres = day + (OPEN + self.hour[s.id][day % 60] * 480) / 1440, s.level

    def job(self, s, at) -> Job:
        return Job(s.id, *s.place, s.litres, s.predicted, max(0.0, at - s.asked), *s.hours)

    def collect(self, s, truck, at, tally):
        litres = min(s.level, truck.capacity - truck.load)
        truck.load += litres
        tally.litres += litres
        tally.useful += litres * QUALITY[s.quality]
        tally.clean += litres if s.quality == "likely_good" else 0
        tally.stops += 1
        tally.waits.append(at - s.asked)
        s.level, s.asked = s.level - litres, None
        s.quality, s.predicted = self.next[s.id][self.used[s.id] % 60]
        self.used[s.id] += 1

    def drive(self, truck, to, tally):
        minutes, km = self.roads.pair(truck.place, to)
        truck.now += minutes
        truck.place = to
        tally.km += km
        tally.driving += minutes

    def run(self, choose, days=24, warm=6) -> Tally:
        """`choose(truck, jobs, others, world)` returns the id of the next workshop or None. The first days do not count."""
        tally, unused = Tally(), Tally()
        for day in range(days + warm):
            count = tally if day >= warm else unused
            if day % 7 != FRIDAY:
                self.work(day, choose, count)
            self.produce(day, count)
        end = days + warm
        tally.open_late = sum(1 for s in self.shops if s.asked is not None and end - s.asked > 7)
        return tally

    def work(self, day, choose, tally):
        trucks = [Truck(n, c) for n, c in enumerate(self.trucks)]
        going = {}
        while any(not t.done for t in trucks):
            t = min((t for t in trucks if not t.done), key=lambda t: (t.now, t.id))
            going.pop(t.id, None)
            at = day + t.now / 1440
            jobs = [self.job(s, at) for s in self.shops if s.asked is not None and s.asked <= at and s.id not in going.values()]
            jobs = [j for j in jobs if self.possible(t, j)]
            pick = choose(t, jobs, [o for o in trucks if o is not t and not o.done], self) if jobs else None
            if pick is None:
                if t.load:
                    self.drive(t, PLANT, tally)
                    t.now += UNLOAD_MIN
                    t.load = 0
                    if t.now < CLOSE - 60:
                        continue
                t.done = True
                continue
            s = self.shops[pick]
            going[t.id] = pick  # nobody else can take it now
            self.drive(t, s.place, tally)
            t.now = max(t.now, s.hours[0])
            self.collect(s, t, day + t.now / 1440, tally)
            t.now += SERVICE_MIN

    def possible(self, t, j) -> bool:
        """The same limits for every method: space, opening hours, and back before the end of the day."""
        if j.litres > t.capacity - t.load + 1e-6:
            return False
        arrive = max(t.now + self.roads.pair(t.place, j.place)[0], j.opens)
        return arrive <= j.closes and arrive + SERVICE_MIN + self.roads.pair(j.place, PLANT)[0] + UNLOAD_MIN <= CLOSE
