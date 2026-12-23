import uuid
from datetime import timedelta

from django.db import transaction
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework.response import Response

from core.access import audit, endpoint, notify, number, one_of, text
from core.errors import Problem
from core.models import (Alert, Collection, Correction, DropOff, DropOffLine, Facility, Request, Route, SiteWaste,
                         StockEntry, Stop)
from core.services import handover, quality, rules
from core.services.stock import outlook

from .data import facility, on_board, route_brief, route_full

MISSED = ("closed", "absent", "no_oil", "blocked", "refused", "wrong_waste", "vehicle_full", "other")
CLOSES_REQUEST = ("refused", "no_oil")  # BR-13


def client_id(data) -> uuid.UUID:
    try:
        return uuid.UUID(str(data.get("client_id")))
    except ValueError:
        raise Problem("required", field="client_id")


def event_time(data):
    """The phone's time, kept within reason because a phone clock can be wrong (EX-07)."""
    now = timezone.now()
    value = parse_datetime(str(data.get("event_at") or ""))
    if value is None or timezone.is_naive(value) or not now - timedelta(days=7) < value < now + timedelta(minutes=5):
        return now
    return min(value, now)


def position(data) -> dict:
    lat = number(data, "lat", low=-90, high=90, required=False)
    lng = number(data, "lng", low=-180, high=180, required=False)
    return {"lat": lat, "lng": lng} if lat is not None and lng is not None else {"lat": None, "lng": None}


def active_stop(request, pk) -> Stop:
    stop = (
        # of=("self",) locks the stop row only: PostgreSQL refuses FOR UPDATE on the
        # nullable side of the outer joins that select_related adds.
        Stop.objects.select_for_update(of=("self",)).select_related("route__vehicle", "site__owner", "request")
        .filter(pk=pk, route__collector=request.user).first()
    )
    if stop is None:
        raise Problem("not_found", 404)
    return stop


def check_running(stop: Stop):
    if stop.route.status != "in_progress":
        raise Problem("route_not_started", 409)


def loaded(collector) -> float:
    return sum(left for _, left in on_board(collector))


def close_route(route: Route):
    """Completes the route after the last result, once the truck is empty (07, C-06)."""
    waiting = route.stops.filter(status__in=("pending", "on_the_way")).exists()
    if route.status == "in_progress" and not waiting and loaded(route.collector) == 0:
        route.status, route.completed_at = "completed", timezone.now()
        route.save(update_fields=["status", "completed_at"])


def state(request) -> Response:
    today = timezone.localdate()
    mine = Route.objects.filter(collector=request.user).select_related("collector", "vehicle", "depot", "delivery")
    route = (
        mine.filter(status="in_progress").order_by("day").first()
        or mine.filter(status="published", day=today).first()
        or mine.filter(status="completed", day=today).order_by("-completed_at").first()
    )
    upcoming = mine.filter(status="published", day__gt=today).order_by("day").first()
    board = on_board(request.user)
    full = route_full(route) if route else None
    for s in full["stops"] if full else []:
        s["forecast_litres"] = None  # forecasts are for the dashboard, not for collectors
    return Response({
        "route": full,
        "next": route_brief(upcoming) if upcoming else None,
        "load": [
            {"id": c.id, "reference": c.reference, "site": c.site.name, "litres": left, "recorded": c.litres,
             "waste_type": c.waste_type, "event_at": c.event_at, "route_id": c.stop.route_id}
            for c, left in board
        ],
        "loaded": round(sum(left for _, left in board), 1),
        "facilities": [facility(f) for f in Facility.objects.filter(active=True, is_delivery=True)],
    })


@endpoint(["collector"])
def today(request):
    return state(request)


@endpoint(["collector"], "POST")
def start(request, pk):
    with transaction.atomic():
        route = Route.objects.select_for_update().filter(pk=pk, collector=request.user).first()
        if route is None:
            raise Problem("not_found", 404)
        if route.status == "published":
            if route.day != timezone.localdate():
                raise Problem("route_other_day", 409)
            if Route.objects.filter(collector=request.user, status="in_progress").exists():
                raise Problem("route_running", 409)
            if loaded(request.user):
                raise Problem("empty_truck_first", 409)  # BR-19
            route.status, route.started_at = "in_progress", event_time(request.data)
            route.save(update_fields=["status", "started_at"])
        elif route.status != "in_progress":
            raise Problem("route_changed", 409)
    return state(request)


@endpoint(["collector"], "POST")
def heading(request, pk):
    from .pickup import draw, refresh

    moved = None
    with transaction.atomic():
        stop = active_stop(request, pk)
        if stop.status == "pending":
            check_running(stop)
            stop.status, stop.locked = "on_the_way", True
            stop.save(update_fields=["status", "locked"])
            if stop.request and stop.request.status == "planned":
                stop.request.move("on_the_way", at=event_time(request.data))
            notify(stop.site.owner, "on_the_way", f"/m/request/{stop.request_id}" if stop.request_id else "/m")
            if stop.route.self_made:  # the rest of the plan now starts from this stop
                refresh(Route.objects.select_related("depot", "delivery").get(pk=stop.route_id))
                moved = stop.route_id
    if moved:
        draw(moved)
    return state(request)


def already_recorded(request, stop: Stop, sent: uuid.UUID) -> bool:
    """True when this record was received before (NFR-08). A different second result is flagged."""
    if stop.status not in ("collected", "missed"):
        return False
    if stop.client_id == sent:
        return True
    Alert.objects.create(type="second_result", site=stop.site, route=stop.route,
                         params={"sent": {k: request.data.get(k) for k in ("litres", "reason")}})
    return True


@endpoint(["collector"], "POST")
def collect(request, pk):
    data, sent = request.data, client_id(request.data)
    with transaction.atomic():
        stop = active_stop(request, pk)
        if already_recorded(request, stop, sent):
            return state(request)
        check_running(stop)
        route = stop.route
        if data.get("waste_type") != route.waste_type:
            raise Problem("wrong_waste", 409, field="waste_type")
        litres = number(data, "litres", above=0)
        room = route.vehicle.capacity - loaded(request.user)
        if litres > room + 0.01:
            raise Problem("over_capacity", field="litres", value=round(room, 1))
        unusual = abs(litres - stop.planned_litres) > rules.UNUSUAL_SHARE * stop.planned_litres
        if unusual and not data.get("confirmed"):
            raise Problem("confirm_unusual", field="litres", value=stop.planned_litres)
        if not isinstance(data.get("emptied"), bool):
            raise Problem("required", field="emptied")
        left = None if data["emptied"] else number(data, "litres_left", low=0, required=False)
        checks = data.get("checks") if isinstance(data.get("checks"), dict) else {}
        checks = {k: v for k, v in checks.items() if k in quality.CHECKS and v in ("yes", "no")}
        at = event_time(data)
        # Checked before anything is written: a wrong code must leave the stop as it was, so the collector retries.
        proof = handover.check(stop.site_id, data["handover"], at, f"handover:{stop.id}") if data.get("handover") else ""
        before = outlook(stop.site, route.waste_type)
        c = Collection.objects.create(
            client_id=sent, reference=f"COL-{stop.id:06d}", stop=stop, site=stop.site, collector=request.user,
            vehicle=route.vehicle, waste_type=route.waste_type, litres=litres, checks=checks,
            emptied=data["emptied"], litres_left=left, observation=text(data, "observation"),
            event_at=at, answer_from=timezone.now(), handover=proof,
            answer="confirmed" if proof else "awaiting", **position(data))
        if data["emptied"]:
            level = 0.0
        else:
            level = left if left is not None else max(0.0, (before.stock if before else 0) - litres)
        StockEntry.objects.create(site=stop.site, waste_type=route.waste_type, kind="collection", litres=level, at=at)
        stop.status, stop.done_at, stop.client_id = "collected", at, sent
        stop.save()
        open_request = stop.request
        if open_request is None:  # an unplanned request made after publishing is served too
            open_request = Request.objects.filter(
                site=stop.site, waste_type=route.waste_type, status__in=Request.OPEN, created_at__lte=at).first()
            if open_request:
                stop.request = open_request
                stop.save(update_fields=["request"])
        if open_request and open_request.status in Request.OPEN:
            open_request.move("collected", at=at)
        q = quality.for_collection(c)
        if q and q.level == "likely_mixed":
            Alert.objects.create(type="likely_mixed", site=stop.site, route=route, collection=c)
        notify(stop.site.owner, "collected", f"/m/receipt/{c.id}", litres=litres)
    return state(request)


@endpoint(["collector"], "POST")
def miss(request, pk):
    data, sent = request.data, client_id(request.data)
    with transaction.atomic():
        stop = active_stop(request, pk)
        if already_recorded(request, stop, sent):
            return state(request)
        check_running(stop)
        reason = one_of(data, "reason", MISSED)
        comment = text(data, "comment")
        if reason == "other" and not comment:
            raise Problem("required", field="comment")
        at = event_time(data)
        stop.status, stop.missed_reason, stop.comment = "missed", reason, comment
        stop.done_at, stop.client_id = at, sent
        stop.save()
        r = stop.request
        if r and r.status in Request.OPEN:
            if reason in CLOSES_REQUEST:
                r.move("not_collected", reason, at)
            else:
                if reason == "wrong_waste":
                    other = "oily_water" if r.waste_type == "oil" else "oil"
                    taken = Request.objects.filter(site=r.site, waste_type=other, status__in=Request.OPEN).exists()
                    if not taken:
                        capacity = r.site.wastes.get(waste_type=r.waste_type).capacity
                        SiteWaste.objects.get_or_create(
                            site=r.site, waste_type=other, defaults={"capacity": capacity, "rates": [0.0] * 7})
                        r.waste_type = other
                r.move("submitted", reason, at)
        Alert.objects.create(type="missed", site=stop.site, route=stop.route, params={"reason": reason})
        notify(stop.site.owner, "not_collected", f"/m/request/{r.id}" if r else "/m", reason=reason)
        close_route(stop.route)
    return state(request)


@endpoint(["collector"], "POST")
def drop_off(request):
    data, sent = request.data, client_id(request.data)
    if DropOff.objects.filter(client_id=sent).exists():
        return state(request)
    with transaction.atomic():
        board = on_board(request.user)
        if not board:
            raise Problem("truck_empty", 409)
        total = sum(left for _, left in board)
        place = Facility.objects.filter(pk=data.get("facility") or 0, active=True, is_delivery=True).first()
        if place is None:
            raise Problem("choose_one", field="facility")
        if board[0][0].waste_type not in place.waste_types:
            raise Problem("facility_refuses", field="facility")
        litres = number(data, "litres", above=0, high=total * 2)
        partial, comment = data.get("partial") is True, text(data, "comment")
        if partial and litres >= total:
            raise Problem("partial_too_much", field="litres", value=round(total, 1))
        differs = not partial and abs(total - litres) > rules.tolerance(total)
        if differs and not comment:
            raise Problem("difference_comment", field="comment", value=round(total - litres, 1))
        route = board[-1][0].stop.route
        drop = DropOff.objects.create(client_id=sent, route=route, facility=place, litres=litres, partial=partial,
                                      comment=comment, at=event_time(data))
        DropOffLine.objects.bulk_create([
            DropOffLine(drop_off=drop, collection=c, load=left * (litres / total if partial else 1),
                        litres=round(litres * left / total, 2))
            for c, left in board
        ])
        if differs:
            Alert.objects.create(type="difference", route=route, at=drop.at,
                                 params={"collected": round(total), "delivered": litres, "comment": comment})
        close_route(route)
    return state(request)


def correct_collection(user, c: Collection, data):
    new, reason = number(data, "litres", above=0, high=100000), text(data, "reason")
    if not reason:
        raise Problem("required", field="reason")
    if new == c.litres:
        raise Problem("same_value", field="litres")
    with transaction.atomic():
        Correction.objects.create(collection=c, old=c.litres, new=new, reason=reason, author=user)
        audit(user, "collection_corrected", c.reference, c.litres, new)
        c.litres, c.answer, c.answer_from = new, "awaiting", timezone.now()
        if user.role != "collector":
            if Alert.objects.filter(collection=c, type="dispute", status="open").update(status="resolved"):
                c.answer = "resolved"
        c.save()
        notify(c.site.owner, "corrected", f"/m/receipt/{c.id}", litres=new)


@endpoint(["collector"], "POST")
def correct(request, pk):
    c = Collection.objects.select_related("site__owner", "vehicle").filter(pk=pk, collector=request.user).first()
    if c is None:
        raise Problem("not_found", 404)
    if c.drop_lines.exists():
        raise Problem("correction_closed", 409)  # BR-16
    others = loaded(request.user) - c.litres
    new = number(request.data, "litres", above=0)
    if new + others > c.vehicle.capacity + 0.01:
        raise Problem("over_capacity", field="litres", value=round(c.vehicle.capacity - others, 1))
    correct_collection(request.user, c, request.data)
    return state(request)
