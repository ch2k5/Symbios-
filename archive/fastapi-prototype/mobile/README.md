# Qatra — mobile

React Native (Expo) app for site owners and collectors.

## Getting around

The app is a bottom tab dock with a stack over it. The tabs you see depend on
the role of the account signed in:

| Site owner | Collector |
| --- | --- |
| Home — how much oil is waiting, and whether anyone is coming | Find work — the live board of open collections |
| Collections — every request, open ones first | My route — the collections already accepted |
| Sites — the places a collector drives to | |
| Account | Account |

Each tab keeps its own scroll position, filters and part-filled forms while
you are in another one. Screens that want the whole screen — a form, a map you
drive by, the QR code held up to a collector — are pushed over the tabs from
`AppStack` in `App.tsx`, and hide the dock while they are open.

**Where you were is kept across a reload.** `src/navState.ts` saves the
navigation state and hands it back on the next start, which matters most on
Expo Web, where a refresh tears the app down and used to drop you back at the
first screen. Only the position is saved — never anything typed into a field —
and it is thrown away on sign-out so the next person to pick up the phone does
not land inside someone else's account.

## The look

Tokens live in `src/theme.ts`; every shared piece of the interface is in
`src/components/ui.tsx`.

One rule shapes the rest: **yellow is paint, not page, and never text.** A
whole screen of `#FFD600` leaves nothing to mark the thing worth tapping and
no way to show depth. So the page is a quiet grey, content sits on white
plates, and the brand yellow is spent in three places only — the band behind
the title, the main action, and how full something is.

Two screens break that on purpose, and they are the only two: the welcome
screen is a full sheet of yellow, because arriving should feel like arriving;
and the QR code sits on the one black plate in the app, because it is the one
thing held up to another person's phone in a busy kitchen.

Meaning colours (`urgent`, `wait`, `done`) always come with a word and a
shape. Colour alone never carries information — a van cab in daylight is the
worst place to tell one hue from another.

The main action of a screen goes in `Screen`'s `action` prop, which pins it to
a sheet at the bottom, inside the thumb's reach, where it never scrolls away.

## Screens

| Screen | File | Notes |
| --- | --- | --- |
| M-01 Splash | `App.tsx` | Restores the saved session, then routes |
| Welcome | `src/screens/WelcomeScreen.tsx` | Sign in / create an account |
| M-03 Phone (sign in) | `src/screens/LoginScreen.tsx` | |
| M-03 Phone (sign up) | `src/screens/SignupScreen.tsx` | Role, names, phone, plate |
| M-04 Code | `src/screens/CodeScreen.tsx` | 6 digits, resend countdown |
| Under review | `src/screens/PendingReviewScreen.tsx` | Shown while `is_active` is false |
| Not accepted | `src/screens/RejectedScreen.tsx` | Review ended in a rejection |
| G-02 Home | `src/screens/HomeScreen.tsx` | Litres waiting, and who is coming |
| G-03 Collections | `src/screens/CommissionsScreen.tsx` | Open requests, then finished |
| G-04 Sites | `src/screens/LocationsScreen.tsx` | |
| G-05 Site form | `src/screens/LocationFormScreen.tsx` | Map picker; removing a site lives here |
| G-06 Request form | `src/screens/CommissionFormScreen.tsx` | Volume as a figure, with usual amounts |
| G-07 Request detail | `src/screens/CommissionDetailScreen.tsx` | The ephemeral QR code |
| C-01 Find work | `src/screens/AvailableWorkScreen.tsx` | Live board, distance and volume filters |
| C-02 Collection | `src/screens/JobDetailScreen.tsx` | Site map, then accept |
| C-03 On your way | `src/screens/DriveScreen.tsx` | Drawn route, hands off to the phone's maps |
| C-04 My route | `src/screens/MyRouteScreen.tsx` | Accepted collections |
| Account | `src/screens/AccountScreen.tsx` | Who you are, and signing out |

`M-02 Language` and `M-07 Help` are not built yet; the app is English-only for
now, so Noto Sans Arabic is not loaded.

## How sign-in works

There is no password. The user enters a phone number, the API sends a 6-digit
code, and the code is exchanged for a bearer token (FR-ACC-01, US-G-01). The
token lives in the keychain / keystore via `expo-secure-store`
(`src/storage.ts` falls back to `localStorage` on Expo Web).

A new account is created with `is_active = false`. The navigator picks the
stack from the account, not from where the user came from:

```
is_active              -> Tabs
review_status rejected -> Not accepted
otherwise              -> Under review
```

## Running it

```powershell
cd app/mobile; npm install
```

```powershell
npm start
```

Then press `a` for an Android emulator, `i` for an iOS simulator, or scan the
QR code with Expo Go.

### Reaching the API

`src/api.ts` resolves the base URL in this order:

1. `EXPO_PUBLIC_API_URL`, if set.
2. **The machine running Metro**, on port 8000. Expo tells the app which host
   served the bundle, and that is the same machine running `docker compose`.
   This is what makes a physical phone work with no configuration.
3. A platform guess for the simulators: `10.0.2.2` on Android, `localhost`
   otherwise.

`10.0.2.2` only means something inside an Android **emulator**, and `localhost`
on a phone is the phone itself — which is why step 2 exists.

On a physical device, Windows Firewall must also allow inbound TCP 8000:

```powershell
New-NetFirewallRule -DisplayName "Qatra dev API 8000" -Direction Inbound -Protocol TCP -LocalPort 8000 -Profile Private -Action Allow
```

The Welcome screen prints the resolved address in development, and connection
errors name it too.

To preview the screens in a desktop browser:

```powershell
npx expo start --web --port 19006
```

Port 19006 is already in the backend's `CORS_ORIGINS`.

## Validation

`src/phone.ts` mirrors `backend/app/phone.py`: `05`, `06` or `07` plus eight
digits, with `+213` / `00213` accepted and normalised. The field formats as you
type (`07 12 34 56 78`) and stores `0712345678`.

Names accept any script (Arabic included), spaces, apostrophes and hyphens —
no digits. Collector licence plates follow the Algerian `NNNNN NNN NN` pattern.

The client checks first so there is no round trip for obvious mistakes; the API
checks again and its per-field errors are mapped back onto the same fields.
