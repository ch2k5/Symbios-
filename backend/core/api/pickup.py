"""Collectors choose their work: a shared list of requests, first come first served, and plans.

- A request taken alone is locked: nobody else sees it.
- A request in a plan stays open to others, except the next one: it waits until the plan's
  collector leaves for it or cancels the plan. When another collector takes one, the plan is
  calculated again from where its collector is.
"""

from dataclasses import dataclass
from datetime import timedelta

from django.db import transaction
from django.db.models import F, Q
from django.utils import timezone
from rest_framework.response import Response

from core.access import endpoint, notify, number
from core.errors import Problem
from core.models import Facility, Request, Role, Route, Stop, User, Vehicle, Waste
from core.services import distance, plan, quality, routing, rules
from core.services.stock import outlook

from .collector import close_route, loaded, state
from .data import facility, site_brief

LIVE = ("pending", "on_the_way")


@dataclass
class Item:
    request: Request
    stop: Stop | None  # in another collector's plan
    held: bool

    id = property(lambda s: s.request.id)
    lat = property(lambda s: s.request.site.lat)
    lng = property(lambda s: s.request.site.lng)
    litres = property(lambda s: s.request.litres)
    overdue = property(lambda s: (timezone.now() - s.request.created_at).days > rules.REQUEST_TARGET_DAYS)


def running(user) -> Route | None:
    mine = Route.objects.filter(collector=user).select_related("vehicle", "depot", "delivery")
    return (mine.filter(status="in_progress").order_by("day").first()
            or mine.filter(status="published", day=timezone.localdate()).first())


def free_vehicle(user) -> Vehicle:
    """The truck used last by this collector if nobody has it now, otherwise another free one."""
    busy = Route.objects.filter(status__in=Route.ACTIVE, day__lte=timezone.localdate()).exclude(collector=user)
    free = Vehicle.objects.filter(active=True).exclude(pk__in=busy.values("vehicle"))
    own = free.filter(registration=user.licence_plate).first() if user.licence_plate else None
    last = Route.objects.filter(collector=user, vehicle__in=free).order_by("-day", "-id").first()
    vehicle = own or (last.vehicle if last else free.order_by("id").first())
    if vehicle is None:
        raise Problem("no_free_vehicle", 409)
    return vehicle


def places(waste: str) -> tuple[Facility, Facility]:
    depot = Facility.objects.filter(active=True, is_depot=True).order_by("id").first()
    delivery = next((f for f in Facility.objects.filter(active=True, is_delivery=True) if waste in f.waste_types), None)
    if depot is None or delivery is None:
        raise Problem("no_delivery_place", 409)
    return depot, delivery


def departure(route: Route | None, depot: Facility) -> plan.Point:
    """Where the collector is, as far as the records tell: the last stop, otherwise the depot."""
    if route:
        going = route.stops.filter(status="on_the_way").select_related("site").first()
        last = going or route.stops.filter(status__in=("collected", "missed")).select_related("site").order_by("-done_at").first()
        if last:
            return last.site.lat, last.site.lng
    return depot.lat, depot.lng


def next_stop(route: Route) -> Stop | None:
    """The stop kept for the plan's collector. None while they are already on the way to one."""
    if route.stops.filter(status="on_the_way").exists():
        return None
    return route.stops.filter(status="pending").order_by("order").first()


def refresh(route: Route):
    """Puts the remaining stops in the best order from the current place, then measures the route."""
    stops = list(route.stops.select_related("site"))
    done = sorted((s for s in stops if s.status in ("collected", "missed")), key=lambda s: s.done_at)
    going = [s for s in stops if s.status == "on_the_way"]
    here, end = departure(route, route.depot), (route.delivery.lat, route.delivery.lng)
    by_site = {id(s.site): s for s in stops if s.status == "pending"}
    ahead = [by_site[id(site)] for site in plan.best_order(here, [s.site for s in by_site.values()], end)]
    line = [(s.site.lat, s.site.lng) for s in ahead]
    _, secs, _ = distance.matrix([here, *line])
    at = clock()[0] * 60 + (rules.SERVICE_S if going else 0)
    for i, s in enumerate(ahead):
        at += secs[i][i + 1]
        s.eta_s = at % 86400
        at += rules.SERVICE_S
    everything = [*done, *going, *ahead]
    for i, s in enumerate(everything):
        s.order = i + 1
        s.save(update_fields=["order", "eta_s"])
    points = [(route.depot.lat, route.depot.lng), *((s.site.lat, s.site.lng) for s in everything), end]
    route.distance_m, route.duration_s = plan.travel(points)
    route.distance_source = distance.matrix(points)[2]
    route.planned_litres = sum(s.planned_litres for s in everything if s.status != "missed")
    routing.set_baseline(route, everything)
    route.geometry = []  # drawn after the transaction, see draw()
    route.version += 1
    route.save()


def draw(route_id: int | None):
    """The line on the map comes from a web service, so it never holds up the database."""
    route = Route.objects.filter(pk=route_id).select_related("depot", "delivery").first()
    if route is None:
        return
    stops = route.stops.select_related("site").order_by("order")
    line = distance.geometry([(route.depot.lat, route.depot.lng), *((s.site.lat, s.site.lng) for s in stops),
                              (route.delivery.lat, route.delivery.lng)])
    Route.objects.filter(pk=route_id, version=route.version).update(geometry=line)


def shared(user, waste: str) -> list[Item]:
    """Requests this collector can see, with those kept for someone else marked."""
    found = []
    rows = Request.objects.filter(waste_type=waste, status__in=("submitted", "planned")).exclude(
        site__status__in=("rejected", "closed")).select_related("site").prefetch_related("quality", "stops__route")
    kept = {}
    for r in rows:
        stop = live_stop(r)
        if stop is None:
            if r.status == "submitted":
                found.append(Item(r, None, False))
        elif not stop.locked and stop.status == "pending" and stop.route.collector_id != user.id:
            if stop.route_id not in kept:
                kept[stop.route_id] = next_stop(stop.route)
            found.append(Item(r, stop, kept[stop.route_id] == stop))
    return found


WORK_DAY = (8 * 60, 17 * 60)  # minutes after midnight
LAST_PLAN = 16 * 60
AT_WORK = timedelta(hours=12)


def clock() -> tuple[float, bool]:
    """Minutes since midnight, and whether opening hours still matter. Outside the working day they
    are ignored, otherwise nothing could be planned (or shown) in the evening."""
    now = timezone.localtime()
    minutes = now.hour * 60 + now.minute
    return minutes, WORK_DAY[0] <= minutes < LAST_PLAN


def job(item: Item) -> plan.Job:
    """What the model needs to know about a request."""
    r = item.request
    known = quality.latest(r)
    _, strict = clock()
    pair = r.site.hours.get(str(timezone.localdate().weekday()))
    opens, closes = (routing.seconds(c) / 60 for c in pair) if pair else (0, 0)
    return plan.Job(r.id, r.site.lat, r.site.lng, r.litres, known["level"] if known else "not_enough",
                    (timezone.now() - r.created_at).total_seconds() / 86400, *((opens, closes) if strict else (0, 1440)))


def at_place(user_id: int, here: plan.Point, room: float, reach: float = float("inf")) -> plan.Collector:
    now, strict = clock()
    return plan.Collector(user_id, *here, room, now, WORK_DAY[1] if strict else now + 600, reach)


def colleagues(user, waste: str, depot: Facility) -> list[plan.Collector]:
    """Other collectors at work now for the same liquid, with their place and free space."""
    found = []
    here = Q(last_login__gte=timezone.now() - AT_WORK) | Q(routes__status="in_progress")
    for other in User.objects.filter(here, role=Role.COLLECTOR, is_active=True).exclude(pk=user.pk).distinct():
        route = running(other)
        if route is None:
            found.append(at_place(other.id, (depot.lat, depot.lng), 1000))
        elif route.waste_type == waste:
            found.append(at_place(other.id, departure(route, depot), room_left(other, route, route.vehicle)))
    return found


def live_stop(r: Request) -> Stop | None:
    return next((s for s in r.stops.all() if s.route.status in Route.ACTIVE and s.status in LIVE), None)


def row(item: Item, metres: int) -> dict:
    r = item.request
    return {
        "id": r.id, "site": site_brief(r.site), "litres": r.litres, "note": r.note, "metres": metres,
        "waiting_days": (timezone.now() - r.created_at).days, "overdue": item.overdue,
        "quality": quality.latest(r), "held": item.held, "in_plan": item.stop is not None,
    }


def room_left(user, route: Route | None, vehicle: Vehicle) -> float:
    waiting = sum(route.stops.filter(status__in=LIVE).values_list("planned_litres", flat=True)) if route else 0
    return max(0.0, vehicle.capacity - loaded(user) - waiting)


def situation(user, wanted: str | None):
    """Everything a choice depends on. A truck that is in use decides the liquid (BR-19)."""
    route = running(user)
    waste = route.waste_type if route else wanted if wanted in Waste.values else "oil"
    vehicle = route.vehicle if route else free_vehicle(user)
    depot, delivery = (route.depot, route.delivery) if route else places(waste)
    return route, waste, vehicle, depot, delivery


@endpoint(["collector"])
def requests(request):
    route, waste, vehicle, depot, _ = situation(request.user, request.query_params.get("waste"))
    items = {i.id: i for i in shared(request.user, waste)}
    here, room = departure(route, depot), room_left(request.user, route, vehicle)
    me, jobs, others = at_place(request.user.id, here, room), [job(i) for i in items.values()], colleagues(request.user, waste, depot)
    weights, focus = plan.priorities(me, jobs, others)
    ranked = plan.rank(me, jobs, plan.roads, others, weights)
    rows = [{**row(items[r.job.id], round(r.km * 1000)), "reasons": r.reasons} for r in ranked]
    return Response({
        "waste_type": waste, "fixed": route is not None, "focus": focus,
        "requests": sorted(rows, key=lambda r: (r["held"], r["in_plan"])),  # free, then in a colleague's plan, then kept
        "vehicle": {"registration": vehicle.registration, "capacity": vehicle.capacity, "fuel_per_100km": vehicle.fuel_per_100km},
        "room": round(room, 1),
    })


def own_route(user, waste: str) -> Route:
    route = running(user)
    now = timezone.now()
    if route is None:
        depot, delivery = places(waste)
        return Route.objects.create(
            day=timezone.localdate(), waste_type=waste, collector=user, vehicle=free_vehicle(user), depot=depot,
            delivery=delivery, status="in_progress", self_made=True, published_at=now, started_at=now)
    if route.waste_type != waste:
        raise Problem("other_liquid", 409)
    if route.status == "published":
        route.status, route.started_at = "in_progress", now
        route.save(update_fields=["status", "started_at"])
    return route


def add(route: Route, r: Request, locked: bool) -> Stop:
    o = outlook(r.site, r.waste_type)
    return Stop.objects.create(
        route=route, order=route.stops.count() + 1, site=r.site, request=r, planned_litres=r.litres, locked=locked,
        # For the dashboard only: collectors never see the forecast.
        forecast_litres=round(o.available(timezone.localdate()), 1) if o else None,
        reasons=[{"code": "requested", "days": (timezone.now() - r.created_at).days}])


def promise(r: Request):
    r.move("planned")
    notify(r.site.owner, "planned", f"/m/request/{r.id}", day=str(timezone.localdate()))


def hold(ids):
    """The first write of the transaction. A second collector waits here, then sees the result."""
    Request.objects.filter(pk__in=ids).update(changed_at=F("changed_at"))


def take_for(user, pk) -> None:
    """Gives a request to one collector, whoever decides it. Raises a Problem if somebody was faster."""
    lost = None
    with transaction.atomic():
        hold([pk])
        r = Request.objects.select_related("site__owner").filter(pk=pk).first()
        if r is None or r.status not in ("submitted", "planned") or r.site.status in ("rejected", "closed"):
            raise Problem("already_taken", 409)
        stop = live_stop(r)
        if stop and stop.route.collector_id == user.id:
            Stop.objects.filter(pk=stop.pk).update(locked=True)
            return
        if stop and (stop.locked or stop.status != "pending"):
            raise Problem("already_taken", 409)
        if stop and next_stop(stop.route) == stop:
            raise Problem("kept_for_plan", 409)
        route = own_route(user, r.waste_type)
        room = room_left(user, route, route.vehicle)
        if r.litres > room + 0.01:
            raise Problem("no_room", 409, value=round(room))
        if stop:
            lost = stop.route
            stop.delete()
            refresh(lost)
            notify(lost.collector, "plan_changed", "/m/route", site=r.site.name)
        else:
            promise(r)
        add(route, r, locked=True)
        refresh(route)
    draw(route.id)
    if lost:
        draw(lost.id)


@endpoint(["collector"], "POST")
def take(request, pk):
    take_for(request.user, pk)
    return state(request)


def fits(route: Route) -> bool:
    waiting = sum(route.stops.filter(status__in=LIVE).values_list("planned_litres", flat=True))
    return loaded(route.collector) + waiting <= route.vehicle.capacity + 0.01


def give_back(stop: Stop):
    r, day = stop.request, stop.route.day
    stop.delete()
    if r and r.status == "planned":
        r.move("submitted", "route_cancelled")
        notify(r.site.owner, "visit_cancelled", f"/m/request/{r.id}", day=str(day))


def tidy(route: Route):
    if not route.stops.exists():
        route.delete()
        return
    refresh(route)
    close_route(route)


@endpoint(["collector"], "POST")
def release(request, pk):
    with transaction.atomic():
        stop = Stop.objects.select_related("route__depot", "route__delivery", "route__collector", "request__site__owner").filter(
            pk=pk, route__collector=request.user, route__self_made=True).first()
        if stop is None:
            raise Problem("not_found", 404)
        if stop.status != "pending":
            raise Problem("already_leaving", 409)
        if not stop.locked:  # a plan is done as a whole, or cancelled as a whole
            raise Problem("part_of_plan", 409)
        route, route_id = stop.route, stop.route_id
        give_back(stop)
        tidy(route)
    draw(route_id)
    return state(request)


@endpoint(["collector"], "POST")
def preview(request):
    """Calculates a plan without keeping anything."""
    data = request.data
    route, waste, vehicle, depot, delivery = situation(request.user, data.get("waste_type"))
    count = int(number(data, "count", low=1, high=50))
    fuel = number(data, "fuel", above=0, high=1000, required=False)
    reach = float("inf") if fuel is None else fuel / vehicle.fuel_per_100km * 100
    room = room_left(request.user, route, vehicle)
    room = number(data, "litres", above=0, high=round(room), required=False) or room  # less than the truck can hold, if wished
    free = [i for i in shared(request.user, waste) if i.stop is None]
    here, end = departure(route, depot), (delivery.lat, delivery.lng)
    mine = [Item(s.request, s, False) for s in route.stops.filter(status="pending", request__isnull=False).select_related(
        "request__site").prefetch_related("request__quality")] if route else []
    known = {i.id: i for i in [*free, *mine]}
    me, jobs, others = at_place(request.user.id, here, room, reach), [job(i) for i in free], colleagues(request.user, waste, depot)
    weights, _ = plan.priorities(me, jobs, others)
    proposal = plan.plan(me, jobs, end, count, plan.roads, weights, fixed=[job(i) for i in mine], colleagues=others)
    chosen = [known[j.id] for j in proposal.jobs]
    new = [i for i in chosen if i.stop is None]
    points = [here, *((i.lat, i.lng) for i in chosen), end]
    metres, secs, _ = distance.matrix(points)
    total_m, total_s = plan.travel(points)
    at, rows = clock()[0] * 60, []
    for n, item in enumerate(chosen):
        at += secs[n][n + 1]
        rows.append({**row(item, metres[n][n + 1]), "eta_s": at % 86400, "mine": item.stop is not None})
        at += rules.SERVICE_S
    return Response({
        "stops": rows, "distance_m": total_m, "duration_s": total_s, "litres": sum(i.litres for i in chosen), "new": len(new),
        "fuel": round(total_m / 100_000 * vehicle.fuel_per_100km, 1), "available": len(free), "room": round(room),
        "skipped": [{"site": known[i].request.site.name, "reason": why} for i, why in proposal.skipped.items()],
        "hours_checked": clock()[1], "asked": count, "geometry": distance.geometry(points) if new else [],
        "start": {"lat": here[0], "lng": here[1]}, "delivery": facility(delivery),
    })


@endpoint(["collector"], "POST")
def accept(request):
    """Keeps the plan. Requests taken by someone else in the meantime are left out."""
    ids = request.data.get("requests")
    if not isinstance(ids, list) or not ids or not all(isinstance(i, int) for i in ids):
        raise Problem("required", field="requests")
    with transaction.atomic():
        hold(ids)
        rows = {r.id: r for r in Request.objects.select_related("site__owner").filter(pk__in=ids, status="submitted")}
        free = [rows[i] for i in ids if i in rows and live_stop(rows[i]) is None]
        if not free:
            raise Problem("plan_gone", 409)
        route = own_route(request.user, free[0].waste_type)
        room = room_left(request.user, route, route.vehicle)
        for r in free:
            if r.waste_type == route.waste_type and r.litres <= room + 0.01:
                room -= r.litres
                add(route, r, locked=False)
                promise(r)
        refresh(route)
    draw(route.id)
    return state(request)


@endpoint(["collector"], "POST")
def cancel(request):
    """Gives back what is left of the plan. Requests taken one by one are kept."""
    with transaction.atomic():
        route = running(request.user)
        if route is None or not route.self_made:
            raise Problem("not_found", 404)
        for stop in route.stops.filter(status="pending", locked=False).select_related("route", "request__site__owner"):
            give_back(stop)
        route_id = route.id
        tidy(route)
    draw(route_id)
    return state(request)
