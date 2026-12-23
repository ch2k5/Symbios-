"""Qatra AI service.

The backend sends the drum history of a group of workshops and gets the fitted forecasts back. Stateless: nothing is
stored here, so the service can be restarted, scaled or replaced without touching the database. Run from the
repository root:

    uvicorn ai.service.app:app --port 8100

The backend uses it when AI_SERVICE_URL is set (core/services/ai_client.py) and runs the same code in-process
otherwise, so a laptop without this service still works.
"""

from datetime import date

import numpy as np
from fastapi import FastAPI
from pydantic import BaseModel, Field

from ai.forecasting import calendar as dz
from ai.forecasting.bayes import wire
from ai.forecasting.bayes.engine import Calendar, fit

app = FastAPI(title="Qatra AI", version=str(wire.VERSION))


class SiteIn(BaseModel):
    key: str
    kind: str
    capacity: float = Field(gt=0)
    open_days: list[int]
    declared_per_day: float | None = None
    unit: float = Field(4.0, gt=0)
    readings: list[tuple[date, float, float]] = []  # day, litres before, litres after


class FitIn(BaseModel):
    today: date
    typical: dict[str, float]  # litres per working day by kind of workshop, used when nothing is declared
    weekday_shape: list[float] | None = Field(None, min_length=7, max_length=7)
    sites: list[SiteIn]


class ForecastOut(BaseModel):
    key: str
    rate: float
    alpha: float
    beta: float
    unit: float
    method: str
    pickups_used: int
    starting_rate: float


class FitOut(BaseModel):
    version: int
    forecasts: list[ForecastOut]


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "version": wire.VERSION}


@app.post("/v1/forecast/fit", response_model=FitOut)
def forecast_fit(body: FitIn) -> FitOut:
    sites = [wire.site_from_json({**s.model_dump(), "readings": [[d.isoformat(), b, a] for d, b, a in s.readings]})
             for s in body.sites]
    shape = np.array(body.weekday_shape) if body.weekday_shape else None
    found = fit(sites, body.today, body.typical, Calendar(holiday=dz.holiday, ramadan=dz.ramadan, weekday_shape=shape))
    return FitOut(version=wire.VERSION, forecasts=[ForecastOut(**wire.forecast_to_json(f)) for f in found.values()])
