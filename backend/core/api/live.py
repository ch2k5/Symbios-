"""The control room: trucks at work now, what the routes save, and what to do next."""

from collections import defaultdict
from datetime import timedelta

from django.conf import settings
from django.utils import timezone
from rest_framework.response import Response

from ai.route_optimization import value
from core.access import audit, endpoint, notify
from core.errors import Problem
from core.models import GOVERNMENT, Facility, ForecastRun, Request, Role, Route, User, Vehicle
from core.services import plan
from core.services.stock import outlooks

from . import pickup
from .collector import loaded
from .data import facility, route_brief, site_brief

DIESEL_DA = 31  # DA a litre since 1 January 2026
CO2_KG = 2.68  # for one litre of diesel burned
LATE_S = 20 * 60
FULL = 0.8


def truck(r: Route, now_s: float) -> dict:
    stops = list(r.stops.select_related("site").order_by("order"))
    done = [s for s in stops if s.status in ("collected", "missed")]
    going = next((s for s in stops if s.status == "on_the_way"), None)
    ahead = going or next((s for s in stops if s.status == "pending"), None)
    lat, lng = pickup.departure(r, r.depot)
    late = r.status == "in_progress" and ahead is not None and now_s - ahead.eta_s > LATE_S
    return {
        **route_brief(r), "geometry": r.geometry, "lat": lat, "lng": lng, "loaded": round(loaded(r.collector), 1),
        "state": "completed" if r.status == "completed" else "waiting" if r.status == "published" else "late" if late
        else "on_the_way" if going else "at_stop" if done else "ready",
        "progress": round(len(done) / len(stops), 3) if stops else 0,
        "next": {"name": ahead.site.name, "eta_s": ahead.eta_s} if ahead else None,
        "stops": [{"id": s.id, "order": s.order, "status": s.status, "site": site_brief(s.site)} for s in stops],
        "saved_m": saved(r),
    }


def saved(r: Route) -> float:
    base = (r.baseline or {}).get("distance_m") or 0
    return max(0.0, base - r.distance_m) if base and r.distance_m else 0.0


def next_action() -> dict | None:
    """The free request worth most now, and the collector best placed for it."""
    free = [r for r in Request.objects.filter(status="submitted").exclude(site__status__in=("rejected", "closed"))
            .select_related("site").prefetch_related("quality", "stops__route") if pickup.live_stop(r) is None]
    depot = Facility.objects.filter(active=True, is_depot=True).order_by("id").first()
    if depot is None:
        return None
    crews = []
    for user in User.objects.filter(role=Role.COLLECTOR, is_active=True).order_by("id"):
        route = pickup.running(user)
        try:
            vehicle = route.vehicle if route else pickup.free_vehicle(user)
        except Problem:
            continue
        crews.append((user, route, pickup.departure(route, depot), pickup.room_left(user, route, vehicle)))
    for r in sorted(free, key=lambda r: -value(pickup.job(pickup.Item(r, None, False)))):
        able = [c for c in crews if c[3] >= r.litres and (c[1] is None or c[1].waste_type == r.waste_type)]
        if not able:
            continue
        minutes, km = plan.roads([(r.site.lat, r.site.lng), *(c[2] for c in able)])
        best = min(range(len(able)), key=lambda n: minutes[0][n + 1])
        user, route, _, room = able[best]
        return {
            "request": r.id, "site": site_brief(r.site), "litres": r.litres, "waste_type": r.waste_type,
            "days": (timezone.now() - r.created_at).days, "collector": {"id": user.id, "name": user.name},
            "km": round(km[0][best + 1], 1), "minutes": round(minutes[0][best + 1]), "room": round(room), "busy": route is not None,
        }
    return None


@endpoint(GOVERNMENT)
def live(request):
    days = {"7": 7, "30": 30, "90": 90}.get(request.query_params.get("days"), 30)
    today, now = timezone.localdate(), timezone.localtime()
    now_s = now.hour * 3600 + now.minute * 60
    routes = Route.objects.exclude(status__in=("draft", "cancelled")).select_related("collector", "vehicle", "depot", "delivery")
    trucks = [truck(r, now_s) for r in routes.filter(day=today).order_by("id")]
    since = today - timedelta(days=days - 1)
    by_day, total = defaultdict(lambda: [0.0, 0.0]), {"m": 0.0, "fuel": 0.0, "base": 0.0, "routes": 0}
    for r in routes.filter(day__gte=since, day__lte=today):
        base, gain = (r.baseline or {}).get("distance_m") or 0, saved(r)
        by_day[r.day][0] += gain
        by_day[r.day][1] += base
        total["m"] += gain
        total["base"] += base
        total["fuel"] += gain / 100_000 * r.vehicle.fuel_per_100km
        total["routes"] += 1
    commune = request.query_params.get("commune", "")  # trucks and roads always cover the whole area
    states = [o for o in outlooks() if o.site.status not in ("rejected", "closed") and (not commune or o.site.commune == commune)]
    statuses = [s["status"] for t in trucks for s in t["stops"]]
    run = ForecastRun.objects.order_by("-at").first()
    return Response({
        "at": now, "trucks": trucks, "vehicles": Vehicle.objects.filter(active=True).count(),
        "facilities": [facility(f) for f in Facility.objects.filter(active=True)],
        "free": [{"id": r.id, "site": site_brief(r.site), "litres": r.litres} for r in
                 Request.objects.filter(status="submitted").select_related("site")],
        "stops": {"done": sum(s in ("collected", "missed") for s in statuses), "on_the_way": statuses.count("on_the_way"),
                  "pending": statuses.count("pending")},
        "nearly_full": sum(o.stock / o.waste.capacity >= FULL for o in states), "drums": len(states),
        "saved": {"km": round(total["m"] / 1000), "percent": round(100 * total["m"] / total["base"]) if total["base"] else 0,
                  "fuel": round(total["fuel"]), "da": round(total["fuel"] * DIESEL_DA), "co2": round(total["fuel"] * CO2_KG),
                  "routes": total["routes"]},
        "saved_by_day": [{"day": d, "percent": round(100 * by_day[d][0] / by_day[d][1], 1)}
                         for d in sorted(by_day) if by_day[d][1]],
        "action": next_action(),
        "system": {"agent": plan.AGENT is not None, "forecast_at": run.at if run else None, "sms": False, "demo": settings.DEMO_MODE},
    })


@endpoint((Role.SUPERVISOR, Role.ADMIN), "POST")
def assign(request):
    """A supervisor gives a free request to a collector, with the same rules as when the collector takes it."""
    user = User.objects.filter(pk=request.data.get("collector") or 0, role=Role.COLLECTOR, is_active=True).first()
    r = Request.objects.select_related("site").filter(pk=request.data.get("request") or 0).first()
    if user is None or r is None:
        raise Problem("not_found", 404)
    pickup.take_for(user, r.id)
    notify(user, "assigned", "/m/route", site=r.site.name)
    audit(request.user, "request_assigned", r.site.name, new={"collector": user.name})
    return Response({"ok": True})
