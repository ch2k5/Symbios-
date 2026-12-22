"""Gives the demo collector a published route for today. Keeps all existing data."""

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from core.api.government import busy, publish_route
from core.models import Facility, Role, User, Vehicle
from core.services import routing


class Command(BaseCommand):
    help = "Demo only: plans and publishes today's oil route for the first collector."

    def handle(self, *args, **options):
        if not settings.DEMO_MODE:
            raise CommandError("DEMO_MODE is off. Simulated routes are not created.")
        today = timezone.localdate()
        people, trucks = busy(today)
        # The one-tap "Collecteur" button signs in as this person.
        person = User.objects.filter(role=Role.COLLECTOR, phone="0660000001").first()
        vehicle = Vehicle.objects.filter(active=True).exclude(pk__in=trucks).order_by("-capacity").first()
        if person is None or vehicle is None:
            raise CommandError("No demo collector or no free vehicle. Run seed_demo first.")
        if person.id in people:
            raise CommandError(f"{person.name} already has a route today. To start again: seed_demo --yes")
        depot = Facility.objects.filter(active=True, is_depot=True).first()
        delivery = Facility.objects.filter(active=True, is_delivery=True).first()
        with transaction.atomic():
            built = routing.generate(today, "oil", depot, delivery, [(person, vehicle)])
            if not built:
                raise CommandError("No workshop can be visited today.")
            route = built[0]
            publish_route(User.objects.filter(role=Role.SUPERVISOR).first(), route)
        self.stdout.write(f"Route {route.id} for {person.name}, {vehicle.registration}:")
        for s in route.stops.select_related("site", "request").order_by("order"):
            self.stdout.write(f"  {s.order}. {s.site.name}, {s.planned_litres:.0f} L{' (requested)' if s.request else ''}")
