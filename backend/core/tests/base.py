import uuid
from datetime import time, timedelta

from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core.models import Facility, Request, Role, Site, SiteWaste, StockEntry, User, Vehicle
from core.services import routing
from core.services.stock import at_time, outlooks

ALL_WEEK = {str(d): ["08:00", "17:00"] for d in range(7)}


@override_settings(OSRM_URL="", DEMO_MODE=True)
class Base(TestCase):
    """A small world with straight-line distances. No network."""

    def setUp(self):
        cache.clear()
        self.today = timezone.localdate()
        self.supervisor = self.user("s@x.example", Role.SUPERVISOR)
        self.reader = self.user("d@x.example", Role.DECISION)
        self.driver = self.user("0660000001", Role.COLLECTOR)
        self.driver2 = self.user("0660000002", Role.COLLECTOR)
        self.truck = Vehicle.objects.create(registration="T-1", capacity=500)
        self.truck2 = Vehicle.objects.create(registration="T-2", capacity=500)
        self.depot = Facility.objects.create(name="Depot", is_depot=True, waste_types=["oil"], lat=36.70, lng=3.15)
        self.plant = Facility.objects.create(
            name="Plant", is_delivery=True, waste_types=["oil", "oily_water"], lat=36.70, lng=3.10)
        self.count = 0

    def user(self, name, role):
        return User.objects.create(username=name, phone=name if name[0] == "0" else None, name=name, role=role)

    def api(self, user) -> APIClient:
        client = APIClient()
        client.force_authenticate(User.objects.get(pk=user.pk))
        return client

    def site(self, litres, capacity=200, waste="oil", rate=0.0, hours=None, lng=None, status="verified", days_ago=1):
        self.count += 1
        n = self.count
        s = Site.objects.create(
            owner=self.user(f"05500000{n:02d}", Role.OWNER), name=f"Site {n}", type="mechanic", lat=36.70,
            lng=lng if lng is not None else 3.10 + n * 0.01, commune="Kouba", contact_phone=f"05500000{n:02d}",
            hours=ALL_WEEK if hours is None else hours, status=status,
            created_at=timezone.now() - timedelta(days=200 - n))
        SiteWaste.objects.create(site=s, waste_type=waste, capacity=capacity, rates=[rate] * 7)
        self.level(s, litres, days_ago, waste)
        return s

    def level(self, site, litres, days_ago=1, waste="oil", kind="level"):
        return StockEntry.objects.create(site=site, waste_type=waste, kind=kind, litres=litres,
                                         at=at_time(self.today - timedelta(days=days_ago), time(12)))

    def ask(self, site, litres=100, days_ago=0, waste="oil", mixing=()):
        at = timezone.now() - timedelta(days=days_ago)
        return Request.objects.create(site=site, waste_type=waste, litres=litres, mixing=list(mixing),
                                      created_at=at, changed_at=at)

    def ask_all(self, waste="oil"):
        """Only requested sites are planned, so every site with some liquid asks for a visit."""
        for o in outlooks(waste_type=waste):
            if o.request is None and o.site.status == "verified" and o.stock >= 50:
                self.ask(o.site, o.stock, waste=waste)

    def generate(self, crews=None, day=None, waste="oil"):
        self.ask_all(waste)
        return routing.generate(day or self.today, waste, self.depot, self.plant,
                                crews or [(self.driver, self.truck)], limit_s=0.2)

    def running_route(self):
        """Publishes and starts today's route through the API."""
        route = self.generate()[0]
        r = self.api(self.supervisor).post(f"/api/gov/routes/{route.id}/publish", {"version": route.version}, format="json")
        assert r.status_code == 200, r.data
        r = self.api(self.driver).post(f"/api/collector/routes/{route.id}/start", {}, format="json")
        assert r.status_code == 200, r.data
        return route

    def take(self, stop, litres, **extra):
        body = {"client_id": str(uuid.uuid4()), "waste_type": stop.route.waste_type, "litres": litres, "emptied": True, **extra}
        return self.api(self.driver).post(f"/api/collector/stops/{stop.id}/collect", body, format="json")
