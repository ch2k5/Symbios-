# Qatra console

The web console where a supervisor reviews accounts waiting to be enabled.
React 19 + Vite + TypeScript, built to static files and served by nginx in the
`web` container.

```powershell
npm install; npm run dev
```

Vite serves on 5173 and proxies `/api` to `VITE_PROXY_TARGET`
(`http://localhost:8000` by default), so the browser sees one origin and CORS
never comes into it. Copy `.env.example` to `.env` to change either.

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with the API proxy |
| `npm run build` | Type-check, then build to `dist/` |
| `npm run lint` | Oxlint |
| `npm run preview` | Serve the built output |

In the stack it runs as the `web` service on port 8082 (`WEB_PORT` in
`app/.env`), built by `Dockerfile` and configured by `nginx/`.

## What it does

One job, three pages:

| Page | |
| --- | --- |
| `OverviewPage` | Counts per status, and the way in |
| `RequestsPage` | The queue: filter, sort, page |
| `RequestDetailPage` | One applicant in full; enable or refuse |

The list filters by status, role, name or phone number, and whether the
account is already active; it sorts by three fields and pages through the
results. All of that happens on the server — the browser never holds the whole
table. Opening a row shows the applicant, where the account is enabled, or
refused with a reason the applicant will read on their phone. Either way the
decision reaches them as a push notification.

## Access

There is no supervisor sign-in yet. The specification calls for email and
password (`A-10`); until that exists, the API's review endpoints are guarded
by a shared token sent as `X-Admin-Token`.

The token is typed once and kept in `sessionStorage` — so it is gone when the
tab closes, and never baked into the bundle. `src/session.tsx` is the whole of
it, and is meant to be replaced wholesale when real sign-in arrives.

In development the token is `dev-admin-token`, from `ADMIN_TOKEN` in
`app/.env`. **Change it anywhere it is deployed.** An empty value closes the
endpoints entirely.

## Source

```
src/session.tsx   the admin token, and the gate
src/api.ts        typed fetch wrappers; VITE_API_URL, default /api
src/pages/        the three pages above
src/components/   QatraLogo
src/index.css     tokens and element defaults
src/App.css       layout and components
```

No state library and no component framework. React Router for the two routes
that need one.

## Outstanding

The console still wears the visual treatment the mobile app has moved away
from — a yellow page with heavy ink borders — so the two halves of Qatra no
longer look like one product. Bringing it onto the mobile token set
(`app/mobile/src/theme.ts`: a grey page, white plates, yellow spent only on
the title band and the primary action) is the next piece of work here. The
reasoning is under "The look" in [`../mobile/README.md`](../mobile/README.md).

Related: [architecture notes](../../docs/architecture/clients.md) ·
[API reference](../../docs/architecture/api.md)
