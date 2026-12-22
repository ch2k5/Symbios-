import uuid
from datetime import timedelta

from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from core.models import Alert, Collection, DropOffLine, Notification, Request, Role, Route, Site, User
from core.services import routing
from core.services.stock import outlook

from .base import ALL_WEEK, Base


class SignIn(Base):
    def test_new_owner_registers_and_requests(self):
        c = APIClient()
        r = c.post("/api/auth/code", {"phone": "+213 555 12 34 56"}, format="json")
        self.assertEqual(r.data["phone"], "0555123456")
        wrong = "000000" if r.data["demo_code"] != "000000" else "111111"
        self.assertEqual(c.post("/api/auth/verify", {"phone": "0555123456", "code": wrong}, format="json").data["code"], "code_wrong")
        sent = {"phone": "0555123456", "code": r.data["demo_code"]}
        self.assertEqual(c.post("/api/auth/verify", sent, format="json").data["code"], "no_account")
        self.assertFalse(User.objects.filter(phone="0555123456").exists())  # nothing is created by mistake
        ok = c.post("/api/auth/verify", {**sent, "create": True}, format="json")
        self.assertIsNone(ok.data["user"]["site_id"])
        c.credentials(HTTP_AUTHORIZATION=f"Token {ok.data['token']}")
        self.assertEqual(c.get("/api/owner/home").data["code"], "no_site")
        body = {"name": "ورشة", "type": "mechanic", "lat": 36.72, "lng": 3.08, "commune": "Kouba", "hours": ALL_WEEK,
                "wastes": [{"waste_type": "oil", "level": 90}]}
        self.assertEqual(c.post("/api/owner/site", {**body, "lat": 10}, format="json").data["code"], "outside_area")
        self.assertEqual(c.post("/api/owner/site", body, format="json").data["status"], "awaiting")
        self.assertEqual(c.post("/api/owner/requests", {"waste_type": "oil", "litres": 90}, format="json").status_code, 201)

    def test_attempts_are_limited(self):
        c = APIClient()
        code = c.post("/api/auth/code", {"phone": "0555123456"}, format="json").data["demo_code"]
        wrong = "000000" if code != "000000" else "111111"
        for _ in range(5):
            c.post("/api/auth/verify", {"phone": "0555123456", "code": wrong}, format="json")
        r = c.post("/api/auth/verify", {"phone": "0555123456", "code": code}, format="json")
        self.assertEqual(r.data["code"], "too_many_attempts")

    @override_settings(DEMO_MODE=False)
    def test_outside_demo_no_code_is_leaked_and_no_shortcut(self):
        c = APIClient()
        r = c.post("/api/auth/code", {"phone": "0555123456"}, format="json")
        self.assertEqual((r.status_code, r.data["code"]), (503, "sms_unavailable"))
        self.assertNotIn("demo_code", r.data)
        self.assertEqual(c.post("/api/auth/demo", {"role": "administrator"}, format="json").status_code, 404)
        self.assertEqual(c.post("/api/auth/demo-reset").status_code, 404)
        self.assertTrue(type(self.supervisor).objects.filter(pk=self.supervisor.pk).exists())

    @override_settings(DEMO_MODE=True)
    def test_demo_reset_gives_a_fresh_shared_list(self):
        old = self.supervisor.pk
        self.assertEqual(APIClient().post("/api/auth/demo-reset").status_code, 204)
        self.assertFalse(type(self.supervisor).objects.filter(pk=old).exists())
        token = APIClient().post("/api/auth/demo", {"role": "collector"}, format="json").data["token"]
        c = APIClient()
        c.credentials(HTTP_AUTHORIZATION=f"Token {token}")
        route = c.get("/api/collector/today").data["route"]
        self.assertIsNone(route)
        rows = c.get("/api/collector/requests").data["requests"]
        self.assertEqual(sum(r["held"] for r in rows), 1)  # the other collector's next stop
        self.assertGreater(sum(not r["in_plan"] for r in rows), 5)

    def test_suspended_user_is_refused(self):
        self.supervisor.set_password("a-long-test-pass")
        self.supervisor.is_active = False
        self.supervisor.save()
        r = APIClient().post("/api/auth/sign-in", {"email": "s@x.example", "password": "a-long-test-pass"}, format="json")
        self.assertEqual(r.data["code"], "suspended")


class Permissions(Base):
    def test_roles_are_enforced_by_the_server(self):
        s = self.site(190)
        route = self.generate()[0]
        gov = ["overview", "map", "forecast", "requests", "collections", "collections.csv", "sites", f"sites/{s.id}",
               "planning", f"routes/{route.id}"]
        for path in gov:
            for user in (s.owner, self.driver):
                self.assertEqual(self.api(user).get(f"/api/gov/{path}").status_code, 403, path)
            self.assertEqual(self.api(self.reader).get(f"/api/gov/{path}").status_code, 200, path)
            self.assertEqual(APIClient().get(f"/api/gov/{path}").status_code, 401, path)
        reader = self.api(self.reader)
        self.assertEqual(reader.post(f"/api/gov/routes/{route.id}/publish", {"version": 1}, format="json").status_code, 403)
        self.assertEqual(reader.patch(f"/api/gov/routes/{route.id}", {"version": 1}, format="json").status_code, 403)
        self.assertEqual(reader.patch(f"/api/gov/sites/{s.id}", {"status": "verified"}, format="json").status_code, 403)

    def test_owner_and_collector_see_only_their_own(self):
        a, b = self.site(150), self.site(150)
        r = self.ask(a)
        self.assertEqual(self.api(b.owner).get(f"/api/owner/requests/{r.id}").status_code, 404)
        self.running_route()
        stop = Route.objects.get().stops.first()
        self.assertEqual(self.api(self.driver2).post(f"/api/collector/stops/{stop.id}/heading").status_code, 404)


class Requests(Base):
    def test_one_open_request_per_waste(self):
        s = self.site(150)
        api = self.api(s.owner)
        first = api.post("/api/owner/requests", {"waste_type": "oil", "litres": 150}, format="json")
        second = api.post("/api/owner/requests", {"waste_type": "oil", "litres": 20}, format="json")
        self.assertEqual((first.status_code, second.status_code), (201, 200))
        self.assertEqual(first.data["id"], second.data["id"])

    def test_validation(self):
        api = self.api(self.site(150).owner)

        def code(**b):
            return api.post("/api/owner/requests", {"waste_type": "oil", **b}, format="json").data["code"]

        self.assertEqual(code(litres=0), "must_be_above")
        self.assertEqual(code(litres="NaN"), "not_a_number")
        self.assertEqual(code(litres=300), "confirm_above_capacity")
        self.assertEqual(code(litres=50, mixing=["unknown", "water"]), "mixing_conflict")
        self.assertEqual(code(litres=50, waste_type="oily_water"), "choose_one")
        self.assertEqual(api.post("/api/owner/requests", {"waste_type": "oil", "litres": 300, "confirmed": True}, format="json").status_code, 201)

    def test_locked_once_on_the_way(self):
        s = self.site(150)
        r = self.ask(s)
        r.move("on_the_way")
        self.assertEqual(self.api(s.owner).delete(f"/api/owner/requests/{r.id}").data["code"], "request_locked")

    def test_cancelling_a_planned_request_alerts(self):
        s = self.site(150)
        r = self.ask(s)
        route = self.generate()[0]
        self.api(self.supervisor).post(f"/api/gov/routes/{route.id}/publish", {"version": 1}, format="json")
        r.refresh_from_db()
        self.assertEqual(r.status, "planned")
        self.assertEqual(self.api(s.owner).delete(f"/api/owner/requests/{r.id}").data["status"], "cancelled")
        self.assertTrue(Alert.objects.filter(type="request_cancelled").exists())


class Publishing(Base):
    def test_checks(self):
        for _ in range(3):
            self.site(150)
        route = self.generate()[0]
        api, url = self.api(self.supervisor), f"/api/gov/routes/{route.id}"
        self.assertEqual(api.post(f"{url}/publish", {"version": 9}, format="json").data["code"], "newer_version")
        order = list(route.stops.values_list("site_id", flat=True))
        r = api.patch(url, {"version": 1, "sites": order[::-1]}, format="json")
        self.assertEqual([s["site"]["id"] for s in r.data["stops"]], order[::-1])
        self.assertEqual(r.data["version"], 2)
        r = api.patch(url, {"version": 2, "sites": order[:2]}, format="json")
        self.assertEqual((r.data["planned_litres"], len(r.data["addable"])), (300, 1))
        self.assertEqual(r.data["left_out"][0]["reason"], "removed")
        r = api.patch(url, {"version": 3, "sites": order}, format="json")
        self.assertEqual(r.data["left_out"], [])
        self.truck.capacity = 400
        self.truck.save()
        self.assertEqual(api.post(f"{url}/publish", {"version": 4}, format="json").data["code"], "over_vehicle_capacity")
        api.patch(url, {"version": 4, "sites": order[:1]}, format="json")
        self.assertEqual(api.post(f"{url}/publish", {"version": 5}, format="json").status_code, 200)
        again = api.post("/api/gov/routes", {"day": str(self.today), "waste_type": "oil", "depot": self.depot.id,
                                             "crews": [{"collector": self.driver.id, "vehicle": self.truck2.id}]}, format="json")
        self.assertEqual(again.data["code"], "double_booking")

    def test_nothing_is_sent_before_publishing(self):
        self.site(150)
        self.generate()
        self.assertIsNone(self.api(self.driver).get("/api/collector/today").data["route"])
        self.assertFalse(Notification.objects.exists())

    def test_cancel_returns_requests(self):
        r = self.ask(self.site(150))
        route = self.generate()[0]
        api = self.api(self.supervisor)
        api.post(f"/api/gov/routes/{route.id}/publish", {"version": 1}, format="json")
        self.assertEqual(api.delete(f"/api/gov/routes/{route.id}", {"version": 2}, format="json").status_code, 204)
        r.refresh_from_db()
        self.assertEqual(r.status, "submitted")

    def test_site_planned_tomorrow_is_not_offered_today(self):
        s = self.site(150)
        tomorrow = self.generate(day=self.today + timedelta(days=1))[0]
        api = self.api(self.supervisor)
        api.post(f"/api/gov/routes/{tomorrow.id}/publish", {"version": 1}, format="json")
        chosen, left = routing.select(self.today, "oil")
        self.assertEqual(chosen, [])
        self.assertEqual([(x["site"], x["reason"]) for x in left], [(s.id, "already_planned")])

    def test_day_range(self):
        api = self.api(self.supervisor)
        for days in (-1, 8):
            r = api.get("/api/gov/planning", {"day": str(self.today + timedelta(days=days))})
            self.assertEqual(r.data["code"], "day_range")


class FullLoop(Base):
    def test_request_to_dashboard(self):
        s = self.site(120)
        r = self.api(s.owner).post("/api/owner/requests", {"waste_type": "oil", "litres": 120, "mixing": ["water"]}, format="json")
        route = self.running_route()
        stop = route.stops.get()
        self.api(self.driver).post(f"/api/collector/stops/{stop.id}/heading", {}, format="json")
        self.assertEqual(Request.objects.get(pk=r.data["id"]).status, "on_the_way")
        done = self.take(stop, 118)
        self.assertEqual((done.status_code, done.data["loaded"]), (200, 118))
        c = Collection.objects.get()
        self.assertEqual(Request.objects.get(pk=r.data["id"]).status, "collected")
        self.assertEqual(outlook(s, "oil").stock, 0)
        self.assertTrue(Alert.objects.filter(type="likely_mixed", collection=c).exists())
        receipt = self.api(s.owner).get(f"/api/owner/receipts/{c.id}").data
        self.assertNotIn("collector", receipt)  # a reference, not a name
        d = self.api(self.driver).post("/api/collector/drop-off", {
            "client_id": str(uuid.uuid4()), "facility": self.plant.id, "litres": 117}, format="json")
        self.assertEqual((d.data["loaded"], d.data["route"]["status"]), (0, "completed"))
        view = self.api(self.reader).get("/api/gov/overview").data
        self.assertEqual(view["totals"]["oil"], {"litres": 118, "count": 1})
        self.assertEqual(view["totals"]["oily_water"], {"litres": 0, "count": 0})
        full = self.api(self.reader).get(f"/api/gov/collections/{c.id}").data
        self.assertEqual((full["delivered_litres"], full["requested_litres"]), (117, 120))

    def test_sending_twice_creates_one_record(self):
        self.site(120)
        stop = self.running_route().stops.get()
        same = str(uuid.uuid4())
        self.assertEqual(self.take(stop, 120, client_id=same).status_code, 200)
        self.assertEqual(self.take(stop, 120, client_id=same).status_code, 200)
        self.assertEqual(Collection.objects.count(), 1)
        self.assertFalse(Alert.objects.filter(type="second_result").exists())
        self.take(stop, 90)
        self.assertEqual(Collection.objects.get().litres, 120)
        self.assertTrue(Alert.objects.filter(type="second_result").exists())

    def test_collection_checks(self):
        self.site(120)
        stop = self.running_route().stops.get()
        self.assertEqual(self.take(stop, 0).data["code"], "must_be_above")
        self.assertEqual(self.take(stop, 501).data["code"], "over_capacity")
        self.assertEqual(self.take(stop, 200).data["code"], "confirm_unusual")
        self.assertEqual(self.take(stop, 120, waste_type="oily_water").data["code"], "wrong_waste")
        self.assertEqual(self.take(stop, 200, confirmed=True).status_code, 200)

    def test_partial_emptying_keeps_the_rest(self):
        s = self.site(120)
        self.take(self.running_route().stops.get(), 100, emptied=False, litres_left=20)
        self.assertEqual(outlook(s, "oil").stock, 20)

    def test_missed_stop(self):
        s = self.site(120)
        r = self.ask(s, 120, days_ago=3)
        stop = self.running_route().stops.get()
        send = self.api(self.driver)
        body = {"client_id": str(uuid.uuid4()), "reason": "other"}
        self.assertEqual(send.post(f"/api/collector/stops/{stop.id}/miss", body, format="json").data["field"], "comment")
        done = send.post(f"/api/collector/stops/{stop.id}/miss", {**body, "reason": "closed"}, format="json")
        self.assertEqual(done.data["route"]["status"], "completed")
        was = r.created_at
        r.refresh_from_db()
        self.assertEqual((r.status, r.created_at), ("submitted", was))  # BR-13

    def test_refused_closes_and_wrong_waste_changes_type(self):
        a, b = self.site(120), self.site(120)
        ra, rb = self.ask(a, 120), self.ask(b, 120)
        route, send = self.running_route(), self.api(self.driver)
        for site, reason in ((a, "refused"), (b, "wrong_waste")):
            stop = route.stops.get(site=site)
            send.post(f"/api/collector/stops/{stop.id}/miss", {"client_id": str(uuid.uuid4()), "reason": reason}, format="json")
        ra.refresh_from_db()
        rb.refresh_from_db()
        self.assertEqual((ra.status, rb.status, rb.waste_type), ("not_collected", "submitted", "oily_water"))
        self.assertIsNotNone(outlook(b, "oily_water").request)

    def test_drop_off_difference_and_partial(self):
        self.site(100)
        self.site(200, 300)
        route = self.running_route()
        for stop in route.stops.all():
            self.take(stop, stop.planned_litres)
        send = self.api(self.driver)

        def drop(**b):
            return send.post("/api/collector/drop-off", {"client_id": str(uuid.uuid4()), "facility": self.plant.id, **b}, format="json").data

        self.assertEqual(drop(litres=150, partial=True)["loaded"], 150)
        self.assertEqual({x.collection.litres: x.litres for x in DropOffLine.objects.all()}, {100: 50, 200: 100})
        self.assertEqual(drop(litres=120)["code"], "difference_comment")
        done = drop(litres=120, comment="Jauge relue")
        self.assertEqual((done["loaded"], done["route"]["status"]), (0, "completed"))
        self.assertTrue(Alert.objects.filter(type="difference").exists())

    def test_correction_and_dispute(self):
        s = self.site(120)
        self.take(self.running_route().stops.get(), 120)
        c = Collection.objects.get()
        fix = f"/api/collector/collections/{c.id}/correct"
        self.assertEqual(self.api(self.driver).post(fix, {"litres": 110}, format="json").data["field"], "reason")
        self.api(self.driver).post(fix, {"litres": 110, "reason": "Erreur de lecture"}, format="json")
        self.api(self.driver).post("/api/collector/drop-off", {"client_id": str(uuid.uuid4()), "facility": self.plant.id, "litres": 110}, format="json")
        self.assertEqual(self.api(self.driver).post(fix, {"litres": 100, "reason": "x"}, format="json").data["code"], "correction_closed")
        r = self.api(s.owner).post(f"/api/owner/receipts/{c.id}", {"answer": "disputed", "litres": 130}, format="json")
        self.assertEqual(r.data["answer"], "disputed")
        self.assertEqual(r.data["corrections"][0]["old"], 120)  # the original is kept
        self.assertEqual(self.api(self.reader).patch(f"/api/gov/collections/{c.id}", {"litres": 125, "reason": "x"}, format="json").status_code, 403)
        full = self.api(self.supervisor).patch(f"/api/gov/collections/{c.id}", {"litres": 125, "reason": "Accord"}, format="json").data
        self.assertEqual((full["answer"], len(full["corrections"])), ("resolved", 2))

    def test_no_answer_after_48_hours(self):
        s = self.site(120)
        self.take(self.running_route().stops.get(), 120)
        Collection.objects.update(answer_from=timezone.now() - timedelta(hours=49))
        c = Collection.objects.get()
        api = self.api(s.owner)
        self.assertEqual(api.get(f"/api/owner/receipts/{c.id}").data["answer"], "no_response")
        self.assertEqual(api.post(f"/api/owner/receipts/{c.id}", {"answer": "confirmed"}, format="json").data["code"], "answer_closed")

    def test_export_matches_filters_and_is_safe(self):
        s = self.site(120)
        Site.objects.filter(pk=s.pk).update(name="=HYPERLINK(1)")
        self.take(self.running_route().stops.get(), 120)
        text = self.api(self.reader).get("/api/gov/collections.csv", {"waste": "oil"}).content.decode("utf-8")
        self.assertTrue(text.startswith("\ufeff"))
        self.assertIn("'=HYPERLINK(1)", text)
        self.assertIn("waste=oil", text)
        self.assertNotIn("COL-", self.api(self.reader).get("/api/gov/collections.csv", {"waste": "oily_water"}).content.decode())


class SiteChecks(Base):
    def test_reject_needs_reason_and_blocks_requests(self):
        s = self.site(150, status="awaiting")
        api = self.api(self.supervisor)
        self.assertEqual(api.patch(f"/api/gov/sites/{s.id}", {"status": "rejected"}, format="json").data["field"], "reason")
        api.patch(f"/api/gov/sites/{s.id}", {"status": "rejected", "reason": "Adresse fausse"}, format="json")
        r = self.api(s.owner).post("/api/owner/requests", {"waste_type": "oil", "litres": 50}, format="json")
        self.assertEqual(r.data["code"], "site_not_active")

    def test_stock_entries(self):
        s = self.site(150)
        api = self.api(s.owner)
        r = api.post("/api/owner/stock", {"waste_type": "oil", "kind": "activity", "services": 5}, format="json")
        self.assertEqual(r.data["stocks"][0]["litres"], 170)
        r = api.post("/api/owner/stock", {"waste_type": "oil", "kind": "level", "litres": 201}, format="json")
        self.assertEqual(r.data["stocks"][0]["capacity"], 400)  # a second container, never an error
        api.delete("/api/owner/stock")
        self.assertEqual(api.delete("/api/owner/stock").data["stocks"][0]["litres"], 150)

    def test_owner_sees_only_what_was_entered(self):
        s = self.site(100, rate=10, days_ago=3)
        self.assertEqual(self.api(s.owner).get("/api/owner/home").data["stocks"][0]["litres"], 100)
        self.assertEqual(outlook(s, "oil").stock, 120)  # the dashboard still estimates

    def test_administrator_exists_in_roles(self):
        admin = User.objects.create(username="a@x.example", role=Role.ADMIN)
        self.assertEqual(self.api(admin).get("/api/gov/overview").status_code, 200)


class DeclaredQuality(Base):
    def test_the_workshop_chooses_the_category(self):
        for choice, level in (("not_mixed", "likely_good"), ("water", "likely_mixed"), ("other", "likely_mixed"), ("unknown", "not_enough")):
            site = self.site(100)
            sent = self.api(site.owner).post("/api/owner/requests", {"waste_type": "oil", "litres": 80, "mixing": [choice]}, format="json")
            self.assertEqual((sent.data["mixing"], sent.data["quality"]["level"]), ([choice], level))
            self.assertEqual(sent.data["quality"]["reasons"], [f"declared_{choice}"])


class DemoEntry(Base):
    def enter(self, role):
        return APIClient().post("/api/auth/demo", {"role": role}, format="json")

    @override_settings(DEMO_MODE=True)
    def test_new_or_random_workshop(self):
        site = self.site(50)
        self.assertEqual(self.enter("owner_random").data["user"]["site_id"], site.id)
        new = self.enter("owner_new").data["user"]
        self.assertEqual((new["role"], new["site_id"]), ("owner", None))
        self.assertNotEqual(new["id"], self.enter("owner_new").data["user"]["id"])

    @override_settings(DEMO_MODE=False)
    def test_closed_outside_demo_mode(self):
        for role in ("owner_random", "owner_new", "collector", "supervisor"):
            self.assertEqual(self.enter(role).status_code, 404)
