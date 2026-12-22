from datetime import timedelta

from core.models import Route
from core.services import quality, routing
from core.services.stock import outlook

from .base import ALL_WEEK, Base


class StockRules(Base):
    def test_expected_production_is_added(self):
        s = self.site(100, rate=10, days_ago=3)
        o = outlook(s, "oil")
        self.assertEqual(o.stock, 120)  # two full days since the level
        self.assertEqual(o.available(self.today + timedelta(days=2)), 140)

    def test_declared_day_replaces_expected(self):
        s = self.site(100, rate=10, days_ago=3)
        self.level(s, 4, days_ago=2, kind="activity")
        self.assertEqual(outlook(s, "oil").stock, 114)  # 100 + 4 declared + 10 expected

    def test_collection_resets_level(self):
        s = self.site(150, days_ago=5)
        self.level(s, 0, days_ago=2, kind="collection")
        self.assertEqual(outlook(s, "oil").stock, 0)

    def test_readiness_boundaries(self):
        for litres, capacity, expected in [
            (180, 200, "urgent"), (120, 200, "ready"), (100, 1000, "ready"), (99, 1000, "not_ready"), (119, 200, "ready"),
            (59, 100, "not_ready"),
        ]:
            with self.subTest(litres=litres, capacity=capacity):
                self.assertEqual(outlook(self.site(litres, capacity), "oil").readiness(self.today), expected)

    def test_soon_and_request(self):
        s = self.site(50, 100, rate=5)
        self.assertEqual(outlook(s, "oil").readiness(self.today), "soon")
        self.ask(s, 50)
        self.assertEqual(outlook(s, "oil").readiness(self.today), "ready")

    def test_overdue_after_seven_days(self):
        s = self.site(10)
        self.ask(s, 10, days_ago=7)
        self.assertEqual(outlook(s, "oil").readiness(self.today), "ready")
        self.assertEqual(outlook(s, "oil").readiness(self.today + timedelta(days=1)), "urgent")


class QualityRules(Base):
    clear = {"water_layer": "no", "milky": "no", "sediment": "no"}

    def test_levels(self):
        e = quality.estimate
        self.assertEqual(e([], {**self.clear, "water_layer": "yes"}, False, False)[0], "likely_mixed")
        self.assertEqual(e(["coolant"], self.clear, False, False)[0], "likely_mixed")
        self.assertEqual(e([], {**self.clear, "sediment": "yes"}, False, False)[0], "to_check")
        self.assertEqual(e([], self.clear, False, True), ("to_check", ["earlier_mixed"]))
        self.assertEqual(e(["not_mixed"], self.clear, False, False)[0], "likely_good")
        self.assertEqual(e(["unknown"], {}, False, False)[0], "not_enough")
        self.assertEqual(e(["not_mixed"], {}, False, False)[0], "not_enough")  # good needs checks


class RoutingRules(Base):
    def test_capacity_is_respected_and_left_out_is_explained(self):
        for _ in range(4):
            self.site(190)
        route = self.generate()[0]
        self.assertLessEqual(route.planned_litres, self.truck.capacity)
        self.assertEqual(route.stops.count(), 2)
        self.assertEqual({x["reason"] for x in route.left_out}, {"capacity"})
        self.assertEqual(len(route.left_out), 2)

    def test_waste_types_never_share_a_route(self):
        self.site(150)
        water = self.site(150, waste="oily_water")
        oil = self.generate()[0]
        self.assertNotIn(water.id, oil.stops.values_list("site_id", flat=True))
        wet = self.generate([(self.driver2, self.truck2)], waste="oily_water")[0]
        self.assertEqual(list(wet.stops.values_list("site_id", flat=True)), [water.id])

    def test_closed_and_rejected_sites(self):
        other_days = {k: v for k, v in ALL_WEEK.items() if k != str(self.today.weekday())}
        closed = self.site(190, hours=other_days)
        self.site(190, status="rejected")
        self.site(190)
        route = self.generate()[0]
        self.assertEqual(route.stops.count(), 1)
        self.assertEqual([(x["site"], x["reason"]) for x in route.left_out], [(closed.id, "closed_day")])

    def test_request_volume_wins_over_forecast(self):
        s = self.site(120)
        self.ask(s, 60)
        stop = self.generate()[0].stops.get()
        self.assertEqual((stop.planned_litres, stop.forecast_litres), (60, 120))
        self.assertEqual(stop.reasons[0]["code"], "requested")

    def test_baseline_uses_same_sites_and_is_not_shorter(self):
        for lng in (3.20, 3.11, 3.19, 3.12):  # registration order zigzags
            self.site(110, lng=lng)
        route = self.generate()[0]
        self.assertEqual(set(route.baseline["order"]), set(route.stops.values_list("site_id", flat=True)))
        self.assertEqual(route.baseline["litres"], route.planned_litres)
        self.assertLess(route.distance_m, route.baseline["distance_m"])
        self.assertEqual(route.distance_source, "estimate")

    def test_two_trucks_share_the_work(self):
        for _ in range(4):
            self.site(190)
        routes = self.generate([(self.driver, self.truck), (self.driver2, self.truck2)])
        self.assertEqual(sum(r.stops.count() for r in routes), 4)

    def test_oil_is_not_planned_twice(self):
        self.site(190)
        self.running_route()
        chosen, left = routing.select(self.today + timedelta(days=1), "oil")
        self.assertEqual(chosen, [])
        self.assertEqual(left[0]["reason"], "already_planned")

    def test_nothing_is_planned_from_a_forecast_alone(self):
        self.site(190)
        self.assertEqual(routing.select(self.today, "oil"), ([], []))

    def test_nothing_ready(self):
        self.site(5)
        self.assertEqual(self.generate(), [])
        self.assertFalse(Route.objects.exists())
