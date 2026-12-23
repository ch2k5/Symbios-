from rest_framework.test import APIClient

from core.models import Notification, User, Vehicle

from .base import Base


class CollectorSignUp(Base):
    """A collector with their own truck signs up with a licence plate and waits for a supervisor."""

    def apply(self, phone="0661234567", **form):
        c = APIClient()
        code = c.post("/api/auth/code", {"phone": phone}, format="json").data["demo_code"]
        body = {"phone": phone, "code": code, "create": True, "role": "collector", "first_name": "Karim",
                "last_name": "Benali", "licence_plate": "01234 116 16", **form}
        return c, body

    def test_application_waits_for_review(self):
        c, body = self.apply()
        self.assertEqual(c.post("/api/auth/verify", {**body, "licence_plate": "12-34"}, format="json").data["code"], "plate_invalid")
        # the code survives a mistake in the form
        r = c.post("/api/auth/verify", body, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        user = r.data["user"]
        self.assertEqual((user["role"], user["review"], user["licence_plate"], user["name"]),
                         ("collector", "awaiting", "01234-116-16", "Karim Benali"))
        c.credentials(HTTP_AUTHORIZATION=f"Token {r.data['token']}")
        self.assertEqual(c.get("/api/me").data["review"], "awaiting")  # the waiting screen can poll
        self.assertEqual(c.get("/api/collector/requests").data["code"], "under_review")

    def test_same_plate_twice_is_refused(self):
        c, body = self.apply()
        c.post("/api/auth/verify", body, format="json")
        c2, body2 = self.apply(phone="0661234568")
        self.assertEqual(c2.post("/api/auth/verify", body2, format="json").data["code"], "plate_taken")

    def test_supervisor_accepts_and_the_truck_joins(self):
        c, body = self.apply()
        uid = c.post("/api/auth/verify", body, format="json").data["user"]["id"]
        gov = self.api(self.supervisor)
        rows = gov.get("/api/gov/collectors").data
        self.assertEqual(rows[0]["review"], "awaiting")  # applications first
        self.assertEqual(gov.post(f"/api/gov/collectors/{uid}", {"decision": "rejected"}, format="json").data["field"], "reason")
        ok = gov.post(f"/api/gov/collectors/{uid}", {"decision": "accepted", "capacity": 800}, format="json")
        self.assertEqual(ok.data["review"], "accepted")
        self.assertEqual(Vehicle.objects.get(registration="01234-116-16").capacity, 800)
        self.assertTrue(Notification.objects.filter(user_id=uid, type="collector_accepted").exists())
        self.assertEqual(self.api(User.objects.get(pk=uid)).get("/api/collector/requests").status_code, 200)

    def test_refused_collector_reads_why_and_owners_cannot_decide(self):
        c, body = self.apply()
        uid = c.post("/api/auth/verify", body, format="json").data["user"]["id"]
        owner = self.site(10).owner
        self.assertEqual(self.api(owner).post(f"/api/gov/collectors/{uid}", {"decision": "accepted"}, format="json").status_code, 403)
        self.api(self.supervisor).post(f"/api/gov/collectors/{uid}", {"decision": "rejected", "reason": "Plaque illisible"}, format="json")
        self.assertEqual(self.api(User.objects.get(pk=uid)).get("/api/me").data["review_reason"], "Plaque illisible")

    def test_staff_collectors_are_not_reviewed(self):
        self.assertEqual(self.api(self.supervisor).post(f"/api/gov/collectors/{self.driver.id}", {"decision": "rejected", "reason": "x"}, format="json").status_code, 404)

    def test_demo_applicant(self):
        r = APIClient().post("/api/auth/demo", {"role": "collector_new"}, format="json")
        self.assertEqual(r.data["user"]["review"], "awaiting")
