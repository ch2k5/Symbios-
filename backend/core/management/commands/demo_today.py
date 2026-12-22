"""Puts demo collectors 2 and 3 to work today, so the first one meets colleagues and the dashboard is alive."""

import uuid

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from rest_framework.test import APIRequestFactory, force_authenticate

from core.api import collector, pickup
from core.models import Request, Stop, User


class Command(BaseCommand):
    help = "Demo only: collectors 2 and 3 accept plans and start them. Keeps all existing data."

    def handle(self, *args, **options):
        if not settings.DEMO_MODE:
            raise CommandError("DEMO_MODE is off. Simulated plans are not created.")
        two, three = (User.objects.filter(phone=p).first() for p in ("0660000002", "0660000003"))
        if two is None or three is None:
            raise CommandError("No demo collectors. Run seed_demo first.")
        if pickup.running(two):
            raise CommandError(f"{two.name} already has work today.")
        first = self.plan(two, 5, "oil")
        if first:  # one stop done, four to go
            self.call(two, collector.heading, {}, first)
            stop = Stop.objects.get(pk=first)
            self.call(two, collector.collect, {"client_id": str(uuid.uuid4()), "waste_type": "oil", "litres": stop.planned_litres,
                                               "emptied": True, "checks": {"water_layer": "no", "milky": "no", "sediment": "no"}}, first)
        if not pickup.running(three):
            water = self.plan(three, 2, "oily_water")
            if water:
                self.call(three, collector.heading, {}, water)
        free = Request.objects.filter(status="submitted").count()
        self.stdout.write(f"{two.name} and {three.name} are at work. {free} requests are still free.")

    def call(self, person, view, body, *args):
        request = APIRequestFactory().post("/", body, format="json")
        force_authenticate(request, person)
        response = view(request, *args)
        if response.status_code != 200:
            raise CommandError(str(response.data))
        return response.data

    def plan(self, person, count, waste):
        """Accepts a plan and returns its first stop."""
        found = self.call(person, pickup.preview, {"count": count, "waste_type": waste})
        if not found["stops"]:
            return None
        self.call(person, pickup.accept, {"requests": [s["id"] for s in found["stops"]]})
        return Stop.objects.filter(route__collector=person, status="pending").order_by("order").first().id
