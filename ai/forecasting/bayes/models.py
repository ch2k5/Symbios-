"""
Forecasting models for used-oil stock per site.

The question every model answers
--------------------------------
At the end of day t, for each site i and each horizon h = 1..7:
    "How many litres will be waiting at site i at the end of day t+h,
     if nobody collects in the meantime?"
That is exactly what the route optimiser needs.

Shared structure
----------------
    stock(t+h) = min(capacity, left_after_last_pickup + rate_i * exposure(last_pickup -> t+h))

* `exposure` counts "working days" between two dates: 0 on days the site is closed (Fridays
  if it declared so, public holidays) and, for calendar-aware models, scaled for Ramadan,
  pre-Eid and summer.
* The models differ ONLY in how they estimate `rate_i` (litres per working day), and in
  whether they give an uncertainty range.

What each collection teaches us
-------------------------------
Between two successful pickups p and d:
    produced = collected_d + left_d - left_p,   over exposure(p -> d]
That gives one (litres, exposure) pair per pickup, called an "interval" below.
If the drum was already full at pickup d, the site overflowed, so the true production was
higher than what we saw. That interval is "censored" and is not used to learn the rate.
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from scipy import stats
from sklearn.linear_model import Ridge

from simulator import TYPE_DEFAULT_LITRES, SITE_TYPES, calendar_factor


# ---------------------------------------------------------------------------
# Observations: everything a model is allowed to see, indexed for fast access
# ---------------------------------------------------------------------------
class Observations:
    def __init__(self, sites: pd.DataFrame, collections: pd.DataFrame, dates: pd.DatetimeIndex):
        self.sites = sites.reset_index(drop=True)
        self.dates = dates
        self.n, self.D = len(sites), len(dates)
        self.cap = sites.capacity_l.values.astype(float)
        self.unit = np.array([TYPE_DEFAULT_LITRES[t] for t in sites.site_type])  # litres per oil change
        day_index = {d: k for k, d in enumerate(dates)}

        ok = collections[collections.status == "collected"].copy()
        ok["day"] = ok.date.map(day_index)
        self.events = {i: g.sort_values("day")[["day", "collected_l", "left_l", "drum_was_full"]].to_numpy()
                       for i, g in ok.groupby("site_id")}

        # working-day weights, as the platform knows them (declared opening days + calendar)
        wd = dates.weekday.values
        open_mask = np.ones((self.n, self.D))
        for i in range(self.n):
            if not self.sites.open_friday[i]:
                open_mask[i, wd == 4] = 0.0
        self.cum = {}
        for scheme in ("holidays_only", "model"):
            w = open_mask * calendar_factor(dates, scheme)[None, :]
            self.cum[scheme] = np.concatenate([np.zeros((self.n, 1)), np.cumsum(w, axis=1)], axis=1)

        # intervals between consecutive pickups (used for learning)
        self._intervals = []
        for i, ev in self.events.items():
            for k in range(1, len(ev)):
                p_day, _, p_left, _ = ev[k - 1]
                d_day, d_coll, d_left, d_full = ev[k]
                produced = d_coll + d_left - p_left
                self._intervals.append((i, int(p_day), int(d_day), max(produced, 0.0), bool(d_full)))
        self.intervals = pd.DataFrame(self._intervals, columns=["site", "start", "end", "litres", "censored"])

    def exposure(self, i, a, b, scheme):
        """Working days in (a, b], a and b are day indices; a may be -1 (before the start)."""
        c = self.cum[scheme][i]
        return c[b + 1] - c[a + 1]

    def anchor(self, i, t):
        """Last successful pickup at or before day t: (day, litres left). Unknown start -> assume 25% full."""
        ev = self.events.get(i)
        if ev is not None:
            past = ev[ev[:, 0] <= t]
            if len(past):
                return int(past[-1, 0]), float(past[-1, 2])
        return -1, 0.25 * self.cap[i]

    def exposure_matrix(self, t, H, scheme):
        """Working days from each site's last pickup to t+h, for h = 1..H (vectorised)."""
        anchors = [self.anchor(i, t) for i in range(self.n)]
        a_day = np.array([a for a, _ in anchors]); left = np.array([l for _, l in anchors])
        hs = np.arange(1, H + 1)
        valid = t + hs < self.D
        idx = np.minimum(t + hs, self.D - 1) + 1
        c = self.cum[scheme]
        E = c[:, idx] - c[np.arange(self.n), a_day + 1][:, None]
        return E, left, valid

    def intervals_until(self, t, scheme):
        """Intervals whose closing pickup happened on or before day t (no peeking into the future)."""
        col = "exp_" + scheme
        if col not in self.intervals:
            iv = self.intervals
            self.intervals[col] = [self.exposure(r.site, r.start, r.end, scheme) for r in iv.itertuples()]
        iv = self.intervals[(self.intervals.end <= t) & (self.intervals[col] > 0.5)]
        return iv.assign(exposure=iv[col].values)


# ---------------------------------------------------------------------------
# Site features (for cold start)
# ---------------------------------------------------------------------------
TYPE_NAMES = list(SITE_TYPES)


def site_features(sites: pd.DataFrame, feature_set: str) -> np.ndarray:
    cols = [(sites.site_type == t).astype(float).values for t in TYPE_NAMES]          # type one-hot
    if feature_set in ("type+declared", "type+declared+maps"):
        declared_l = sites.declared_changes_per_day.values * np.array([TYPE_DEFAULT_LITRES[t] for t in sites.site_type])
        cols.append(np.log(declared_l + 1.0))
    if feature_set in ("type+declared+maps", "type+maps"):
        has = sites.maps_listed.values.astype(float)
        cols.append(has)
        cols.append(np.where(has > 0, np.log1p(np.nan_to_num(sites.maps_reviews.values)), 0.0))
    return np.column_stack(cols)


def declared_rate(obs: Observations) -> np.ndarray:
    """What the owner told us: declared oil changes per day x default litres for the type."""
    return obs.sites.declared_changes_per_day.values * obs.unit


# ---------------------------------------------------------------------------
# Base class
# ---------------------------------------------------------------------------
class Model:
    name = "base"
    scheme = "holidays_only"
    gives_interval = False

    def __init__(self, obs: Observations):
        self.obs = obs

    def fit(self, t):            # called once per forecast day; may cache
        pass

    def rate(self, i, t) -> float:
        raise NotImplementedError

    def predict(self, t, H):
        """Returns mean, q10, q90 arrays of shape [n_sites, H] for days t+1 .. t+H."""
        obs = self.obs
        self.fit(t)
        E, left, valid = obs.exposure_matrix(t, H, self.scheme)
        r = np.array([self.rate(i, t) for i in range(obs.n)])
        mean = np.minimum(obs.cap[:, None], left[:, None] + r[:, None] * E)
        mean[:, ~valid] = 0.0
        nan = np.full_like(mean, np.nan)
        return mean, nan, nan.copy()


# ---------------------------------------------------------------------------
# Baselines
# ---------------------------------------------------------------------------
class DeclaredOnly(Model):
    """B1. Trust the owner's declaration forever. No learning."""
    name = "B1 declared only"

    def fit(self, t):
        self._r = declared_rate(self.obs)

    def rate(self, i, t):
        return self._r[i]


class LastRate(Model):
    """B2. Rate seen between the last two pickups. Falls back to the declaration."""
    name = "B2 last interval"

    def fit(self, t):
        self._iv = self.obs.intervals_until(t, self.scheme)
        self._iv = self._iv[~self._iv.censored]
        self._last = self._iv.groupby("site").tail(1).set_index("site")
        self._decl = declared_rate(self.obs)

    def rate(self, i, t):
        if i in self._last.index:
            r = self._last.loc[i]
            return r.litres / r.exposure
        return self._decl[i]


class MovingAverage(Model):
    """B3. Exposure-weighted average of the last k intervals. Falls back to the declaration."""
    name = "B3 moving avg (3)"

    def __init__(self, obs, k=3):
        super().__init__(obs); self.k = k

    def fit(self, t):
        iv = self.obs.intervals_until(t, self.scheme)
        iv = iv[~iv.censored].groupby("site").tail(self.k)
        g = iv.groupby("site")[["litres", "exposure"]].sum()
        self._r = (g.litres / g.exposure).to_dict()
        self._decl = declared_rate(self.obs)

    def rate(self, i, t):
        return self._r.get(i, self._decl[i])


class ExpSmoothing(Model):
    """
    B5. Simple exponential smoothing of the fill rate (the idea behind Croston/SBA/TSB methods for
    sporadic demand): after each pickup, rate = a * observed_rate + (1 - a) * previous_rate.
    Starts from the owner's declaration.
    """
    name = "B5 exp. smoothing (a=0.3)"

    def __init__(self, obs, a=0.3):
        super().__init__(obs); self.a = a

    def fit(self, t):
        r = declared_rate(self.obs).astype(float).copy()
        iv = self.obs.intervals_until(t, self.scheme)
        iv = iv[~iv.censored]
        for site, lit, ex in zip(iv.site.values, iv.litres.values, iv.exposure.values):   # already in time order per site
            r[site] = self.a * lit / ex + (1 - self.a) * r[site]
        self._r = r

    def rate(self, i, t):
        return self._r[i]


class PooledRegression(Model):
    """
    B4. One model for ALL sites: log(rate) ~ site type + declaration (+ Google Maps popularity).
    Learns across sites, so a brand-new site gets a sensible estimate on day 1.
    It does not learn site-specific quirks, which is why it is used as the prior of the Bayesian model.
    """
    name = "B4 pooled regression"

    def __init__(self, obs, feature_set="type+declared+maps", refit_every=7, min_intervals=15):
        super().__init__(obs)
        self.feature_set, self.refit_every, self.min_intervals = feature_set, refit_every, min_intervals
        self.X = site_features(obs.sites, feature_set)
        self._last_fit = None
        self._pred = declared_rate(obs)

    def fit(self, t):
        if self._last_fit is not None and t - self._last_fit < self.refit_every:
            return
        self._last_fit = t
        iv = self.obs.intervals_until(t, self.scheme)
        iv = iv[~iv.censored]
        if len(iv) < self.min_intervals:
            self._pred = declared_rate(self.obs)
            return
        y = np.log(iv.litres.values / iv.exposure.values + 0.5)
        w = np.sqrt(iv.exposure.values)
        m = Ridge(alpha=1.0).fit(self.X[iv.site.values], y, sample_weight=w)
        resid_var = np.average((y - m.predict(self.X[iv.site.values])) ** 2, weights=w)
        # back-transform from log scale (lognormal mean correction)
        self._pred = np.maximum(np.exp(m.predict(self.X) + 0.5 * resid_var) - 0.5, 0.05)

    def rate(self, i, t):
        return self._pred[i]


# ---------------------------------------------------------------------------
# Main model: hierarchical Gamma-Poisson with forgetting
# ---------------------------------------------------------------------------
class BayesGammaPoisson(Model):
    """
    M1. The "continuous learning" model.

    Unit of counting: one "oil-change equivalent" = default litres for the site type x phi.
        phi (>= 1) absorbs extra noise (some days are busier than a Poisson process would allow).
        It is estimated from the data across all sites.

    Prior (before any pickup): rate ~ Gamma(alpha0, beta0)
        mean  = prediction of the pooled regression (type, declaration, maps popularity)
        beta0 = n0 "pseudo working days": how much we trust that prior

    Update after each uncensored pickup interval (litres L over exposure E):
        alpha += w * L / unit
        beta  += w * E
        w = 0.5 ** (age_in_days / half_life)  -> old intervals count less, so the model follows
                                                  sites whose activity changes (forgetting)

    Forecast: accumulated litres over exposure E ~ unit x NegativeBinomial(alpha, beta / (beta + E))
        -> gives the mean AND an 80% range, so the planner can see how sure we are.
    """
    gives_interval = True

    def __init__(self, obs, feature_set="type+declared+maps", calendar=False, n0=7.0, half_life=90.0,
                 censored="skip", name=None):
        super().__init__(obs)
        self.scheme = "model" if calendar else "holidays_only"
        self.prior_model = PooledRegression(obs, feature_set)
        self.prior_model.scheme = self.scheme
        self.n0, self.half_life = n0, half_life
        self.name = name or f"M1 Bayes [{feature_set}{', calendar' if calendar else ''}]"
        self.phi = 2.0
        self.censored = censored      # "skip" | "impute"
        self._phi_done = False

    def _estimate_phi(self, iv):
        """Dispersion: how much more variable the litres are than a Poisson count would be."""
        iv = iv.copy()
        g = iv.groupby("site").filter(lambda x: len(x) >= 3)
        if len(g) < 20:
            return self.phi
        rates = g.groupby("site").apply(lambda x: x.litres.sum() / x.exposure.sum(), include_groups=False)
        mu = rates.loc[g.site].values * g.exposure.values
        unit = self.obs.unit[g.site.values]
        pearson = ((g.litres.values - mu) ** 2 / np.maximum(mu * unit, 1e-6))
        dof = max(len(g) - g.site.nunique(), 1)
        return float(np.clip(pearson.sum() / dof, 1.0, 20.0))

    def fit(self, t):
        self.prior_model.fit(t)
        all_iv = self.obs.intervals_until(t, self.scheme)
        iv = all_iv[~all_iv.censored]
        if len(iv) and (t % 7 == 0 or not self._phi_done):
            self.phi = self._estimate_phi(iv)
            self._phi_done = True
        prior_rate = self.prior_model._pred
        u = self.obs.unit * self.phi
        alpha = self.n0 * prior_rate / u
        beta = np.full(self.obs.n, self.n0)
        if len(iv):
            w = 0.5 ** ((t - iv.end.values) / self.half_life)
            s = iv.site.values
            np.add.at(alpha, s, w * iv.litres.values / u[s])
            np.add.at(beta, s, w * iv.exposure.values)
        if self.censored == "impute":
            # A full drum means the site produced AT LEAST what we saw (the rest overflowed).
            # Replace the observed litres by max(observed, current estimate x exposure) and count it.
            cv = all_iv[all_iv.censored]
            if len(cv):
                s = cv.site.values
                r_now = alpha[s] / beta[s] * u[s]
                lit = np.maximum(cv.litres.values, r_now * cv.exposure.values)
                w = 0.5 ** ((t - cv.end.values) / self.half_life)
                np.add.at(alpha, s, w * lit / u[s])
                np.add.at(beta, s, w * cv.exposure.values)
        self._alpha, self._beta, self._u = alpha, beta, u

    def rate(self, i, t):
        return self._alpha[i] / self._beta[i] * self._u[i]

    def predict(self, t, H):
        obs = self.obs
        self.fit(t)
        E, left, valid = obs.exposure_matrix(t, H, self.scheme)
        a, b, u = self._alpha[:, None], self._beta[:, None], self._u[:, None]
        cap = obs.cap[:, None]
        mean = np.minimum(cap, left[:, None] + u * a / b * E)
        p = b / (b + np.maximum(E, 1e-9))
        q10 = np.where(E > 0, stats.nbinom.ppf(0.10, a, p), 0.0)
        q90 = np.where(E > 0, stats.nbinom.ppf(0.90, a, p), 0.0)
        lo = np.minimum(cap, left[:, None] + u * q10)
        hi = np.minimum(cap, left[:, None] + u * q90)
        for arr in (mean, lo, hi):
            arr[:, ~valid] = 0.0
        return mean, lo, hi


class Oracle(Model):
    """Reference only: knows the true average rate. Shows the error that is left from pure daily randomness."""
    name = "REF oracle (true rate)"

    def __init__(self, obs, true_rate):
        super().__init__(obs); self.true_rate = true_rate
        self.scheme = "holidays_only"

    def predict(self, t, H):
        obs = self.obs
        mean = np.zeros((obs.n, H))
        for i in range(obs.n):
            a_day, left = obs.anchor(i, t)
            for h in range(1, H + 1):
                if t + h >= obs.D:
                    continue
                acc = self.true_rate[i, a_day + 1:t + h + 1].sum()
                mean[i, h - 1] = min(obs.cap[i], left + acc)
        return mean, np.full_like(mean, np.nan), np.full_like(mean, np.nan)
