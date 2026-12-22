"""Route proposals (09, section 6). Optimisation with OR-Tools, not machine learning."""

from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import date

from django.db import transaction
from django.utils import timezone

from core.models import Route, Stop

from . import distance, rules
from .stock import Outlook, is_open, outlooks


@dataclass
class Candidate:
    outlook: Outlook
    litres: float
    reasons: list
    urgent: bool

    @property
    def site(self):
        return self.outlook.site

    @property
    def point(self):
        return (self.site.lat, self.site.lng)


def seconds(clock: str) -> int:
    h, m = clock.split(":")
    return int(h) * 3600 + int(m) * 60


def window(site, day: date) -> tuple[int, int] | None:
    hours = site.hours.get(str(day.weekday()))
    if not hours:
        return None
    start, end = max(seconds(hours[0]), rules.DEPARTURE_S), min(seconds(hours[1]), rules.DAY_END_S)
    return (start, end - rules.SERVICE_S) if end - rules.SERVICE_S > start else None


def candidate(o: Outlook, day: date) -> Candidate:
    litres = o.request.litres if o.request else o.available(day)
    share = o.available(day) / o.waste.capacity
    reasons = []
    if o.overdue(day):
        reasons.append({"code": "overdue", "days": (day - o.request.created_at.date()).days})
    elif o.request:
        reasons.append({"code": "requested", "days": max(0, (day - o.request.created_at.date()).days)})
    else:
        reasons.append({"code": "forecast_only"})
    if share >= rules.READY_SHARE or not o.request:
        reasons.append({"code": "level", "percent": round(share * 100)})
    return Candidate(o, round(litres), reasons, o.readiness(day) == "urgent")


def planned_sites(waste_type: str) -> set[int]:
    """Sites waiting for a published visit, on any day from today. Planning and publishing share this rule."""
    return set(
        Stop.objects.filter(
            route__status__in=Route.ACTIVE, route__waste_type=waste_type, route__day__gte=timezone.localdate(),
            status__in=("pending", "on_the_way"),
        ).values_list("site_id", flat=True)
    )


def select(day: date, waste_type: str) -> tuple[list[Candidate], list[dict]]:
    """Ready sites that can be visited, and ready sites that cannot, with the reason."""
    planned = planned_sites(waste_type)
    chosen, left = [], []
    for o in outlooks(waste_type=waste_type):
        if o.site.status in ("rejected", "closed"):
            continue
        if o.request is None:  # collectors only visit workshops that asked; forecasts stay on the dashboard
            continue
        c = candidate(o, day)
        if c.litres <= 0:
            continue
        if o.site.id in planned:
            left.append(_left(c, "already_planned"))
        elif not is_open(o.site, day):
            left.append(_left(c, "closed_day"))
        elif window(o.site, day) is None:
            left.append(_left(c, "hours"))
        else:
            chosen.append(c)
    return chosen, left


def _left(c: Candidate, code: str) -> dict:
    return {
        "site": c.site.id, "name": c.site.name, "commune": c.site.commune,
        "lat": c.site.lat, "lng": c.site.lng, "litres": c.litres, "reason": code,
    }


def solve(candidates, vehicles, depot, delivery, day, limit_s=3) -> tuple[list[list[int]], list[int]]:
    """Returns candidate positions per vehicle in visiting order, and those not served."""
    from ortools.constraint_solver import pywrapcp, routing_enums_pb2

    points = [(depot.lat, depot.lng), (delivery.lat, delivery.lng), *(c.point for c in candidates)]
    metres, secs, _ = distance.matrix(points)
    n = len(vehicles)
    manager = pywrapcp.RoutingIndexManager(len(points), n, [0] * n, [1] * n)
    model = pywrapcp.RoutingModel(manager)
    node = manager.IndexToNode

    cost = model.RegisterTransitCallback(lambda a, b: metres[node(a)][node(b)])
    model.SetArcCostEvaluatorOfAllVehicles(cost)

    demands = [0, 0, *(int(c.litres) for c in candidates)]
    load = model.RegisterUnaryTransitCallback(lambda a: demands[node(a)])
    model.AddDimensionWithVehicleCapacity(load, 0, [v.capacity for v in vehicles], True, "load")

    def travel(a, b):
        return secs[node(a)][node(b)] + (rules.SERVICE_S if node(a) > 1 else 0)

    clock = model.RegisterTransitCallback(travel)
    model.AddDimension(clock, 3600, rules.DAY_END_S, False, "time")
    times = model.GetDimensionOrDie("time")
    for v in range(n):
        times.CumulVar(model.Start(v)).SetRange(rules.DEPARTURE_S, rules.DAY_END_S)
    for i, c in enumerate(candidates):
        index = manager.NodeToIndex(i + 2)
        times.CumulVar(index).SetRange(*window(c.site, day))
        value = int(c.litres * rules.METRES_PER_LITRE * (rules.URGENT_FACTOR if c.urgent else 1))
        model.AddDisjunction([index], max(value, 1000))

    params = pywrapcp.DefaultRoutingSearchParameters()
    params.first_solution_strategy = routing_enums_pb2.FirstSolutionStrategy.PARALLEL_CHEAPEST_INSERTION
    params.local_search_metaheuristic = routing_enums_pb2.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH
    params.time_limit.FromMilliseconds(int(limit_s * 1000))
    solution = model.SolveWithParameters(params)
    if solution is None:
        return [[] for _ in vehicles], list(range(len(candidates)))
    routes, served = [], set()
    for v in range(n):
        index, order = solution.Value(model.NextVar(model.Start(v))), []
        while not model.IsEnd(index):
            order.append(node(index) - 2)
            index = solution.Value(model.NextVar(index))
        routes.append(order)
        served.update(order)
    return routes, [i for i in range(len(candidates)) if i not in served]


def measure(route: Route, stops: list[Stop]) -> None:
    """Fills distance, arrival times and warnings for stops in the given order."""
    points = [
        (route.depot.lat, route.depot.lng),
        *((s.site.lat, s.site.lng) for s in stops),
        (route.delivery.lat, route.delivery.lng),
    ]
    metres, secs, source = distance.matrix(points)
    now, total, load = rules.DEPARTURE_S, 0, 0.0
    for i, stop in enumerate(stops):
        now += secs[i][i + 1]
        total += metres[i][i + 1]
        load += stop.planned_litres
        stop.order, stop.warnings = i + 1, []
        hours = window(stop.site, route.day)
        if hours is None:
            stop.warnings.append("closed_day")
        else:
            now = max(now, hours[0])
            if now > hours[1]:
                stop.warnings.append("hours")
        if load > route.vehicle.capacity:
            stop.warnings.append("capacity")
        stop.eta_s = now
        now += rules.SERVICE_S
    route.planned_litres = load
    route.distance_m = total + (metres[-2][-1] if stops else 0)
    route.duration_s = now + (secs[-2][-1] if stops else 0) - rules.DEPARTURE_S
    route.distance_source = source


def set_baseline(route: Route, stops: list[Stop]) -> list[tuple[float, float]]:
    """Same sites and vehicle, visited in registration order. Returns its points."""
    ordered = sorted(stops, key=lambda s: (s.site.created_at, s.site_id))
    points = [
        (route.depot.lat, route.depot.lng),
        *((s.site.lat, s.site.lng) for s in ordered),
        (route.delivery.lat, route.delivery.lng),
    ]
    metres, _, _ = distance.matrix(points)
    route.baseline = {
        "method": "registration_order",
        "distance_m": sum(metres[i][i + 1] for i in range(len(points) - 1)) if stops else 0,
        "litres": route.planned_litres,
        "order": [s.site_id for s in ordered],
    }
    return points


def finish(route: Route, stops: list[Stop]) -> None:
    """Measures, compares and draws one route. Does not save."""
    measure(route, stops)
    base_points = set_baseline(route, stops)
    if not stops:
        route.geometry, route.baseline["geometry"] = [], []
        return
    points = [
        (route.depot.lat, route.depot.lng),
        *((s.site.lat, s.site.lng) for s in stops),
        (route.delivery.lat, route.delivery.lng),
    ]
    with ThreadPoolExecutor(2) as pool:
        route.geometry, route.baseline["geometry"] = pool.map(distance.geometry, [points, base_points])


def make_stop(c: Candidate, day: date) -> Stop:
    return Stop(
        site=c.site, request=c.outlook.request, planned_litres=c.litres,
        forecast_litres=round(c.outlook.available(day), 1), reasons=c.reasons, order=0,
    )


def generate(day, waste_type, depot, delivery, crews, limit_s=3) -> list[Route]:
    """crews: list of (collector, vehicle). Saves draft routes and returns them."""
    chosen, left = select(day, waste_type)
    # A single site above every vehicle's capacity can never be served.
    largest = max(v.capacity for _, v in crews)
    left += [_left(c, "too_large") for c in chosen if c.litres > largest]
    chosen = [c for c in chosen if c.litres <= largest]
    if not chosen:
        return []
    orders, unserved = solve(chosen, [v for _, v in crews], depot, delivery, day, limit_s)
    spare = sum(v.capacity for _, v in crews) - sum(chosen[i].litres for o in orders for i in o)
    for i in unserved:
        left.append(_left(chosen[i], "capacity" if chosen[i].litres > spare else "far_or_late"))
    built = []
    for (collector, vehicle), order in zip(crews, orders):
        if not order:
            continue
        route = Route(
            day=day, waste_type=waste_type, collector=collector, vehicle=vehicle,
            depot=depot, delivery=delivery, left_out=left,
        )
        stops = [make_stop(chosen[i], day) for i in order]
        finish(route, stops)
        built.append((route, stops))
    with transaction.atomic():
        Route.objects.filter(day=day, waste_type=waste_type, status="draft").delete()
        for route, stops in built:
            route.save()
            for s in stops:
                s.route = route
            Stop.objects.bulk_create(stops)
    return [r for r, _ in built]
