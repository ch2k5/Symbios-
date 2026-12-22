"""Rule-based quality estimate (BR-20, 09 section 6). Not AI, and not a laboratory result."""

from django.utils import timezone

from core.models import Collection, QualityEstimate, Request, Site

ORDER = ["likely_mixed", "to_check", "not_enough", "likely_good"]  # lowest first
CHECKS = ("water_layer", "milky", "sediment")
NOT_A_DECLARATION = {"not_mixed", "unknown"}


def estimate(mixing: list, checks: dict, observation: bool, earlier_mixed: bool) -> tuple[str, list]:
    found = [c for c in CHECKS if checks.get(c) == "yes"]
    declared = [m for m in mixing if m not in NOT_A_DECLARATION]
    reasons = [c for c in found if c != "sediment"] + [f"declared_{m}" for m in declared]
    if reasons:
        return "likely_mixed", reasons
    if "sediment" in found:
        reasons.append("sediment")
    if observation:
        reasons.append("observation")
    if earlier_mixed:
        reasons.append("earlier_mixed")
    if reasons:
        return "to_check", reasons
    if all(checks.get(c) == "no" for c in CHECKS):
        return "likely_good", ["checks_clear"]
    return "not_enough", ["no_checks"]


def _earlier_mixed(site_id: int, before) -> bool:
    last = (
        QualityEstimate.objects.filter(
            collection__site=site_id, collection__waste_type="oil", collection__event_at__lt=before
        )
        .order_by("-collection__event_at", "-at", "-id")
        .first()
    )
    return bool(last) and last.level == "likely_mixed"


def for_request(request: Request) -> QualityEstimate | None:
    if request.waste_type != "oil":
        return None
    level, reasons = estimate(request.mixing, {}, False, _earlier_mixed(request.site_id, request.created_at))
    if level == "not_enough" and "not_mixed" in request.mixing:
        level, reasons = "likely_good", ["declared_not_mixed"]  # the workshop's word, until the collector checks
    elif level == "not_enough" and "unknown" in request.mixing:
        reasons = ["declared_unknown"]
    return QualityEstimate.objects.create(request=request, level=level, reasons=reasons)


def for_collection(c: Collection) -> QualityEstimate | None:
    if c.waste_type != "oil":
        return None
    mixing = c.stop.request.mixing if c.stop.request else []
    level, reasons = estimate(mixing, c.checks, bool(c.observation), _earlier_mixed(c.site_id, c.event_at))
    return QualityEstimate.objects.create(collection=c, level=level, reasons=reasons, at=c.event_at)


def latest(item) -> dict | None:
    rows = sorted(item.quality.all(), key=lambda q: (q.at, q.id))
    return {"level": rows[-1].level, "reasons": rows[-1].reasons} if rows else None
