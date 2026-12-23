from datetime import timedelta

from django.core.cache import cache
from django.utils import timezone

from core.models import Collection
from core.services import handover

from .base import Base


class Handover(Base):
    """The owner's QR code or six digits confirm a collection at the gate."""

    def setUp(self):
        super().setUp()
        cache.clear()
        self.s = self.site(120)
        self.stop = self.running_route().stops.get()

    def ticket(self, site=None):
        r = self.api((site or self.s).owner).get("/api/owner/handover")
        self.assertEqual(r.status_code, 200, r.data)
        return r.data

    def test_qr_confirms_at_once(self):
        r = self.take(self.stop, 120, handover=self.ticket()["token"])
        self.assertEqual(r.status_code, 200, r.data)
        c = Collection.objects.get(stop=self.stop)
        self.assertEqual((c.handover, c.answer), ("qr", "confirmed"))

    def test_six_digits_confirm_too(self):
        self.assertEqual(self.take(self.stop, 120, handover=self.ticket()["code"]).status_code, 200)
        self.assertEqual(Collection.objects.get(stop=self.stop).handover, "code")

    def test_without_code_the_owner_still_answers(self):
        self.take(self.stop, 120)
        c = Collection.objects.get(stop=self.stop)
        self.assertEqual((c.handover, c.answer), ("", "awaiting"))

    def test_another_sites_code_is_refused_and_nothing_is_written(self):
        other = self.site(10)
        r = self.take(self.stop, 120, handover=self.ticket(other)["token"])
        self.assertEqual(r.data["code"], "handover_other_site")
        self.assertFalse(Collection.objects.filter(stop=self.stop).exists())

    def test_old_code_expires_but_offline_time_counts(self):
        old = timezone.now() - timedelta(minutes=30)
        stale = handover.issue(self.s.id, old)["token"]
        self.assertEqual(self.take(self.stop, 120, handover=stale).data["code"], "handover_expired")
        # recorded offline at the time of the scan, sent later: accepted
        r = self.take(self.stop, 120, handover=stale, event_at=(old + timedelta(seconds=5)).isoformat())
        self.assertEqual(r.status_code, 200, r.data)

    def test_forged_and_guessing_are_limited(self):
        token = self.ticket()["token"]
        self.assertEqual(self.take(self.stop, 120, handover=token[:-2] + "xx").data["code"], "handover_expired")
        codes = [self.take(self.stop, 120, handover=f"{n:06d}").data["code"] for n in range(6)]
        self.assertEqual(codes[-1], "handover_locked")
