# The clients

Two front ends, one API. Both are built from the same visual language, and
neither holds business rules the backend does not also enforce.

## The mobile app — `app/mobile`

Expo SDK 58 / React Native 0.88, TypeScript, React Navigation. Both roles sign
in here; the app decides what to show from the account, never from where the
user came from.

[`app/mobile/README.md`](../../app/mobile/README.md) is the working reference —
the tab structure, the full screen inventory, how sign-in works, and the
reasoning behind the look. What follows is only what someone reading the
architecture needs.

### Getting around

A bottom tab dock with a stack over it. The tabs mounted depend on the role:

| Site owner | Collector |
| --- | --- |
| Home · Collections · Sites · Account | Find work · My route · Account |

Each tab keeps its own scroll position, filters and part-filled forms.
Screens that want the whole screen — a form, a map you drive by, the QR code —
are pushed over the tabs and hide the dock.

`src/navState.ts` saves the navigation state and restores it on the next
start. This matters most on Expo Web, where a refresh tears the app down and
would otherwise drop the user at the first screen. Only the position is
saved — never anything typed — and it is cleared on sign-out so the next person
to pick up the phone does not land inside someone else's account.

### Where the API is

`resolveBaseUrl()` in `src/api.ts` tries, in order:

1. `EXPO_PUBLIC_API_URL`, if set.
2. On web, the host the page itself came from. Open the Metro link on a phone
   and the page is served from the computer's LAN address, so the API is at
   that same host. Falling back to `localhost` here would be wrong: on a
   phone, `localhost` is the phone.
3. Metro's `hostUri`, on native.
4. `10.0.2.2` on the Android emulator, `localhost` elsewhere.

A phone on the same Wi-Fi also needs the computer's firewall to allow the
backend port, and the backend's dev CORS regex to accept the private address —
it does, for `10.x`, `192.168.x` and `172.16–31.x`.

### The live board

`src/useLiveBoard.ts` holds one WebSocket per screen. Filters live in a ref,
so changing one never drops the socket; a closed socket retries with a
widening backoff from 1 s to 15 s, and the screen says "Reconnecting in *n*s"
rather than going quiet. Only `type: "snapshot"` messages are acted on.

`src/useWhere.ts` wraps `expo-location`: one fix, then a watch at balanced
accuracy, 15 s / 50 m. The board is built around distance, so without a
position the screen says so instead of quietly listing everything or
pretending the collector is in the city centre.

### Maps

`react-native-maps` on a device, Leaflet and OpenStreetMap on the web, chosen
by the `.web.tsx` file extension. Both variants take the same props, and both
let the screen that places them decide size and shape. On the web they watch
their own box with a `ResizeObserver` and call `invalidateSize`, because
Leaflet only paints tiles for the size it believes it has.

### Storage

`expo-secure-store` on a device — keychain or keystore — and `localStorage` on
the web, where SecureStore has no implementation. Expo Web is for previewing
screens during development, not for shipping.

## The web console — `app/website`

React 19 + Vite + TypeScript, built to static files and served by nginx in the
`web` container. React Router, no state library, no component framework.

```
src/session.tsx   holds the admin token
src/api.ts        typed fetch wrappers
src/pages/        OverviewPage · RequestsPage · RequestDetailPage
src/components/   QatraLogo
```

One job: a supervisor reviews accounts waiting to be enabled. The list filters
by status, role, name or phone and whether the account is active, sorts by
three fields, and pages through the results — all server-side, so the browser
never holds the whole table. Opening a row shows the applicant in full, where
the account is enabled or refused with a reason.

Every request carries `X-Admin-Token`. There is no supervisor sign-in yet
(`A-10`); the token is typed once and kept for the session.

> The console still uses the older visual treatment — a yellow page with heavy
> ink borders — from before the mobile app moved to paint-on-plates. Bringing
> it across is outstanding work.

## The shared visual language

Defined in `app/mobile/src/theme.ts` and `app/mobile/src/components/ui.tsx`,
and explained under "The look" in
[`app/mobile/README.md`](../../app/mobile/README.md).

The brand is foreground `#0D0E11` and background `#FFD600`, with Roboto for
English and Noto Sans Arabic reserved for when Arabic lands.

The rule that shapes everything: **yellow is paint, not page, and never text.**
A whole screen of `#FFD600` leaves nothing to mark the thing worth tapping and
no way to show depth. So the page is a quiet grey, content sits on white
plates, and the yellow is spent on the band behind a title, the primary
action, and fill levels.

Two screens break it deliberately, and only two: the welcome screen is a full
sheet of yellow, and the QR code sits on the one black plate in the app,
because it is the one thing held up to another person's phone in a busy
kitchen.

Meaning colours — `urgent #B3261E`, `wait #8A4600`, `done #1D6A3A` — always
come with a word and a shape. Colour alone never carries information: a van cab
in daylight is the worst place to tell one hue from another.

The main action of a screen is pinned to a sheet at the bottom, inside the
thumb's reach, where it never scrolls away.
