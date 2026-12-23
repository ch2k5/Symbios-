import io
import unittest
from datetime import date, timedelta
from unittest import mock

from django.test import SimpleTestCase, override_settings

from ai.forecasting import calendar as dz
from ai.forecasting.bayes.engine import Calendar, Reading, SiteInput, fit
from core.services import ai_client

try:
    from fastapi.testclient import TestClient

    from ai.service.app import app
except ImportError:  # the service's packages are optional for the backend
    TestClient = None

TODAY = date(2026, 12, 1)
CAL = Calendar(holiday=dz.holiday, ramadan=dz.ramadan, weekday_shape=[1.1, 1, 1, 1, 0.9, 0, 1])
SITES = [
    SiteInput(key=7, kind="oil_change", capacity=200, open_days=frozenset({0, 1, 2, 3, 5, 6}), declared_per_day=None,
              readings=[Reading(TODAY - timedelta(days=d), 150 + d, 0) for d in (60, 40, 20)]),
    SiteInput(key=9, kind="mechanic", capacity=120, open_days=frozenset({0, 1, 2, 3, 6}), declared_per_day=6.0),
]


@unittest.skipIf(TestClient is None, "fastapi is not installed")
class AiService(SimpleTestCase):
    def setUp(self):
        self.client = TestClient(app)

    def post_through_service(self, req, timeout):
        """Stands in for the network: the backend's request goes to the real FastAPI app."""
        r = self.client.post(req.full_url.split("8100")[1], content=req.data, headers=dict(req.header_items()))
        self.assertEqual(r.status_code, 200, r.text)
        return io.BytesIO(r.content)

    @override_settings(AI_SERVICE_URL="http://ai:8100")
    def test_service_gives_the_same_forecasts(self):
        with mock.patch("urllib.request.urlopen", side_effect=self.post_through_service) as sent:
            remote = ai_client.fit(SITES, TODAY, {"oil_change": 8, "mechanic": 4}, CAL)
        self.assertTrue(sent.called)
        local = fit(SITES, TODAY, {"oil_change": 8, "mechanic": 4}, CAL)
        self.assertEqual(set(remote), {7, 9})  # integer keys come back as they went
        for k in local:
            self.assertAlmostEqual(remote[k].rate, local[k].rate, places=9)
            self.assertEqual(remote[k].spread(10), local[k].spread(10))

    @override_settings(AI_SERVICE_URL="http://ai:8100")
    def test_unreachable_service_falls_back(self):
        import urllib.error
        with mock.patch("urllib.request.urlopen", side_effect=urllib.error.URLError("down")):
            got = ai_client.fit(SITES, TODAY, {"oil_change": 8}, CAL)
        self.assertEqual(set(got), {7, 9})

    def test_bad_input_is_refused(self):
        r = self.client.post("/v1/forecast/fit", json={"today": "2026-12-01", "typical": {}, "sites": [{"key": "1"}]})
        self.assertEqual(r.status_code, 422)
        self.assertEqual(self.client.get("/health").json()["status"], "ok")
