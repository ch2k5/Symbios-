import csv
from collections import defaultdict
from datetime import date, timedelta

from django.db import transaction
from django.db.models import Q
from django.http import HttpResponse
from django.utils import timezone
from rest_framework.response import Response

from core.access import audit, endpoint, notify, number, one_of, text
from core.errors import Problem
from core.models import (GOVERNMENT, Alert, Collection, Facility, ForecastRun, Request, Role, Route, Site, Stop, User,
                         Vehicle, Waste)
from core.services import routing, rules
from core.services.stock import local_day, outlook, outlooks

from .collector import correct_collection
from .data import (COLLECTION_LINKS, REQUEST_LINKS, collection_row, corrections, facility, request_data, route_brief,
                   route_full, site_brief, site_data)

PLANNERS = (Role.SUPERVISOR, Role.ADMIN)
WASTES = ("oil", "oily_water")


def day_of(raw, default=None) -> date:
    if not raw and default:
        return default
    try:
        return date.fromisoformat(str(raw))
    except ValueError:
        raise Problem("day_invalid", field="day")


def planning_day(raw) -> date:
    today, day = timezone.localdate(), day_of(raw, timezone.localdate())
    if not today <= day <= today + timedelta(days=rules.MAX_DAYS_AHEAD):
        raise Problem("day_range", field="day")
    return day


def filtered_collections(query):
    rows = Collection.objects.select_related("site", "vehicle", "collector").prefetch_related(*COLLECTION_LINKS)
    if query.get("waste") in WASTES:
        rows = rows.filter(waste_type=query["waste"])
    if query.get("commune"):
        rows = rows.filter(site__commune=query["commune"])
    if query.get("from"):
        rows = rows.filter(event_at__date__gte=day_of(query["from"]))
    if query.get("to"):
        rows = rows.filter(event_at__date__lte=day_of(query["to"]))
    if str(query.get("collector", "")).isdigit():
        rows = rows.filter(collector_id=query["collector"])
    if query.get("q"):
        q = query["q"].strip()
        rows = rows.filter(Q(reference__icontains=q) | Q(site__name__icontains=q))
    return rows.order_by("-event_at", "-id")


def totals(rows) -> dict:
    """One total per waste type. They are never added together (BR-22)."""
    result = {w: {"litres": 0.0, "count": 0} for w in WASTES}
    for waste, litres in rows.values_list("waste_type", "litres"):
        result[waste]["litres"] += litres
        result[waste]["count"] += 1
    return result


@endpoint(GOVERNMENT)
def overview(request):
    days = {"7": 7, "30": 30, "90": 90}.get(request.query_params.get("days"), 30)
    commune = request.query_params.get("commune", "")
    today = timezone.localdate()
    since = today - timedelta(days=days - 1)
    rows = filtered_collections({"from": since.isoformat(), "commune": commune})
    by_day, by_commune = defaultdict(lambda: dict.fromkeys(WASTES, 0.0)), defaultdict(lambda: dict.fromkeys(WASTES, 0.0))
    for at, waste, place, litres in rows.values_list("event_at", "waste_type", "site__commune", "litres"):
        by_day[local_day(at)][waste] += litres
        by_commune[place][waste] += litres
    states = [o for o in outlooks() if o.site.status not in ("rejected", "closed") and (not commune or o.site.commune == commune)]
    requests = [o for o in states if o.request]
    urgent = [o for o in states if o.readiness(today) == "urgent"]
    routes = Route.objects.filter(day=today).exclude(status__in=("draft", "cancelled")).select_related("collector", "vehicle").prefetch_related("stops")
    alerts = Alert.objects.filter(status="open").select_related("site", "route", "collection").order_by("-at")
    if commune:
        alerts = alerts.filter(site__commune=commune)
    return Response({
        "since": since, "until": today, "totals": totals(rows),
        "by_day": [{"day": d, **by_day[d]} for d in (since + timedelta(days=i) for i in range(days))],
        "by_commune": sorted(({"commune": k, **v} for k, v in by_commune.items()), key=lambda x: -x["oil"]),
        "open_requests": len(requests), "overdue_requests": sum(o.overdue(today) for o in requests),
        "needing_collection": sum(o.readiness(today) in ("ready", "urgent") for o in states),
        "urgent": [{"site": site_brief(o.site), **o.summary(today)} for o in urgent],
        "forecast": forecast_days(states, today),
        "routes": [route_brief(r) for r in routes],
        "alerts": [alert_data(a) for a in alerts[:6]], "alerts_open": alerts.count(),
    })


def alert_data(a) -> dict:
    return {
        "id": a.id, "type": a.type, "params": a.params, "at": a.at, "route_id": a.route_id,
        "collection_id": a.collection_id, "site": {"id": a.site_id, "name": a.site.name} if a.site else None,
    }


def forecast_days(states, today) -> list[dict]:
    result = []
    for i in range(1, rules.MAX_DAYS_AHEAD + 1):
        day, line = today + timedelta(days=i), dict.fromkeys(WASTES, 0.0)
        for o in states:
            line[o.waste.waste_type] += o.available(day)
        result.append({"day": day, **{k: round(v) for k, v in line.items()}})
    return result


def forecast_ranges(states, today, waste) -> list[dict]:
    """Total low and high per coming day: the sum of the sites' 80% ranges (a cautious, wide total)."""
    out = []
    for i in range(1, rules.MAX_DAYS_AHEAD + 1):
        day, low, high, known = today + timedelta(days=i), 0.0, 0.0, 0
        for o in states:
            span = o.range(day)
            litres = o.available(day)
            low, high = low + (span[0] if span else litres), high + (span[1] if span else litres)
            known += bool(span)
        out.append({"day": day, "range": {"low": round(low), "high": round(high), "sites_with_range": known}})
    return out


@endpoint(GOVERNMENT)
def forecast(request):
    today = timezone.localdate()
    day = planning_day(request.query_params.get("day") or (today + timedelta(days=1)).isoformat())
    waste = request.query_params.get("waste") if request.query_params.get("waste") in WASTES else "oil"
    commune = request.query_params.get("commune", "")
    states = [
        o for o in outlooks(waste_type=waste)
        if o.site.status not in ("rejected", "closed") and (not commune or o.site.commune == commune)
    ]
    by_commune = defaultdict(float)
    for o in states:
        by_commune[o.site.commune] += o.available(day)
    done = Stop.objects.filter(status="collected", route__waste_type=waste, forecast_litres__isnull=False,
                               collection__emptied=True, collection__event_at__gte=timezone.now() - timedelta(days=30))
    if commune:
        done = done.filter(site__commune=commune)
    pairs = list(done.values_list("forecast_litres", "collection__litres"))
    run = ForecastRun.objects.order_by("-at").first()
    return Response({
        "day": day, "waste_type": waste, "days": forecast_days(states, today),
        "range_days": [{"day": x["day"], **x["range"]} for x in forecast_ranges(states, today, waste)],
        "by_commune": sorted(({"commune": k, "litres": round(v)} for k, v in by_commune.items()), key=lambda x: -x["litres"]),
        "sites": [
            {"site": site_brief(o.site), "site_status": o.site.status, "has_request": bool(o.request),
             "open_that_day": routing.window(o.site, day) is not None, **o.summary(day)}
            for o in states
        ],
        "accuracy": {
            "collections": len(pairs),
            "average_error": round(sum(abs(a - b) for a, b in pairs) / len(pairs), 1) if pairs else None,
            "average_litres": round(sum(b for _, b in pairs) / len(pairs), 1) if pairs else None,
        },
        "model": {"at": run.at, "chosen": run.chosen, "error_average": run.error_average,
                  "error_regression": run.error_regression, "error_bayes": run.error_bayes,
                  "days_tested": run.days_tested} if run else None,
    })


@endpoint(GOVERNMENT)
def map_data(request):
    today = timezone.localdate()
    day = planning_day(request.query_params.get("day"))
    routes = Route.objects.filter(day=day).exclude(status__in=("draft", "cancelled")).select_related("collector", "vehicle").prefetch_related("stops")
    recent = filtered_collections({"from": (today - timedelta(days=7)).isoformat()})
    return Response({
        "day": day,
        "sites": [{"site": site_brief(o.site), **o.summary(day)} for o in outlooks() if o.site.status not in ("rejected", "closed")],
        "facilities": [facility(f) for f in Facility.objects.filter(active=True)],
        "routes": [{**route_brief(r), "geometry": r.geometry} for r in routes],
        "collections": [
            {"id": c.id, "reference": c.reference, "litres": c.litres, "waste_type": c.waste_type,
             "event_at": c.event_at, "site": site_brief(c.site)} for c in recent
        ],
    })


@endpoint(GOVERNMENT)
def requests(request):
    rows = Request.objects.select_related("site").prefetch_related(*REQUEST_LINKS)
    if request.query_params.get("status") != "all":
        rows = rows.filter(status__in=Request.OPEN)
    if request.query_params.get("waste") in WASTES:
        rows = rows.filter(waste_type=request.query_params["waste"])
    if request.query_params.get("commune"):
        rows = rows.filter(site__commune=request.query_params["commune"])
    data = [request_data(r) for r in rows.order_by("created_at")[:300]]
    return Response(sorted(data, key=lambda r: (not r["overdue"], r["created_at"])))


@endpoint(GOVERNMENT)
def collections(request):
    rows = filtered_collections(request.query_params)
    page = max(1, int(request.query_params.get("page", "1") if request.query_params.get("page", "1").isdigit() else 1))
    size = 25
    return Response({
        "totals": totals(rows), "count": rows.count(), "page": page, "size": size,
        "items": [collection_row(c) for c in rows[(page - 1) * size : page * size]],
        "collectors": list(User.objects.filter(role=Role.COLLECTOR).values("id", "name")),
    })


def cell(value) -> str:
    """Stops spreadsheet software from running text as a formula."""
    value = str(value)
    return "'" + value if value[:1] in "=+-@\t\r" else value


@endpoint(GOVERNMENT)
def collections_csv(request):
    rows = filtered_collections(request.query_params)
    response = HttpResponse("\ufeff", content_type="text/csv; charset=utf-8")  # BOM: Arabic opens correctly
    response["Content-Disposition"] = 'attachment; filename="collectes.csv"'
    out = csv.writer(response, delimiter=";")
    used = {k: v for k, v in request.query_params.items() if v and k != "page"}
    out.writerow(["Export du", timezone.localtime().strftime("%Y-%m-%d %H:%M")])
    out.writerow(["Filtres", cell(", ".join(f"{k}={v}" for k, v in used.items()) or "aucun")])
    out.writerow(["Référence", "Type", "Litres", "Date et heure", "Site", "Commune", "Collecteur", "Véhicule",
                  "Qualité estimée", "Litres livrés", "Confirmation"])
    names = {"oil": "Huile usagée", "oily_water": "Eau huileuse"}
    for c in rows:
        r = collection_row(c)
        out.writerow([
            r["reference"], names[c.waste_type], c.litres, timezone.localtime(c.event_at).strftime("%Y-%m-%d %H:%M"),
            cell(c.site.name), c.site.commune, cell(c.collector.name), c.vehicle.registration,
            r["quality"]["level"] if r["quality"] else "", r["delivered_litres"] or "", r["answer"]])
    audit(request.user, "export", "collections", new=used)
    return response


@endpoint(GOVERNMENT, "GET", "PATCH")
def collection(request, pk):
    c = Collection.objects.select_related("site", "vehicle", "collector", "stop__request", "stop__route").filter(pk=pk).first()
    if c is None:
        raise Problem("not_found", 404)
    if request.method == "PATCH":
        if request.user.role not in PLANNERS:
            raise Problem("forbidden", 403)
        correct_collection(request.user, c, request.data)
    drops = [line.drop_off for line in c.drop_lines.select_related("drop_off__facility")]
    return Response({
        **collection_row(c), "route_id": c.stop.route_id, "forecast_litres": c.stop.forecast_litres,
        "planned_litres": c.stop.planned_litres, "requested_litres": c.stop.request.litres if c.stop.request else None,
        "mixing": c.stop.request.mixing if c.stop.request else [], "checks": c.checks, "emptied": c.emptied,
        "litres_left": c.litres_left, "observation": c.observation, "received_at": c.received_at,
        "lat": c.lat, "lng": c.lng, "answer_litres": c.answer_litres, "answer_comment": c.answer_comment,
        "corrections": corrections(c),
        "quality_history": list(c.quality.order_by("at", "id").values("level", "reasons", "at")),
        "drop_offs": [{"facility": d.facility.name, "at": d.at, "litres": d.litres, "partial": d.partial,
                       "comment": d.comment} for d in drops],
    })


def collector_row(u: User) -> dict:
    return {"id": u.id, "name": u.name, "phone": u.phone, "licence_plate": u.licence_plate or None,
            "review": u.review or "staff", "review_reason": u.review_reason, "applied_at": u.applied_at,
            "collections": u.collections.count(), "active": u.is_active}


@endpoint(GOVERNMENT)
def collectors(request):
    """Collectors, applications first: the ones who signed up with their own truck wait for a decision."""
    rows = User.objects.filter(role=Role.COLLECTOR)
    review = request.query_params.get("review", "")
    if review == "staff":
        rows = rows.filter(review="")
    elif review:
        rows = rows.filter(review=review)
    order = {"awaiting": 0, "rejected": 1, "accepted": 2, "": 3}
    return Response(sorted((collector_row(u) for u in rows), key=lambda r: (order.get(r["review"], 3), r["name"])))


@endpoint((Role.SUPERVISOR, Role.ADMIN), "POST")
def collector_decision(request, pk):
    """Accept (the collector's truck joins the fleet under its plate) or refuse with a reason they will read."""
    u = User.objects.filter(pk=pk, role=Role.COLLECTOR).exclude(review="").first()
    if u is None:
        raise Problem("not_found", 404)
    decision, reason = one_of(request.data, "decision", ("accepted", "rejected")), text(request.data, "reason")
    if decision == "rejected" and not reason:
        raise Problem("required", field="reason")
    capacity = None
    if decision == "accepted":
        capacity = round(number(request.data, "capacity", low=100, high=20000, required=False) or 1000)
    with transaction.atomic():
        audit(request.user, "collector_review", u.name, u.review, {"review": decision, "reason": reason})
        u.review, u.review_reason = decision, reason
        u.save(update_fields=["review", "review_reason"])
        if decision == "accepted":
            Vehicle.objects.update_or_create(registration=u.licence_plate, defaults={"capacity": capacity, "active": True})
        notify(u, f"collector_{decision}", "/m", reason=reason)
    return Response(collector_row(u))


@endpoint(GOVERNMENT)
def sites(request):
    today, params = timezone.localdate(), request.query_params
    last = {}
    for site_id, at in Collection.objects.order_by("event_at").values_list("site_id", "event_at"):
        last[site_id] = at
    result = {}
    for o in outlooks():
        s = o.site
        row = result.setdefault(s.id, {**site_brief(s), "status": s.status, "created_at": s.created_at,
                                       "last_collection": last.get(s.id), "stocks": [], "last_data": None})
        row["stocks"].append(o.summary(today))
        row["last_data"] = max(filter(None, (row["last_data"], o.last_data)), default=None)
    limit = timezone.now() - timedelta(days=rules.INACTIVE_DAYS)
    rows = list(result.values())
    for r in rows:
        r["inactive"] = r["status"] in ("verified", "awaiting") and r["created_at"] < limit and (
            r["last_data"] is None or r["last_data"] < limit)
    if params.get("q"):
        rows = [r for r in rows if params["q"].strip().lower() in r["name"].lower()]
    if params.get("commune"):
        rows = [r for r in rows if r["commune"] == params["commune"]]
    if params.get("status") == "inactive":
        rows = [r for r in rows if r["inactive"]]
    elif params.get("status"):
        rows = [r for r in rows if r["status"] == params["status"]]
    return Response(sorted(rows, key=lambda r: (r["status"] != "awaiting", r["name"])))


@endpoint(GOVERNMENT, "GET", "PATCH")
def site(request, pk):
    s = Site.objects.prefetch_related("wastes").select_related("owner").filter(pk=pk).first()
    if s is None:
        raise Problem("not_found", 404)
    if request.method == "PATCH":
        if request.user.role not in PLANNERS:
            raise Problem("forbidden", 403)
        new, reason = one_of(request.data, "status", ("verified", "rejected", "closed")), text(request.data, "reason")
        if new != "verified" and not reason:
            raise Problem("required", field="reason")
        with transaction.atomic():
            audit(request.user, "site_status", s.name, s.status, {"status": new, "reason": reason})
            s.status, s.status_reason = new, reason
            s.save(update_fields=["status", "status_reason"])
            notify(s.owner, f"site_{new}", "/m/site", reason=reason)
    today = timezone.localdate()
    states = outlooks([s.id])
    return Response({
        **site_data(s),
        "stocks": [
            {**o.summary(today), "days": [
                {"day": d, "litres": round(o.available(d)), "readiness": o.readiness(d),
                 **dict(zip(("low", "high"), (round(v) for v in o.range(d)) if o.range(d) else (None, None)))}
                for d in (today + timedelta(days=i) for i in range(rules.MAX_DAYS_AHEAD + 1))]}
            for o in states
        ],
        "requests": [request_data(r) for r in s.requests.select_related("site").prefetch_related(*REQUEST_LINKS).order_by("-created_at")[:10]],
        "collections": [collection_row(c) for c in filtered_collections({}).filter(site=s)[:10]],
    })


# ---- Route planning -------------------------------------------------------


def busy(day, exclude=None):
    routes = Route.objects.filter(day=day, status__in=(*Route.ACTIVE, "completed"))
    if exclude:
        routes = routes.exclude(pk=exclude)
    return set(routes.values_list("collector_id", flat=True)), set(routes.values_list("vehicle_id", flat=True))


@endpoint(GOVERNMENT)
def planning(request):
    day = planning_day(request.query_params.get("day"))
    waste = request.query_params.get("waste") if request.query_params.get("waste") in WASTES else "oil"
    people, trucks = busy(day)
    chosen, left = routing.select(day, waste)
    routes = Route.objects.filter(day=day, waste_type=waste).exclude(status="cancelled").select_related("collector", "vehicle").prefetch_related("stops").order_by("id")
    return Response({
        "day": day, "waste_type": waste, "routes": [route_brief(r) for r in routes],
        "collectors": [{"id": u.id, "name": u.name, "busy": u.id in people}
                       for u in User.objects.filter(role=Role.COLLECTOR, is_active=True).order_by("id")],
        "vehicles": [{"id": v.id, "registration": v.registration, "capacity": v.capacity, "busy": v.id in trucks}
                     for v in Vehicle.objects.filter(active=True).order_by("id")],
        "depots": [facility(f) for f in Facility.objects.filter(active=True, is_depot=True)],
        "ready": {
            "sites": len(chosen), "litres": sum(c.litres for c in chosen),
            "not_visitable": len(left),
        },
    })


def crew(data, day) -> list:
    raw = data.get("crews")
    if not isinstance(raw, list) or not raw:
        raise Problem("crew_required", field="crews")
    people, trucks = busy(day)
    result = []
    for pair in raw:
        pair = pair if isinstance(pair, dict) else {}
        person = User.objects.filter(pk=pair.get("collector") or 0, role=Role.COLLECTOR, is_active=True).first()
        vehicle = Vehicle.objects.filter(pk=pair.get("vehicle") or 0, active=True).first()
        if not person or not vehicle:
            raise Problem("crew_required", field="crews")
        if person.id in people or vehicle.id in trucks:
            raise Problem("double_booking", 409, field="crews", collector=person.name, vehicle=vehicle.registration)
        people.add(person.id)
        trucks.add(vehicle.id)
        result.append((person, vehicle))
    return result


@endpoint(PLANNERS, "POST")
def generate(request):
    data = request.data
    day, waste = planning_day(data.get("day")), one_of(data, "waste_type", Waste.values)
    depot = Facility.objects.filter(pk=data.get("depot") or 0, active=True, is_depot=True).first()
    if depot is None:
        raise Problem("choose_one", field="depot")
    delivery = next((f for f in Facility.objects.filter(active=True, is_delivery=True) if waste in f.waste_types), None)
    if delivery is None:
        raise Problem("no_delivery_place", 409)
    crews = crew(data, day)
    if data.get("manual"):
        person, vehicle = crews[0]
        _, left = routing.select(day, waste)
        route = Route.objects.create(day=day, waste_type=waste, collector=person, vehicle=vehicle, depot=depot,
                                     delivery=delivery, manual=True, left_out=left)
        return Response({"routes": [route.id]}, status=201)
    built = routing.generate(day, waste, depot, delivery, crews)
    if not built:
        chosen, left = routing.select(day, waste)
        raise Problem("no_feasible_route", 409, ready=len(chosen), closed=sum(x["reason"] == "closed_day" for x in left))
    audit(request.user, "routes_generated", str(day), new=[r.id for r in built])
    return Response({"routes": [r.id for r in built]}, status=201)


def find_route(pk, lock=False) -> Route:
    # of=("self",): the joins below are nullable, and PostgreSQL will not lock those.
    rows = Route.objects.select_for_update(of=("self",)) if lock else Route.objects.all()
    route = rows.select_related("collector", "vehicle", "depot", "delivery").filter(pk=pk).first()
    if route is None:
        raise Problem("not_found", 404)
    return route


def route_response(route) -> Response:
    data = route_full(route)
    if route.status == "draft":  # sites that could still be added
        inside = {s["site"]["id"] for s in data["stops"]}
        chosen, _ = routing.select(route.day, route.waste_type)
        data["addable"] = [
            {**site_brief(c.site), "litres": c.litres, "reasons": c.reasons} for c in chosen if c.site.id not in inside
        ]
    return Response(data)


@endpoint(GOVERNMENT, "GET", "PATCH", "DELETE")
def route(request, pk):
    if request.method == "GET":
        return route_response(find_route(pk))
    if request.user.role not in PLANNERS:
        raise Problem("forbidden", 403)
    with transaction.atomic():
        r = find_route(pk, lock=True)
        if request.data.get("version") != r.version:
            raise Problem("newer_version", 409)
        if request.method == "DELETE":
            cancel(request.user, r)
            return Response(status=204)
        if r.status != "draft":
            raise Problem("route_locked", 409)
        edit(r, request.data)
    return route_response(find_route(pk))


def edit(r: Route, data):
    """Applies a new stop order, collector or vehicle, then recalculates everything."""
    if "collector" in data:
        r.collector = User.objects.filter(pk=data["collector"] or 0, role=Role.COLLECTOR, is_active=True).first() or r.collector
    if "vehicle" in data:
        r.vehicle = Vehicle.objects.filter(pk=data["vehicle"] or 0, active=True).first() or r.vehicle
    current = {s.site_id: s for s in r.stops.select_related("site", "request")}
    stops = list(current.values())
    if "sites" in data:
        wanted = data["sites"]
        if not isinstance(wanted, list) or len(set(map(str, wanted))) != len(wanted):
            raise Problem("invalid", field="sites")
        chosen = {c.site.id: c for c in routing.select(r.day, r.waste_type)[0]}
        stops = []
        for site_id in wanted:
            if site_id in current:
                stops.append(current[site_id])
            elif site_id in chosen:
                stops.append(routing.make_stop(chosen[site_id], r.day))
            else:
                raise Problem("site_not_available", 409)
        Stop.objects.filter(pk__in=[s.pk for k, s in current.items() if k not in wanted]).delete()
        removed = [s for k, s in current.items() if k not in wanted]
        r.left_out = [x for x in r.left_out if x["site"] not in wanted] + [
            {**{k: v for k, v in site_brief(s.site).items() if k in ("name", "commune", "lat", "lng")},
             "site": s.site_id, "litres": s.planned_litres, "reason": "removed"} for s in removed]
    routing.finish(r, stops)
    r.version += 1
    r.save()
    for s in stops:
        s.route = r
        s.save()


def cancel(user, r: Route):
    if r.status == "draft":
        r.delete()
        return
    if r.status != "published":
        raise Problem("route_locked", 409)
    for s in r.stops.select_related("request", "site__owner"):
        if s.request and s.request.status == "planned":
            s.request.move("submitted", "route_cancelled")
        notify(s.site.owner, "visit_cancelled", f"/m/request/{s.request_id}" if s.request_id else "/m", day=str(r.day))
    r.status, r.version = "cancelled", r.version + 1
    r.save(update_fields=["status", "version"])
    notify(r.collector, "route_cancelled", "/m/route", day=str(r.day))
    audit(user, "route_cancelled", str(r.id))


def publish_route(user, r: Route):
    """Checks a draft, then assigns it and tells everyone. Call inside a transaction."""
    stops = list(r.stops.select_related("site__owner", "request").order_by("order"))
    if not stops:
        raise Problem("route_empty", 409)
    if sum(s.planned_litres for s in stops) > r.vehicle.capacity:
        raise Problem("over_vehicle_capacity", 409, value=r.vehicle.capacity)
    people, trucks = busy(r.day, exclude=r.pk)
    if r.collector_id in people or r.vehicle_id in trucks:
        raise Problem("double_booking", 409, collector=r.collector.name, vehicle=r.vehicle.registration)
    if routing.planned_sites(r.waste_type) & {s.site_id for s in stops}:
        raise Problem("site_already_planned", 409)
    now = timezone.now()
    for s in stops:
        state = outlook(s.site, r.waste_type)
        if state and state.request:  # includes a request sent after the draft was made
            s.request = state.request
            s.save(update_fields=["request"])
            if s.request.status == "submitted":
                s.request.move("planned", at=now)
        elif s.request:  # cancelled since the draft was made
            s.request = None
            s.save(update_fields=["request"])
        notify(s.site.owner, "planned", f"/m/request/{s.request_id}" if s.request_id else "/m", day=str(r.day))
    r.status, r.published_at, r.version = "published", now, r.version + 1
    r.save(update_fields=["status", "published_at", "version"])
    notify(r.collector, "route_published", "/m/route", day=str(r.day), stops=len(stops))
    audit(user, "route_published", str(r.id), new={"day": str(r.day), "stops": len(stops)})


@endpoint(PLANNERS, "POST")
def publish(request, pk):
    with transaction.atomic():
        r = find_route(pk, lock=True)
        if r.status != "draft":
            raise Problem("route_locked", 409)
        if request.data.get("version") != r.version:
            raise Problem("newer_version", 409)
        planning_day(r.day)
        publish_route(request.user, r)
    return route_response(find_route(pk))
