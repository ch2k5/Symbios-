"""The backend's only door to the forecasting model.

With AI_SERVICE_URL set, forecasts come from the FastAPI service (ai/service/app.py) over HTTP. Without it, the same
engine runs in this process. Both paths use the same wire format (ai/forecasting/bayes/wire.py), so they give the
same numbers: tests check that. A service that does not answer falls back to in-process, and says so in the log,
because a missing forecast must not stop collectors from working.
"""

import json
import logging
import urllib.error
import urllib.request

import numpy as np
from django.conf import settings

from ai.forecasting.bayes import wire
from ai.forecasting.bayes.engine import Calendar, SiteForecast, SiteInput, fit as fit_here

log = logging.getLogger(__name__)
TIMEOUT_S = 20


def fit(sites: list[SiteInput], today, typical: dict, cal: Calendar) -> dict[object, SiteForecast]:
    url = getattr(settings, "AI_SERVICE_URL", "")
    if url and sites:
        try:
            return _remote(url, sites, today, typical, cal)
        except (urllib.error.URLError, TimeoutError, ValueError, KeyError) as e:
            log.warning("AI service at %s unavailable (%s): forecasting in-process", url, e)
    return fit_here(sites, today, typical, cal)


def _remote(url, sites, today, typical, cal) -> dict:
    keys = {str(s.key): s.key for s in sites}
    shape = None if np.allclose(cal.shape, 1.0) else [float(x) for x in cal.shape]
    body = json.dumps({"today": today.isoformat(), "typical": typical, "weekday_shape": shape,
                       "sites": [wire.site_to_json(s) for s in sites]}).encode()
    req = urllib.request.Request(f"{url.rstrip('/')}/v1/forecast/fit", data=body,
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=TIMEOUT_S) as r:
        answer = json.load(r)
    if answer.get("version") != wire.VERSION:
        raise ValueError(f"wire version {answer.get('version')}, expected {wire.VERSION}")
    return {keys[f["key"]]: wire.forecast_from_json(f, key=keys[f["key"]]) for f in answer["forecasts"]}
