"""Turns records into the dictionaries sent to the interface."""

from datetime import timedelta

from django.utils import timezone

from core.models import Collection, Route
from core.services import quality, rules


def answer_state(c: Collection) -> str:
    if c.answer == "awaiting" and timezone.now() > c.answer_from + timedelta(hours=rules.CONFIRM_HOURS):
        return "no_response"
    return c.answer


def delivered(c: Collection) -> tuple[float, float]:
    """Litres accounted for by drop-offs, and the delivered share."""
    lines = c.drop_lines.all()
    return sum(x.load for x in lines), sum(x.litres for x in lines)


def on_board(collector) -> list[tuple[Collection, float]]:
    rows = Collection.objects.filter(
        collector=collector, event_at__gte=timezone.now() - timedelta(days=14)
    ).select_related("site", "stop__route").prefetch_related("drop_lines").order_by("event_at")
    pairs = [(c, c.litres - delivered(c)[0]) for c in rows]
    return [(c, left) for c, left in pairs if left > 0.05]


def site_brief(s) -> dict:
    return {"id": s.id, "name": s.name, "type": s.type, "commune": s.commune, "lat": s.lat, "lng": s.lng}


def site_data(s) -> dict:
    return {
        **site_brief(s), "type_other": s.type_other, "contact_phone": s.contact_phone, "hours": s.hours,
        "litres_per_service": s.litres_per_service, "services_per_day": s.services_per_day,
        "status": s.status, "status_reason": s.status_reason, "created_at": s.created_at,
        "wastes": [{"waste_type": w.waste_type, "capacity": w.capacity} for w in s.wastes.all()],
    }


def request_data(r) -> dict:
    stop = next((s for s in r.stops.all() if s.route.status in Route.ACTIVE and s.status in ("pending", "on_the_way")), None)
    collection = next((s.collection.id for s in r.stops.all() if hasattr(s, "collection")), None)
    waiting = (timezone.now() - r.created_at).days
    return {
        "id": r.id, "site": site_brief(r.site), "waste_type": r.waste_type, "litres": r.litres,
        "mixing": r.mixing, "note": r.note, "status": r.status, "reason": r.reason, "history": r.history,
        "created_at": r.created_at, "changed_at": r.changed_at, "waiting_days": waiting,
        "overdue": r.status in r.OPEN and waiting > rules.REQUEST_TARGET_DAYS,
        "planned_day": stop.route.day if stop else None, "collection_id": collection,
        "quality": quality.latest(r),
    }


REQUEST_LINKS = ("stops__route", "stops__collection", "quality")


def collection_row(c: Collection, person: bool = True) -> dict:
    accounted, share = delivered(c)
    row = {
        "id": c.id, "reference": c.reference, "waste_type": c.waste_type, "litres": c.litres,
        "event_at": c.event_at, "site": site_brief(c.site), "vehicle": c.vehicle.registration,
        "collector_ref": f"C-{c.collector_id:03d}", "quality": quality.latest(c), "answer": answer_state(c),
        "dropped": accounted >= c.litres - 0.05, "delivered_litres": share if accounted else None,
        "handover": c.handover or None,
    }
    if person:
        row["collector"] = {"id": c.collector_id, "name": c.collector.name}
    return row


COLLECTION_LINKS = ("drop_lines", "quality")


def corrections(c: Collection) -> list[dict]:
    return [
        {"old": x.old, "new": x.new, "reason": x.reason, "at": x.at, "by": x.author.role}
        for x in c.corrections.select_related("author").order_by("at")
    ]


def stop_data(s, contact: bool = True) -> dict:
    c = getattr(s, "collection", None)
    data = {
        "id": s.id, "order": s.order, "site": {**site_brief(s.site), "hours": s.site.hours},
        "planned_litres": s.planned_litres, "forecast_litres": s.forecast_litres, "reasons": s.reasons,
        "warnings": s.warnings, "confirmed": s.request_id is not None, "locked": s.locked, "eta_s": s.eta_s, "status": s.status,
        "missed_reason": s.missed_reason, "comment": s.comment, "done_at": s.done_at,
        "mixing": s.request.mixing if s.request else [], "note": s.request.note if s.request else "",
        "quality": quality.latest(c) if c else quality.latest(s.request) if s.request else None,
        "collection": {"id": c.id, "litres": c.litres, "reference": c.reference} if c else None,
    }
    if contact:
        data["site"]["contact_phone"] = s.site.contact_phone
    return data


def route_brief(r) -> dict:
    stops = list(r.stops.all())
    return {
        "id": r.id, "day": r.day, "waste_type": r.waste_type, "status": r.status, "manual": r.manual, "self_made": r.self_made,
        "collector": {"id": r.collector_id, "name": r.collector.name},
        "vehicle": {"id": r.vehicle_id, "registration": r.vehicle.registration, "capacity": r.vehicle.capacity,
                    "fuel_per_100km": r.vehicle.fuel_per_100km},
        "planned_litres": r.planned_litres, "distance_m": r.distance_m, "duration_s": r.duration_s,
        "distance_source": r.distance_source, "stops_total": len(stops),
        "stops_collected": sum(s.status == "collected" for s in stops),
        "stops_missed": sum(s.status == "missed" for s in stops),
        "collected_litres": sum(s.collection.litres for s in stops if s.status == "collected"),
        "version": r.version,
    }


def facility(f) -> dict:
    return {"id": f.id, "name": f.name, "lat": f.lat, "lng": f.lng, "is_depot": f.is_depot,
            "is_delivery": f.is_delivery, "waste_types": f.waste_types}


def route_full(r) -> dict:
    stops = r.stops.select_related("site", "request", "collection").prefetch_related(
        "request__quality", "collection__quality").order_by("order")
    return {
        **route_brief(r), "depot": facility(r.depot), "delivery": facility(r.delivery),
        "stops": [stop_data(s) for s in stops], "left_out": r.left_out, "geometry": r.geometry,
        "baseline": r.baseline, "published_at": r.published_at, "started_at": r.started_at,
        "completed_at": r.completed_at, "created_at": r.created_at,
    }
