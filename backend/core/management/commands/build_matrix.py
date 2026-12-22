import json

from django.core.management.base import BaseCommand, CommandError

from core import demo
from core.services.distance import MATRIX_FILE, fetch, key


class Command(BaseCommand):
    help = "Calculates road distances between the demo places once and stores them."

    def handle(self, *args, **options):
        points = demo.points()
        path = ";".join(f"{lng:.5f},{lat:.5f}" for lat, lng in points)
        data = fetch(f"/table/v1/driving/{path}?annotations=distance,duration", timeout=40)
        if not data:
            raise CommandError("The routing service did not answer. Straight-line estimates stay in use.")
        MATRIX_FILE.write_text(json.dumps({
            "source": "OSRM, OpenStreetMap data",
            "points": [key(p) for p in points],
            "metres": [[None if v is None else round(v) for v in row] for row in data["distances"]],
            "seconds": [[None if v is None else round(v) for v in row] for row in data["durations"]],
        }))
        self.stdout.write(f"Stored {len(points)} x {len(points)} road distances.")
