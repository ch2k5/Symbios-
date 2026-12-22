"""The data, and what a request is worth. All times in minutes, distances in km, volumes in litres."""

from dataclasses import dataclass
from typing import Callable, Hashable, Sequence

DRUM = 200.0  # one standard drum per workshop, until the real capacity is known
TARGET_DAYS = 7.0  # a request should be served within a week
SERVICE_MIN = 10.0

# How much of the oil can be recycled well. Assumed shares, to be replaced by laboratory results.
QUALITY = {"likely_good": 1.0, "not_enough": 0.8, "to_check": 0.7, "likely_mixed": 0.4}

# Minutes and km between two places
Travel = Callable[[Sequence[tuple[float, float]]], tuple[list[list[float]], list[list[float]]]]


@dataclass(frozen=True)
class Job:
    """One request from a workshop."""

    id: Hashable
    lat: float
    lng: float
    litres: float
    quality: str = "not_enough"
    days: float = 0.0  # since the request was sent
    opens: float = 0.0  # minutes after midnight
    closes: float = 1440.0

    @property
    def place(self):
        return self.lat, self.lng

    @property
    def fullness(self) -> float:
        return min(1.0, self.litres / DRUM)


@dataclass(frozen=True)
class Collector:
    id: Hashable
    lat: float
    lng: float
    room: float  # litres still free in the truck
    now: float = 0.0  # minutes after midnight
    until: float = 1440.0  # end of the working day
    reach: float = float("inf")  # km possible with the fuel in the tank

    @property
    def place(self):
        return self.lat, self.lng


@dataclass(frozen=True)
class Weights:
    """The trade-offs. Chosen by tune.py on simulated days that are not used for the results."""

    full: float = 0.3  # a full drum is worth up to 30% more: the workshop is about to have no room
    wait: float = 80.0  # litres added after 7 days, four times more after 14
    minute: float = 5.0  # litres that one minute of a collector's time must bring
    around: float = 0.05  # part of the value of close neighbours
    team: float = 60.0  # litres taken off a request that suits a colleague better
    near_min: float = 8.0  # what "close" means, in minutes


def value(job: Job, w: Weights = Weights()) -> float:
    """Useful litres, raised when the drum is nearly full and when the workshop has waited.

    The waiting part has no upper limit and does not depend on quality. So a small or poor
    request always ends up first: nothing is left aside for ever.
    """
    urgent = max(0.0, (job.fullness - 0.5) / 0.5) ** 2
    return job.litres * QUALITY[job.quality] * (1 + w.full * urgent) + w.wait * (job.days / TARGET_DAYS) ** 2
