"""Connects the app to ai/route_optimization: the ranked list, the plan, and the order after a change."""

from ai.route_optimization import Collector, Job, Weights, plan, rank, shortest
from ai.route_optimization.agent import DECIDES, in_service

from . import distance, rules

Point = tuple[float, float]


def roads(points):
    """Minutes and km. Real road distances when they are stored, otherwise an estimate."""
    metres, secs, _ = distance.matrix(points)
    return [[s / 60 for s in row] for row in secs], [[m / 1000 for m in row] for row in metres]


def travel(points: list[Point]) -> tuple[int, int]:
    """Metres and seconds along the points, in this order, with the time spent at each stop."""
    metres, secs, _ = distance.matrix(points)
    legs = range(len(points) - 1)
    return sum(metres[i][i + 1] for i in legs), sum(secs[i][i + 1] for i in legs) + rules.SERVICE_S * max(0, len(points) - 2)


def best_order(start: Point, items: list, end: Point) -> list:
    """items need .lat and .lng. All of them must be visited."""
    return [items[i] for i in shortest(start, [(i.lat, i.lng) for i in items], end, roads)]


AGENT = in_service()


def priorities(me: Collector, jobs: list[Job], others: list[Collector]) -> tuple[Weights, str | None]:
    """The priorities for this situation, and the one the learned agent raised most, if any."""
    if AGENT is None or not jobs:
        return Weights(), None
    raised = AGENT.multipliers(me, jobs, others)
    top = max(DECIDES, key=raised.get)
    return AGENT(me, jobs, others), top if raised[top] >= 1.15 else None


__all__ = ["Collector", "Job", "best_order", "plan", "priorities", "rank", "roads", "travel"]
