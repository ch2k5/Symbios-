import uuid
from datetime import timedelta

from django.utils import timezone

from core.models import Notification, Request, Route, Stop, User

from .base import Base


class Shared(Base):
    """Four requests, further and further from the depot."""

    def setUp(self):
        super().setUp()
        self.sites = [self.site(100, lng=3.16 + n * 0.02) for n in range(4)]  # further and further from the depot
        self.asked = [self.ask(s, 100) for s in self.sites]

    def post(self, who, path, **body):
        return self.api(who).post(f"/api/collector/{path}", body, format="json")

    def seen(self, who):
        return {r["id"]: r for r in self.api(who).get("/api/collector/requests").data["requests"]}

    def plan(self, who, count=3):
        ids = [s["id"] for s in self.post(who, "plan", count=count).data["stops"]]
        r = self.post(who, "plan/accept", requests=ids)
        self.assertEqual(r.status_code, 200, r.data)
        return ids

    def waiting(self, who):
        return list(Stop.objects.filter(route__collector=who, status="pending").order_by("order").values_list("request_id", flat=True))


class Choice(Shared):
    """Collectors choose from one shared list."""

    def test_nearest_first_and_no_forecast(self):
        self.site(190)  # nearly full, but nobody asked
        data = self.api(self.driver).get("/api/collector/requests").data
        self.assertEqual([r["id"] for r in data["requests"]], [r.id for r in self.asked])
        self.assertFalse(any("forecast" in key for r in data["requests"] for key in r))

    def test_the_list_is_ranked_and_explained(self):
        Request.objects.filter(pk=self.asked[3].id).update(created_at=timezone.now() - timedelta(days=12))
        rows = self.api(self.driver).get("/api/collector/requests").data["requests"]
        self.assertEqual(rows[0]["id"], self.asked[3].id)  # the furthest, but it has waited 12 days
        self.assertEqual(rows[0]["reasons"][0], "waiting")

    def test_two_collectors_do_not_get_the_same_first_request(self):
        for who in (self.driver, self.driver2):
            User.objects.filter(pk=who.pk).update(last_login=timezone.now())
        first = [self.api(who).get("/api/collector/requests").data["requests"][0]["id"] for who in (self.driver, self.driver2)]
        self.assertNotEqual(*first)

    def test_a_plan_says_what_it_left_out(self):
        data = self.post(self.driver, "plan", count=2).data
        self.assertEqual({s["reason"] for s in data["skipped"]}, {"count"})

    def test_first_come_first_served(self):
        first = self.asked[0].id
        r = self.post(self.driver, f"requests/{first}/take")
        self.assertEqual((r.data["route"]["status"], len(r.data["route"]["stops"])), ("in_progress", 1))
        self.assertIsNone(r.data["route"]["stops"][0]["forecast_litres"])
        self.assertNotIn(first, self.seen(self.driver2))
        self.assertEqual(self.post(self.driver2, f"requests/{first}/take").data["code"], "already_taken")
        self.assertFalse(Route.objects.filter(collector=self.driver2).exists())
        self.assertEqual(Request.objects.get(pk=first).status, "planned")
        self.assertEqual(self.post(self.driver, f"requests/{first}/take").status_code, 200)  # twice is harmless
        self.assertEqual(Stop.objects.count(), 1)

    def test_the_next_request_of_a_plan_is_kept(self):
        plan = self.plan(self.driver)
        seen = self.seen(self.driver2)
        self.assertEqual({i: seen[i]["held"] for i in plan}, {plan[0]: True, plan[1]: False, plan[2]: False})
        self.assertEqual(self.post(self.driver2, f"requests/{plan[0]}/take").data["code"], "kept_for_plan")

    def test_another_collector_takes_from_a_plan_and_it_is_recalculated(self):
        plan = self.plan(self.driver)
        before = Route.objects.get(collector=self.driver)
        self.assertEqual(self.post(self.driver2, f"requests/{plan[2]}/take").status_code, 200)
        after = Route.objects.get(collector=self.driver)
        self.assertEqual(set(self.waiting(self.driver)), set(plan[:2]))
        self.assertLess(after.planned_litres, before.planned_litres)
        self.assertGreater(after.version, before.version)
        self.assertTrue(Notification.objects.filter(user=self.driver, type="plan_changed").exists())
        self.assertEqual(Notification.objects.filter(type="planned", user=Request.objects.get(pk=plan[2]).site.owner).count(), 1)

    def test_leaving_locks_the_request_and_frees_the_following_one(self):
        plan = self.plan(self.driver)
        stop = Stop.objects.get(request=plan[0])
        self.post(self.driver, f"stops/{stop.id}/heading")
        seen = self.seen(self.driver2)
        self.assertNotIn(plan[0], seen)
        self.assertFalse(seen[plan[1]]["held"])
        self.assertEqual(self.post(self.driver2, f"requests/{plan[0]}/take").data["code"], "already_taken")
        self.assertEqual(self.post(self.driver, f"stops/{stop.id}/release").data["code"], "already_leaving")

    def test_the_plan_starts_again_from_the_last_stop(self):
        plan = self.plan(self.driver, count=4)
        far = Stop.objects.get(request=self.asked[3].id)  # goes to the last one first
        self.post(self.driver, f"stops/{far.id}/heading")
        self.assertEqual(self.take(far, 100).status_code, 200)
        self.post(self.driver2, f"requests/{self.asked[1].id}/take")
        left = self.waiting(self.driver)
        self.assertEqual(left, [self.asked[2].id, self.asked[0].id])  # on the way back, nearest first
        self.assertEqual(len(plan), 4)

    def test_a_plan_is_cancelled_as_a_whole(self):
        plan = self.plan(self.driver)
        for stop in Stop.objects.all():
            self.assertEqual(self.post(self.driver, f"stops/{stop.id}/release").data["code"], "part_of_plan")
        self.assertIsNone(self.post(self.driver, "plan/cancel").data["route"])
        self.assertEqual(Request.objects.filter(status="submitted").count(), 4)
        self.assertFalse(any(self.seen(self.driver2)[i]["held"] or self.seen(self.driver2)[i]["in_plan"] for i in plan))

    def test_cancelling_one_request_puts_it_back(self):
        one, two = self.asked[0].id, self.asked[1].id
        self.post(self.driver, f"requests/{one}/take")
        self.post(self.driver, f"requests/{two}/take")
        r = self.post(self.driver, f"stops/{Stop.objects.get(request=one).id}/release")
        self.assertEqual(len(r.data["route"]["stops"]), 1)
        self.assertIn(one, self.seen(self.driver2))
        self.assertEqual(self.post(self.driver2, f"requests/{one}/take").status_code, 200)

    def test_never_more_litres_than_the_truck_holds(self):
        self.assertEqual(self.post(self.driver, "plan", count=50, litres=250).data["new"], 2)  # the collector's own limit
        self.assertEqual(self.post(self.driver, "plan", count=50, litres=900).data["code"], "too_high")
        for r in self.asked:
            self.post(self.driver, f"requests/{r.id}/take")
        extra = self.ask(self.site(150), 150)
        self.assertEqual(self.post(self.driver, f"requests/{extra.id}/take").data["code"], "no_room")  # 400 of 500 taken

    def test_a_request_that_grows_too_big_goes_back(self):
        for r in self.asked:
            self.post(self.driver, f"requests/{r.id}/take")
        r = self.asked[1]
        send = self.api(r.site.owner)
        self.assertEqual(send.patch(f"/api/owner/requests/{r.id}", {"litres": 600, "confirmed": True}, format="json").data["code"], "above_largest_truck")
        self.assertEqual(send.patch(f"/api/owner/requests/{r.id}", {"litres": 180}, format="json").data["status"], "planned")
        self.assertEqual(send.patch(f"/api/owner/requests/{r.id}", {"litres": 250, "confirmed": True}, format="json").data["status"], "submitted")
        self.assertNotIn(r.id, self.waiting(self.driver))
        self.assertIn(r.id, self.seen(self.driver2))

    def test_cancelling_a_plan_keeps_what_was_taken_alone(self):
        self.post(self.driver, f"requests/{self.asked[3].id}/take")
        self.plan(self.driver, count=2)
        self.post(self.driver, "plan/cancel")
        self.assertEqual(self.waiting(self.driver), [self.asked[3].id])

    def test_limits_of_a_plan(self):
        self.assertEqual(len(self.post(self.driver, "plan", count=2).data["stops"]), 2)
        everything = self.post(self.driver, "plan", count=50).data
        self.assertEqual(len(everything["stops"]), 4)
        self.truck.capacity = 250
        self.truck.save()
        self.assertEqual(len(self.post(self.driver, "plan", count=50).data["stops"]), 2)  # truck of 250 L
        little = self.post(self.driver, "plan", count=50, fuel=1.6).data
        self.assertLessEqual(little["fuel"], 1.6)
        self.assertLess(len(little["stops"]), 2)
        self.assertEqual(Stop.objects.count(), 0)  # a proposal keeps nothing

    def test_a_plan_fits_around_what_is_already_taken(self):
        self.post(self.driver, f"requests/{self.asked[3].id}/take")
        data = self.post(self.driver, "plan", count=2).data
        self.assertEqual((data["new"], [s["mine"] for s in data["stops"]].count(True), len(data["stops"])), (2, 1, 3))

    def test_a_plan_leaves_out_what_was_taken_meanwhile(self):
        ids = [s["id"] for s in self.post(self.driver, "plan", count=3).data["stops"]]
        self.post(self.driver2, f"requests/{ids[0]}/take")
        self.assertEqual(len(self.post(self.driver, "plan/accept", requests=ids).data["route"]["stops"]), 2)
        self.assertEqual(self.post(self.driver2, "plan/accept", requests=ids).data["code"], "plan_gone")

    def test_truck_limits(self):
        big = self.ask(self.site(900, 1000), 600)
        self.assertEqual(self.post(self.driver, f"requests/{big.id}/take").data["code"], "no_room")
        water = self.ask(self.site(100, waste="oily_water"), 100, waste="oily_water")
        self.post(self.driver, f"requests/{self.asked[0].id}/take")
        self.assertEqual(self.post(self.driver, f"requests/{water.id}/take").data["code"], "other_liquid")

    def test_workshop_cancels_a_request_in_a_plan(self):
        plan = self.plan(self.driver)
        r = Request.objects.get(pk=plan[1])
        self.assertEqual(self.api(r.site.owner).delete(f"/api/owner/requests/{r.id}").data["status"], "cancelled")
        self.assertEqual(self.waiting(self.driver), [plan[0], plan[2]])
        self.assertTrue(Notification.objects.filter(user=self.driver, type="request_withdrawn").exists())

    def test_full_day_ends_the_route(self):
        self.post(self.driver, f"requests/{self.asked[0].id}/take")
        stop = Stop.objects.get()
        self.post(self.driver, f"stops/{stop.id}/heading")
        self.take(stop, 100)
        r = self.post(self.driver, "drop-off", client_id=str(uuid.uuid4()), facility=self.plant.id, litres=100)
        self.assertEqual(r.data["route"]["status"], "completed")
        self.assertEqual(self.post(self.driver, f"requests/{self.asked[1].id}/take").data["route"]["status"], "in_progress")

    def test_only_collectors(self):
        self.assertEqual(self.api(self.supervisor).get("/api/collector/requests").status_code, 403)
        self.assertEqual(self.api(self.sites[0].owner).get("/api/collector/requests").status_code, 403)


class ControlRoom(Shared):
    def test_shows_trucks_savings_and_free_requests(self):
        plan = self.plan(self.driver)
        data = self.api(self.reader).get("/api/gov/live").data
        self.assertEqual((len(data["trucks"]), data["trucks"][0]["state"], len(data["free"])), (1, "ready", 1))
        self.post(self.driver, f"stops/{Stop.objects.get(request=plan[0]).id}/heading")
        data = self.api(self.reader).get("/api/gov/live").data
        self.assertEqual((data["trucks"][0]["state"], data["stops"]), ("on_the_way", {"done": 0, "on_the_way": 1, "pending": 2}))
        self.assertEqual(self.api(self.driver).get("/api/gov/live").status_code, 403)

    def test_next_action_can_be_applied(self):
        action = self.api(self.supervisor).get("/api/gov/live").data["action"]
        body = {"request": action["request"], "collector": action["collector"]["id"]}
        self.assertEqual(self.api(self.reader).post("/api/gov/assign", body, format="json").status_code, 403)
        self.assertEqual(self.api(self.supervisor).post("/api/gov/assign", body, format="json").status_code, 200)
        self.assertTrue(Stop.objects.filter(request=action["request"], route__collector=action["collector"]["id"], locked=True).exists())
        self.assertTrue(Notification.objects.filter(user=action["collector"]["id"], type="assigned").exists())
        other = self.driver2.id if action["collector"]["id"] == self.driver.id else self.driver.id
        again = self.api(self.supervisor).post("/api/gov/assign", {**body, "collector": other}, format="json")
        self.assertEqual(again.data["code"], "already_taken")

