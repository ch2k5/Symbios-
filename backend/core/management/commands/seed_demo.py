"""Creates simulated data relative to today. Refuses to run outside demo mode."""

import random
import uuid
from datetime import datetime, time, timedelta

from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from core import demo
from core.models import (
    Alert, Collection, DropOff, DropOffLine, Facility, Notification, QualityEstimate, Request, Role,
    Route, Site, SiteWaste, StockEntry, Stop, User, Vehicle,
)
from core.services import forecast, quality, routing, rules
from core.services.stock import at_time

# Local demo accounts only. Never used when DEMO_MODE is off.
DEMO_PASSWORD = "demo-oilflow-2026"
GOVERNMENT = [
    ("superviseur@demo.example", "Samia (démo)", Role.SUPERVISOR),
    ("direction@demo.example", "Karim (démo)", Role.DECISION),
    ("admin@demo.example", "Lina (démo)", Role.ADMIN),
]
COLLECTORS = [("0660000001", "Collecteur 1 (démo)"), ("0660000002", "Collecteur 2 (démo)"), ("0660000003", "Collecteur 3 (démo)")]
VEHICLES = [("DEMO-001-16", 1200, 18), ("DEMO-002-16", 1000, 16), ("DEMO-003-16", 800, 15)]
WEEKDAY = [1.0, 0.9, 0.9, 1.0, 0.6, 1.3, 1.25]  # Monday first; busy Saturday and Sunday
HISTORY_DAYS = 70


class Command(BaseCommand):
    help = "Deletes all data and creates the simulated demo."

    def add_arguments(self, parser):
        parser.add_argument("--yes", action="store_true", help="Confirm deletion of existing data")

    def handle(self, *args, **options):
        if not settings.DEMO_MODE:
            raise CommandError("DEMO_MODE is off. Simulated data is not created.")
        if User.objects.exists() and not options["yes"]:
            raise CommandError("The database already has data. Add --yes to delete and recreate it.")
        with transaction.atomic():
            self.clear()
            self.rnd = random.Random(11)
            self.people()
            self.sites()
            self.history()
            self.situation()
        run = forecast.recalculate()
        self.stdout.write(
            f"{Site.objects.count()} sites, {Collection.objects.count()} collections. "
            f"Error per site and day on {run.days_tested} held-out simulated days: "
            f"average {run.error_average:.2f} L, regression {run.error_regression or 0:.2f} L -> {run.chosen}"
        )
        try:
            call_command("demo_today", stdout=self.stdout)  # so the collector has work at once
        except CommandError as error:  # the rest of the demo is still usable
            self.stdout.write(str(error))

    def clear(self):
        for model in (Alert, Notification, DropOffLine, DropOff, QualityEstimate, Collection, Stop, Route,
                      Request, StockEntry, SiteWaste, Site, Facility, Vehicle):
            model.objects.all().delete()
        from core.models import AuditEntry, ForecastRun, LoginCode

        for model in (AuditEntry, ForecastRun, LoginCode, User):
            model.objects.all().delete()

    def people(self):
        password = make_password(DEMO_PASSWORD)
        for email, name, role in GOVERNMENT:
            User.objects.create(username=email, email=email, name=name, role=role, password=password)
        self.collectors = [
            User.objects.create(username=p, phone=p, name=n, role=Role.COLLECTOR, password=make_password(None))
            for p, n in COLLECTORS
        ]
        self.vehicles = [
            Vehicle.objects.create(registration=r, capacity=c, fuel_per_100km=f) for r, c, f in VEHICLES
        ]
        both = ["oil", "oily_water"]
        self.depot = Facility.objects.create(
            name=demo.DEPOT[0], is_depot=True, waste_types=both, lat=demo.DEPOT[1], lng=demo.DEPOT[2])
        self.delivery = Facility.objects.create(
            name=demo.DELIVERY[0], is_delivery=True, waste_types=both, lat=demo.DELIVERY[1], lng=demo.DELIVERY[2])

    def sites(self):
        self.today = timezone.localdate()
        start = self.today - timedelta(days=HISTORY_DAYS)
        self.rows = []
        nobody = make_password(None)
        for i, row in enumerate(demo.sites()):
            phone = f"0550{i:06d}"
            owner = User.objects.create(
                username=phone, phone=phone, name=f"Responsable {i + 1} (démo)", password=nobody)
            days = [5, 6, 0, 1, 2, 3] if i % 4 else [6, 0, 1, 2, 3]  # Friday closed; some also Saturday
            if i == 0:
                days = list(range(7))  # the demo workshop can be visited any day
            hours = {str(d): ["08:00", "17:00" if i % 3 else "16:00"] for d in days}
            site = Site.objects.create(
                owner=owner, name=row["name"], type=row["type"], lat=row["lat"], lng=row["lng"],
                commune=row["commune"], contact_phone=phone, hours=hours, status="verified",
                created_at=at_time(start - timedelta(days=60 - i), time(10)),
            )
            waste = SiteWaste.objects.create(site=site, waste_type=row["waste"], capacity=row["capacity"])
            self.rows.append({**row, "site": site, "waste_row": waste, "level": row["capacity"] * self.rnd.uniform(0.1, 0.6)})

    def history(self):
        entries, self.n = [], 0
        first = self.today - timedelta(days=HISTORY_DAYS)
        for r in self.rows:
            entries.append(StockEntry(site=r["site"], waste_type=r["waste"], kind="level",
                                      litres=round(r["level"]), at=at_time(first, time(7))))
        for offset in range(HISTORY_DAYS):
            day = first + timedelta(days=offset)
            # Oil present in the morning can be collected; the day's production comes after.
            for waste in ("oil", "oily_water"):
                due = [
                    r for r in self.rows
                    if r["waste"] == waste and str(day.weekday()) in r["site"].hours
                    and r["level"] >= r["capacity"] * r.setdefault("limit", self.rnd.uniform(0.55, 0.85))
                ]
                # Recent days are quieter so that oil is waiting when the demo starts.
                if offset > HISTORY_DAYS - 6:
                    due = [r for r in due if self.rnd.random() < 0.35]
                crews = list(zip(self.collectors, self.vehicles))
                crews = crews[:2] if waste == "oil" else crews[2:]
                for k, (person, vehicle) in enumerate(crews):
                    self.past_route(day, waste, due[k::len(crews)], person, vehicle, entries)
            for r in self.rows:
                if str(day.weekday()) not in r["site"].hours:
                    continue
                mean = r["daily"] * WEEKDAY[day.weekday()]
                if r["waste"] == "oil":
                    services = max(0, round(self.rnd.gauss(mean / 4, 0.25 * mean / 4 + 0.4)))
                    litres = services * 4.0
                else:
                    services, litres = None, round(max(0, self.rnd.gauss(mean, mean * 0.25)))
                r["level"] = min(r["capacity"], r["level"] + litres)
                if litres and self.rnd.random() < 0.6:  # owners do not record every day
                    entries.append(StockEntry(site=r["site"], waste_type=r["waste"], kind="activity",
                                              litres=litres, services=services, at=at_time(day, time(18))))
        StockEntry.objects.bulk_create(entries)

    def past_route(self, day, waste, due, person, vehicle, entries):
        stops, load = [], 0
        due = sorted(due, key=lambda r: (r["site"].lng, r["site"].lat))
        for r in due[:9]:
            if load + r["level"] > vehicle.capacity:
                continue
            load += r["level"]
            stops.append((r, Stop(site=r["site"], order=0, planned_litres=round(r["level"] * self.rnd.uniform(0.88, 1.1)),
                                  reasons=[{"code": "level", "percent": round(100 * r["level"] / r["capacity"])}],
                                  status="collected")))
        if not stops:
            return
        route = Route(day=day, waste_type=waste, collector=person, vehicle=vehicle, depot=self.depot,
                      delivery=self.delivery, status="completed")
        routing.measure(route, [s for _, s in stops])
        routing.set_baseline(route, [s for _, s in stops])
        route.created_at = route.published_at = at_time(day - timedelta(days=1), time(15))
        route.started_at = at_time(day, time(8))
        route.save()
        taken = []
        for r, stop in stops:
            when = at_time(day, time(0)) + timedelta(seconds=stop.eta_s)
            stop.route, stop.done_at = route, when
            stop.forecast_litres = stop.planned_litres
            stop.save()
            taken.append(self.past_collection(r, stop, route, when, entries))
        total = sum(c.litres for c in taken)
        self.n += 1
        lost = 0.09 if self.n == 25 else self.rnd.uniform(0, 0.012)
        delivered = round(total * (1 - lost))
        end = taken[-1].event_at + timedelta(minutes=40)
        drop = DropOff.objects.create(route=route, facility=self.delivery, litres=delivered, at=end)
        DropOffLine.objects.bulk_create([
            DropOffLine(drop_off=drop, collection=c, load=c.litres, litres=round(delivered * c.litres / total, 1))
            for c in taken
        ])
        if total - delivered > rules.tolerance(total):
            Alert.objects.create(type="difference", route=route, at=end,
                                 params={"collected": round(total), "delivered": delivered})
        route.completed_at = end
        route.save(update_fields=["completed_at"])

    def past_collection(self, r, stop, route, when, entries):
        litres, x = float(round(r["level"])), self.rnd.random()
        r["level"] = 0.0
        r["limit"] = self.rnd.uniform(0.55, 0.85)
        checks = dict.fromkeys(quality.CHECKS, "no")
        if x < 0.07 or (r["type"] == "scrapyard" and x < 0.5):
            checks["water_layer"] = "yes"
        elif x < 0.14:
            checks["sediment"] = "yes"
        elif x < 0.35:
            checks = {}
        c = Collection.objects.create(
            client_id=uuid.UUID(int=self.rnd.getrandbits(128), version=4), reference=f"COL-{stop.id:06d}", stop=stop,
            site=r["site"], collector=route.collector, vehicle=route.vehicle, waste_type=r["waste"], litres=litres,
            checks=checks if r["waste"] == "oil" else {}, event_at=when, received_at=when, lat=r["lat"], lng=r["lng"],
            answer="confirmed" if self.rnd.random() < 0.5 else "awaiting", answer_from=when,
        )
        quality.for_collection(c)
        entries.append(StockEntry(site=r["site"], waste_type=r["waste"], kind="collection", litres=0, at=when))
        return c

    def situation(self):
        """Special cases listed in 09, section 12."""
        now = timezone.now()

        def level(i, share, hours=20):
            r = self.rows[i]
            StockEntry.objects.create(site=r["site"], waste_type=r["waste"], kind="level",
                                      litres=round(r["capacity"] * share), at=now - timedelta(hours=hours))

        def ask(i, litres, days, mixing=()):
            at = now - timedelta(days=days)
            r = self.rows[i]
            q = Request.objects.create(
                site=r["site"], waste_type=r["waste"], litres=litres, mixing=list(mixing), created_at=at,
                changed_at=at, history=[{"status": "submitted", "at": at.isoformat(), "reason": ""}])
            quality.for_request(q)

        level(0, 0.86)  # demo workshop: nearly full, no request yet
        ask(3, 25, 2, ["unknown"])  # small request
        ask(5, 90, 9)  # overdue
        ask(12, 110, 3, ["water", "coolant"])
        ask(16, 150, 1, ["not_mixed"])
        ask(39, 380, 2)  # oily water
        fresh = User.objects.create(username="0559000001", phone="0559000001", name="Nouveau responsable (démo)",
                                    password=make_password(None))
        site = Site.objects.create(
            owner=fresh, name="Vidange Nouvelle Étoile", type="oil_change", lat=demo.NEW_SITE[1],
            lng=demo.NEW_SITE[2], commune=demo.NEW_SITE[0], contact_phone="0559000001", hours=self.rows[1]["site"].hours, services_per_day=5)
        SiteWaste.objects.create(site=site, waste_type="oil", capacity=200)
        StockEntry.objects.create(site=site, waste_type="oil", kind="level", litres=130, at=now - timedelta(days=1))
        quiet = User.objects.create(username="0559000002", phone="0559000002", name="Responsable inactif (démo)",
                                    password=make_password(None))
        old = self.rows[10]["site"]
        idle = Site.objects.create(
            owner=quiet, name="Mécanique du Phare", type="mechanic", lat=demo.IDLE_SITE[1],
            lng=demo.IDLE_SITE[2], commune=demo.IDLE_SITE[0],
            contact_phone="0559000002", hours=old.hours, status="verified", services_per_day=0.1,
            created_at=now - timedelta(days=100))
        SiteWaste.objects.create(site=idle, waste_type="oil", capacity=200)
        StockEntry.objects.create(site=idle, waste_type="oil", kind="level", litres=5, at=now - timedelta(days=95))
