# The data model

Tables are declared in `app/backend/app/models.py`. The DBML in
[`schema.dbml`](schema.dbml) is the design document this follows.

There are no migrations yet: `init_db()` runs `create_all` at startup, so a
schema change today means `docker compose down -v` and starting over. Alembic
is the intended replacement.

## Accounts

A site owner and a collector are different enough to keep apart, so they are
two tables rather than one with half its columns null.

### `siteowner`

| Column | Type | Notes |
| --- | --- | --- |
| `id` | uuid | primary key |
| `phone_number` | varchar(20) | unique; normalised `0[5-7]xxxxxxxx` |
| `first_name`, `last_name` | varchar(100) | |
| `site_X`, `site_Y` | float, null | from sign-up, before any `location` exists |
| `is_active` | bool | **false until a supervisor accepts** |
| `created_at` | timestamptz | |

### `collector`

Same, with `licenseplate` (varchar(32), nullable) in place of the site
coordinates.

### `requests`

The review queue. One row per account, keyed by `user_id` **plus** `role`,
because the two account tables have independent id spaces.

| Column | Notes |
| --- | --- |
| `user_id`, `role` | which account, in which table |
| `status` | `reviewed` · `accepted` · `rejected` |
| `reason` | text, shown to the applicant on refusal |
| `created_at`, `decided_at` | |

`status` and `is_active` are kept in step by the decision endpoint. Nothing
else writes either.

## Sign-in and devices

### `phone_verification`

One row per code issued. `code_hash` is an HMAC — the code itself is never
stored. `attempts` enforces the per-code limit, `consumed_at` stops reuse, and
`expires_at` the five-minute life. Rows are kept after use, so the per-hour
send limit can count them.

### `device_token`

An Expo push token per installation, unique, with the `user_id` and `role` it
belongs to and a `last_seen_at`. Signing out deletes the row.

### `notification`

Delivered messages, kept so a phone can show a history. Written by the Celery
tasks, nullable `user_id` and `role` for anything not addressed to one account.

## Sites and collections

### `location`

A place a collector drives to.

| Column | Notes |
| --- | --- |
| `siteowner_id` | → `siteowner.id`, **cascade** on delete |
| `name` | varchar(120) |
| `formatted_address` | text, null — typed, or filled from the map on native |
| `google_place_id` | unique when present; always null on a dropped pin |
| `coordinates` | `GEOGRAPHY(Point, 4326)` |

Latitude and longitude are read back with `ST_Y`/`ST_X` over a cast to
`Geometry`, since a geography point has no direct accessors.

### `commission`

A request to collect a volume from one site.

| Column | Notes |
| --- | --- |
| `siteowner_id` | → `siteowner.id`, **cascade** |
| `collector_id` | → `collector.id`, **set null**; null until accepted |
| `location_id` | → `location.id`, **restrict**; not null |
| `volume` | float, litres |
| `status` | `onhold` · `accepted` · `cancelled` · `finished` |
| `created_at`, `updated_at` | `updated_at` moves on every change |

The three delete rules each say something:

- **cascade** from the owner — removing an account takes its sites and requests
  with it.
- **set null** for the collector — a collector leaving must not erase the
  record that a collection happened.
- **restrict** on the location — a site cannot be removed while a collection
  still points at it. The mobile app surfaces this *before* the attempt,
  telling the owner how many are still open.

### The state of a commission

```
            owner creates
                 │
                 ▼
            ┌─────────┐   owner withdraws    ┌───────────┐
            │ onhold  │─────────────────────▶│ cancelled │
            └────┬────┘                      └───────────┘
                 │ a collector accepts
                 │ (conditional UPDATE: first to match wins)
                 ▼
            ┌──────────┐    collection done   ┌──────────┐
            │ accepted │─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ▶│ finished │
            └──────────┘    (not built)      └──────────┘
```

`onhold` is the only state in which an owner can edit or withdraw a request,
and the only one in which a QR code is issued. `finished` is reachable in the
schema but nothing moves a commission there: that is the collector's scanner,
which is not built.

## What the two roles can see

- A site owner reads and writes **only their own** sites and commissions. Every
  query is filtered by `siteowner_id`; someone else's row is a 404 — "No such
  site." — rather than a 403, so nothing leaks about rows that exist. Naming
  someone else's site in a collection request is the one exception: that is a
  422, "Pick one of your own sites.", because it is a bad field in a form.
- A collector sees open commissions near them — the site, its coordinates, the
  volume, and the owner's **name**. Not the owner's phone number.
- Once a collection is accepted, the owner sees the collector's name and phone,
  so they can be rung at the gate.
