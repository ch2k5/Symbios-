from datetime import timedelta

from django.db import IntegrityError, transaction
from django.db.models import Max
from django.utils import timezone
from rest_framework.response import Response

from core.access import audit, endpoint, notify, number, one_of, phone_number, text
from core.errors import Problem
from core.models import Alert, Collection, Request, Route, Site, SiteWaste, StockEntry, Stop, Vehicle, Waste
from core.places import COMMUNES, in_area
from core.services import handover, quality, rules
from core.services.routing import seconds
from core.services.stock import outlook, outlooks, starting_rates

from . import pickup
from .data import (COLLECTION_LINKS, REQUEST_LINKS, answer_state, collection_row, corrections, request_data, site_data)

MIXING = {"water", "coolant", "fuel", "solvent", "other", "unknown", "not_mixed"}


def own_site(request) -> Site:
    site = Site.objects.filter(owner=request.user).prefetch_related("wastes").first()
    if site is None:
        raise Problem("no_site", 404)
    return site


def clean_hours(raw) -> dict:
    if not isinstance(raw, dict) or not raw:
        raise Problem("hours_required", field="hours")
    hours = {}
    for day, pair in raw.items():
        try:
            start, end = pair
            if str(day) not in "0123456" or not 0 <= seconds(start) < seconds(end) < 86400:
                raise ValueError
        except (ValueError, TypeError, AttributeError):
            raise Problem("hours_invalid", field="hours")
        hours[str(day)] = [start, end]
    return hours


def save_site(request, site: Site | None) -> Site:
    data = request.data
    name = text(data, "name", 80)
    if len(name) < 2:
        raise Problem("name_short", field="name")
    kind = one_of(data, "type", Site.TYPES)
    other = text(data, "type_other", 80)
    if kind == "other" and not other:
        raise Problem("required", field="type_other")
    lat, lng = number(data, "lat"), number(data, "lng")
    if not in_area(lat, lng):
        raise Problem("outside_area", field="position")
    commune = one_of(data, "commune", COMMUNES)
    contact = phone_number(data.get("contact_phone") or request.user.phone)
    services = number(data, "services_per_day", low=0, high=500, required=False)
    hours = clean_hours(data.get("hours"))
    wastes = data.get("wastes")
    if not isinstance(wastes, list) or not wastes:
        raise Problem("waste_required", field="wastes")
    rows = {}
    for w in wastes:
        waste = one_of(w, "waste_type", Waste.values)
        capacity = number(w, "capacity", above=0, high=100000, required=False)
        level = number(w, "level", low=0, high=100000, required=site is None)
        if capacity is None:
            known = site.wastes.filter(waste_type=waste).first() if site else None
            capacity = max(known.capacity if known else 0, rules.containers(level or 0, waste))
        if level is not None and level > capacity:
            raise Problem("above_capacity", field="level", value=capacity)
        rows[waste] = (capacity, level)

    fields = dict(name=name, type=kind, type_other=other, lat=lat, lng=lng, commune=commune,
                  contact_phone=contact, hours=hours, services_per_day=services)
    with transaction.atomic():
        if site is None:
            site = Site.objects.create(owner=request.user, **fields)
        else:
            moved = (site.lat, site.lng) != (lat, lng)
            if moved and site.requests.filter(status="planned").exists():
                Alert.objects.create(type="position_changed", site=site)
            gone = site.wastes.exclude(waste_type__in=rows)
            if site.requests.filter(waste_type__in=gone.values("waste_type"), status__in=Request.OPEN).exists():
                raise Problem("waste_has_request", field="wastes")
            gone.delete()
            for k, v in fields.items():
                setattr(site, k, v)
            if site.status == "rejected":  # a corrected profile is checked again
                site.status, site.status_reason = "awaiting", ""
            site.save()
        for waste, (capacity, level) in rows.items():
            row, created = SiteWaste.objects.update_or_create(
                site=site, waste_type=waste, defaults={"capacity": capacity})
            if created or row.method == "declared":
                row.rates, row.method = starting_rates(site, waste), "declared"
                row.save()
            if level is not None:
                StockEntry.objects.create(site=site, waste_type=waste, kind="level", litres=level)
    return site


@endpoint(["owner"], "POST", "PATCH", "GET")
def site(request):
    if request.method == "GET":
        return Response(site_data(own_site(request)))
    if request.method == "POST":
        if Site.objects.filter(owner=request.user).exists():
            raise Problem("site_exists", 409)
        created = save_site(request, None)
        return Response(site_data(created), status=201)
    return Response(site_data(save_site(request, own_site(request))))


@endpoint(["owner"])
def home(request):
    s = own_site(request)
    open_requests = {
        r.waste_type: request_data(r)
        for r in s.requests.filter(status__in=Request.OPEN).prefetch_related(*REQUEST_LINKS)
    }
    visits = {
        v.route.waste_type: v.route.day
        for v in Stop.objects.filter(site=s, route__status__in=Route.ACTIVE, status__in=("pending", "on_the_way"))
        .select_related("route")
    }
    to_answer = [
        c.id for c in s.collections.filter(answer="awaiting").order_by("-event_at")[:5] if answer_state(c) == "awaiting"
    ]
    return Response({
        "site": site_data(s),
        "stocks": [
            {**o.summary(entered=True), "request": open_requests.get(o.waste.waste_type), "visit_day": visits.get(o.waste.waste_type)}
            for o in outlooks([s.id])
        ],
        "to_answer": to_answer,
    })


def clean_request(data, site, waste) -> dict:
    row = site.wastes.filter(waste_type=waste).first()
    if row is None:
        raise Problem("choose_one", field="waste_type")
    litres = number(data, "litres", above=0, high=100000)
    largest = Vehicle.objects.filter(active=True).aggregate(Max("capacity"))["capacity__max"]
    if largest and litres > largest:  # no truck could ever take it
        raise Problem("above_largest_truck", field="litres", value=largest)
    if litres > row.capacity and not data.get("confirmed"):
        raise Problem("confirm_above_capacity", field="litres", value=row.capacity)
    mixing = data.get("mixing") or []
    if not isinstance(mixing, list) or not set(mixing) <= MIXING:
        raise Problem("choose_one", field="mixing")
    if len(mixing) > 1 and {"unknown", "not_mixed"} & set(mixing):
        raise Problem("mixing_conflict", field="mixing")
    return {"litres": litres, "mixing": sorted(set(mixing)), "note": text(data, "note")}


@endpoint(["owner"], "GET", "POST")
def requests(request):
    s = own_site(request)
    if request.method == "GET":
        rows = s.requests.select_related("site").prefetch_related(*REQUEST_LINKS).order_by("-created_at")[:100]
        return Response([request_data(r) for r in rows])
    if s.status in ("rejected", "closed"):
        raise Problem("site_not_active", 403)
    waste = one_of(request.data, "waste_type", Waste.values)
    existing = s.requests.filter(waste_type=waste, status__in=Request.OPEN).first()
    if existing:  # BR-02: open the existing one
        return Response(request_data(existing))
    fields = clean_request(request.data, s, waste)
    now = timezone.now()
    try:
        with transaction.atomic():
            r = Request.objects.create(
                site=s, waste_type=waste, created_at=now, changed_at=now,
                history=[{"status": "submitted", "at": now.isoformat(), "reason": ""}], **fields)
    except IntegrityError:  # two taps at the same moment
        return Response(request_data(s.requests.get(waste_type=waste, status__in=Request.OPEN)))
    quality.for_request(r)
    return Response(request_data(r), status=201)


@endpoint(["owner"], "GET", "PATCH", "DELETE")
def request_detail(request, pk):
    r = own_site(request).requests.select_related("site").filter(pk=pk).first()
    if r is None:
        raise Problem("not_found", 404)
    if request.method == "GET":
        return Response(request_data(r))
    if r.status not in ("submitted", "planned"):
        raise Problem("request_locked", 409)
    active = Stop.objects.filter(request=r, route__status__in=Route.ACTIVE, status="pending").select_related(
        "route__depot", "route__delivery", "route__collector", "route__vehicle", "request__site__owner").first()
    with transaction.atomic():
        if request.method == "DELETE":
            r.move("cancelled")
            if active and active.route.self_made:  # the collector does not travel for nothing
                route = active.route
                active.delete()
                notify(route.collector, "request_withdrawn", "/m/route", site=r.site.name)
                pickup.tidy(route)
            elif active:
                Alert.objects.create(type="request_cancelled", site=r.site, route=active.route)
        else:
            for k, v in clean_request(request.data, r.site, r.waste_type).items():
                setattr(r, k, v)
            r.save()
            quality.for_request(r)
            if active and active.route.self_made:
                route = active.route
                Stop.objects.filter(pk=active.pk).update(planned_litres=r.litres)
                if not pickup.fits(route):  # now more than the truck can hold: back to the list
                    pickup.give_back(active)
                    notify(route.collector, "request_too_big", "/m/route", site=r.site.name)
                pickup.tidy(route)
            elif active:
                Alert.objects.create(type="request_changed", site=r.site, route=active.route, params={"litres": r.litres})
    if active and active.route.self_made:
        pickup.draw(active.route_id)
    return Response(request_data(Request.objects.get(pk=r.pk)))


@endpoint(["owner"], "GET", "POST", "DELETE")
def stock(request):
    s = own_site(request)
    entries = s.stock_entries.order_by("-at", "-id")
    if request.method == "DELETE":  # only the owner's latest entry
        last = entries.first()
        if last is None or last.kind == "collection" or entries.count() == 1:
            raise Problem("nothing_to_undo", 409)
        last.delete()
    elif request.method == "POST":
        waste = one_of(request.data, "waste_type", list(s.wastes.values_list("waste_type", flat=True)))
        current = outlook(s, waste)
        kind = one_of(request.data, "kind", ("activity", "level"))
        services = None
        if kind == "level":
            litres = number(request.data, "litres", low=0)
            after = litres
        elif request.data.get("services") not in (None, ""):
            services = number(request.data, "services", above=0, high=1000)
            if services != int(services):
                raise Problem("whole_number", field="services")
            litres = services * s.litres_per_service
            after = current.known + litres
        else:
            litres = number(request.data, "litres", above=0)
            after = current.known + litres
        if after > current.waste.capacity:
            current.waste.capacity = rules.containers(after, waste)  # the workshop has another container
            current.waste.save(update_fields=["capacity"])
        StockEntry.objects.create(site=s, waste_type=waste, kind=kind, litres=litres, services=services)
    return Response({
        "stocks": [o.summary(entered=True) for o in outlooks([s.id])],
        "entries": list(entries.values("id", "waste_type", "kind", "litres", "services", "at")[:8]),
    })


def own_collections(request):
    return Collection.objects.filter(site__owner=request.user).select_related(
        "site", "vehicle", "collector").prefetch_related(*COLLECTION_LINKS)


@endpoint(["owner"])
def receipts(request):
    rows = [collection_row(c, person=False) for c in own_collections(request).order_by("-event_at")[:200]]
    year, totals = timezone.localdate().year, {}
    for r in rows:
        if timezone.localtime(r["event_at"]).year == year:
            totals[r["waste_type"]] = totals.get(r["waste_type"], 0) + r["litres"]
    return Response({"items": rows, "year": year, "totals": totals})


@endpoint(["owner"])
def handover_code(request):
    """The QR code and six digits the owner shows the collector at the gate. They renew every few minutes."""
    site = own_site(request)
    if site.status in ("rejected", "closed"):
        raise Problem("site_inactive", 409)
    return Response(handover.issue(site.id, timezone.now()))


@endpoint(["owner"], "GET", "POST")
def receipt(request, pk):
    c = own_collections(request).filter(pk=pk).first()
    if c is None:
        raise Problem("not_found", 404)
    if request.method == "POST":
        if answer_state(c) != "awaiting":
            raise Problem("answer_closed", 409)
        answer = one_of(request.data, "answer", ("confirmed", "disputed"))
        if answer == "disputed":
            c.answer_litres = number(request.data, "litres", low=0, high=100000)
            c.answer_comment = text(request.data, "comment")
        c.answer = answer
        with transaction.atomic():
            c.save()
            if answer == "disputed":
                Alert.objects.create(type="dispute", site=c.site, collection=c,
                                     params={"recorded": c.litres, "owner": c.answer_litres})
            audit(request.user, f"receipt_{answer}", c.reference)
    return Response({
        **collection_row(c, person=False), "observation": c.observation, "emptied": c.emptied,
        "answer_until": c.answer_from + timedelta(hours=rules.CONFIRM_HOURS), "answer_litres": c.answer_litres,
        "answer_comment": c.answer_comment, "corrections": corrections(c),
    })


