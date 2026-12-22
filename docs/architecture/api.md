# API reference

Base URL in development: `http://localhost:8000`. FastAPI's interactive docs
are at `/docs` — note they are **not** gated on `DEBUG`, so close them off
before this is deployed anywhere public.

**Guard** is the dependency that must pass. **DB** says which Postgres the
handler uses — see [backend.md](backend.md#two-databases-on-purpose) for why
the site-owner routes read from the primary.

| Guard | Means |
| --- | --- |
| — | open |
| token | a valid bearer token; account may still be under review |
| owner | active site owner (`Authorization: Bearer …`) |
| collector | active collector |
| admin | `X-Admin-Token:` header matching `ADMIN_TOKEN` |

Error bodies carry a sentence written to be shown to a person as it is.
Field-level problems come back keyed by field so a form can mark the right box.

## Health

| Method | Path | Guard | DB |
| --- | --- | --- | --- |
| GET | `/health` | — | both |

Probes the primary, the replica and the broker, reporting each separately.

## Auth — `/auth`

| Method | Path | Guard | DB | Notes |
| --- | --- | --- | --- | --- |
| POST | `/auth/signup` | — | primary | 201. Creates the account `is_active=false` and its review request, then sends a code |
| POST | `/auth/login` | — | primary | Sends a code to an existing number |
| POST | `/auth/resend` | — | primary | Subject to the 60 s window and the hourly cap |
| POST | `/auth/verify` | — | primary | Code → `{access_token, token_type, expires_in, account}` |
| GET | `/auth/me` | token | primary | Works while under review — that is how the waiting screen polls |
| PUT | `/auth/push-token` | token | primary | 204. Registers this installation |
| DELETE | `/auth/push-token` | token | primary | 204. On sign-out |

`signup` takes `phone_number`, `role`, `first_name`, `last_name`, and
`licenseplate` for a collector. The code challenge returns `expires_in` and
`resend_in`, plus `debug_code` when `DEBUG` and `OTP_EXPOSE_IN_RESPONSE` are
both on.

## Sites — `/locations` (site owners)

| Method | Path | Guard | DB |
| --- | --- | --- | --- |
| GET | `/locations` | owner | primary |
| POST | `/locations` | owner | primary |
| GET | `/locations/{id}` | owner | primary |
| PUT | `/locations/{id}` | owner | primary |
| DELETE | `/locations/{id}` | owner | primary |

Body: `name`, `latitude`, `longitude`, optional `formatted_address` and
`google_place_id`. Coordinates are checked against Algeria's bounds. Each row
comes back with `commission_count`, the collections there that are still
`onhold` or `accepted` — which is also what stops a delete.

## Collections — `/commissions` (site owners)

| Method | Path | Guard | DB | Notes |
| --- | --- | --- | --- | --- |
| GET | `/commissions` | owner | primary | optional `?status=` |
| POST | `/commissions` | owner | primary | 201. `{location_id, volume}` |
| GET | `/commissions/{id}` | owner | primary | |
| PATCH | `/commissions/{id}` | owner | primary | 409 once a collector has it |
| DELETE | `/commissions/{id}` | owner | primary | 204; 409 once a collector has it |
| POST | `/commissions/{id}/qr` | owner | primary | An ephemeral ticket |

Creating, changing or withdrawing a collection publishes on the event hub, so
every collector's board updates without asking.

`/qr` returns `{token, expires_at, expires_in, commission_id}`. The token is
valid for `QR_TTL_SECONDS` (120 by default) and only while the commission is
`onhold`.

## Finding work — `/collector`

| Method | Path | Guard | DB | Notes |
| --- | --- | --- | --- | --- |
| GET | `/collector/available` | collector | **replica** | The open board |
| POST | `/collector/commissions/{id}/accept` | collector | primary | Conditional claim |
| GET | `/collector/commissions/{id}/route` | collector | replica | The way there |
| GET | `/collector/mine` | collector | replica | Already accepted |

All four take `lat` and `lng`. `available` also takes `radius_km` (default 25,
max 500), `min_volume`, `max_volume` and `limit` (default 100, max 200). Rows
carry `distance_m`, straight-line metres from the given position, ordered
nearest first.

**accept** returns the claimed commission, or:

- **409** — *"Another collector took this one first."* Someone else won.
- **404** — *"No such collection."* It never existed.

**route** returns `{source, distance_m, duration_s, points,
destination_latitude, destination_longitude}`, where `points` is
`[[lat, lng], …]` and `source` is `"road"` or `"estimate"`. It is 403 unless
the collection is yours. An estimate is a straight line × 1.3, and the app
says so on screen.

## The live board — WebSocket

```
WS /ws/collector/available?token=<access token>
```

The token is in the query string because a browser cannot set headers on a
WebSocket handshake. It is checked before the socket is accepted; a bad token,
a site owner's token, or an inactive account is closed with
`1008 Policy Violation` and no explanation.

Send filters at any time, as JSON — `{"radius_km": 10, "min_volume": 20,
"max_volume": null}`. Anything else is ignored, and values are clamped to the
same bounds as the REST route.

Receive:

- `{"type": "snapshot", "items": [...]}` — the whole board for your filters,
  on connect, after a filter change, and whenever the pool changes. Never a
  diff: see [backend.md](backend.md#the-live-board).
- `{"type": "ping"}` — every 25 s of quiet.

## Review console — `/admin`

| Method | Path | Guard | DB | Notes |
| --- | --- | --- | --- | --- |
| GET | `/admin/requests` | admin | replica | Paged list |
| GET | `/admin/requests/counts` | admin | replica | Per status, plus `all` |
| GET | `/admin/requests/{user_id}` | admin | replica | The applicant in full |
| POST | `/admin/requests/{user_id}/decision` | admin | primary | Accept or refuse |

`GET /admin/requests` takes `status`, `role`, `q` (name or phone), `is_active`,
`sort` (`created_at` · `name` · `status`), `order` (`asc` · `desc`), `limit`
(default 25, max 200) and `offset`. It returns `{items, total, limit, offset}`.

The decision sets `is_active` and stamps `requests`, then queues a push to the
applicant's devices. A refusal carries a `reason`, which the phone shows.

## Background tasks

| Method | Path | Guard | Notes |
| --- | --- | --- | --- |
| GET | `/tasks/{task_id}` | — | Celery result state |
