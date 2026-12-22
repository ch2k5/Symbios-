# 05 — User Flows

Screen codes (M, G, C, W) are defined in [07](07_screen_inventory.md). In the diagrams, rounded shapes are start or end points and diamonds are decisions.

## 1. Entry points

| User | Entry point | First screen |
|---|---|---|
| Site owner | App icon, first time | M-01 → M-02 |
| Site owner | App icon, signed in | G-02 |
| Site owner | Notification | G-04, G-06 or G-09 |
| Collector | App icon, signed in | C-01 |
| Collector | Notification | C-01 |
| Government user | Web address | W-01 → W-03 |
| Government user | Password reset email | W-02 |

## 2. How the main flows connect

```mermaid
flowchart LR
    UF01[UF-01<br/>Register site] --> UF03[UF-03<br/>Request]
    UF04[UF-04<br/>Update stock] --> UF12[UF-12<br/>Review forecast]
    UF03 --> UF09[UF-09<br/>Plan and publish]
    UF12 --> UF09
    UF09 --> UF05[UF-05<br/>Answer suggestion]
    UF05 --> UF09
    UF09 --> UF06[UF-06<br/>Run route]
    UF06 --> UF07[UF-07<br/>Record stop]
    UF07 --> UF08[UF-08<br/>Drop-off]
    UF07 --> UF14[UF-14<br/>Confirm receipt]
    UF08 --> UF11[UF-11<br/>Review records]
    UF14 --> UF11
    UF06 --> UF10[UF-10<br/>Replan]
    UF10 --> UF06
```

---

## UF-01 — Site owner onboarding

**Stories:** US-G-01, US-G-02, US-G-03, US-G-17 · **Use case:** UC-01

```mermaid
flowchart TD
    A([Open app]) --> B[M-02 Choose language]
    B --> C[M-03 Enter phone number]
    C --> D{Valid number?}
    D -- No --> C1[Show format help] --> C
    D -- Yes --> E[M-04 Enter code]
    E --> F{Code correct?}
    F -- No --> F1{Attempts left?}
    F1 -- Yes --> E
    F1 -- No --> F2[Wait, then resend<br/>or open M-07 Help] --> E
    F -- Yes --> G{Account has a site?}
    G -- Yes --> H([G-02 Home])
    G -- No --> I[G-01 Site details]
    I --> J{Location allowed?}
    J -- Yes --> K[Check the pin]
    J -- No --> L[Place the pin by hand]
    K --> M[Waste types, capacity,<br/>level, hours]
    L --> M
    M --> N[Review and save]
    N --> O{Saved?}
    O -- No --> P[Keep details, offer retry] --> N
    O -- Yes --> Q([G-02 Home<br/>Awaiting verification])
```

**Recovery:** if the app closes, it reopens at the last completed step.

---

## UF-02 — Sign in

**Stories:** US-C-01, US-G-16, US-A-03

```mermaid
flowchart TD
    A([Open product]) --> B{Which product?}
    B -- Mobile --> C[M-03 Phone, M-04 Code]
    B -- Web --> D[W-01 Email and password]
    C --> E{Account known?}
    E -- No --> F[Continue as a new site owner<br/>UF-01]
    E -- Suspended --> G([Neutral message<br/>and contact])
    E -- Site owner --> H([G-02 Home])
    E -- Collector --> I([C-01 Today's route])
    D --> J{Correct?}
    J -- No --> K[Generic error] --> D
    J -- Forgotten --> L[W-02 Reset by email] --> D
    J -- Suspended --> G
    J -- Yes --> M([W-03 Overview])
    C -. Lost number .-> N[M-07 Help]
    H --> O[M-06 Settings: sign out]
    I --> O
    M --> P[W-22 My account: sign out]
    O --> Q{Unsent records?}
    Q -- Yes --> R[Warning] --> S
    Q -- No --> S([Signed out])
    P --> S
```

Collectors do not choose their role. The app recognises the number created by the administrator. A collector whose number is not recognised must contact the administrator, so M-03 states this.

---

## UF-03 — Request a collection

**Stories:** US-G-04, US-G-05, US-G-06, US-G-10, US-G-17 · **Use case:** UC-02

```mermaid
flowchart TD
    A([G-02 Home or reminder]) --> A1[Used oil or oily water<br/>preselected if only one]
    A1 --> B{Open request<br/>for this type?}
    B -- Yes --> C([G-04 Existing request])
    B -- No --> D[G-03 Check volume]
    D --> E{Volume valid?}
    E -- Zero --> D
    E -- Above capacity --> F[Confirm or correct] --> G
    E -- Yes --> G[Optional: mixing, photo, note]
    G --> H[Send]
    H --> I{Connection?}
    I -- No --> J[Saved: Not sent yet] --> K[Sent automatically later] --> L
    I -- Yes --> L([G-04 Submitted])
    L --> M[Planned: date shown]
    M --> N[On the way: notification]
    N --> O{Result}
    O -- Collected --> P([G-06 Receipt])
    O -- Missed --> Q[Reason shown,<br/>back to waiting list] --> L
    O -- Refused or no oil --> R([Closed: Not collected])
```

---

## UF-04 — Update stock or site details

**Stories:** US-G-08, US-G-09, US-G-14 · **Use case:** UC-03

```mermaid
flowchart TD
    A([G-02 Home]) --> B{What changed?}
    B -- Activity --> C[G-07 Oil changes or litres]
    B -- Oil level --> D[G-07 Correct level]
    B -- Site details --> E[G-08 My site]
    C --> F{Above capacity?}
    D --> F
    F -- Yes --> G[Correct it or<br/>update capacity] --> F
    F -- No --> H[Save, new estimate]
    H --> I{Near capacity and<br/>no open request?}
    I -- Yes --> J[Propose a request, UF-03]
    I -- No --> K([G-02 Home])
    E --> L[Save]
    L --> M{Request planned and<br/>position changed?}
    M -- Yes --> N[Alert supervisor] --> K
    M -- No --> K
```

---

## UF-05 — Answer a suggested pickup

**Stories:** US-G-11 · **Use case:** UC-04

```mermaid
flowchart TD
    A([Notification]) --> B{Still valid?}
    B -- No --> C([Suggestion expired])
    B -- Yes --> D[G-09 Day and litres]
    D --> E{Answer}
    E -- Accept --> F[Request created] --> G([G-04 Planned])
    E -- Change volume --> F
    E -- Decline --> H[Optional reason] --> I([Supervisor informed])
    E -- No answer --> J([Stop stays<br/>Not confirmed])
```

---

## UF-06 — Run a route

**Stories:** US-C-02, US-C-03, US-C-04, US-C-07, US-C-08, US-C-11, US-C-12, US-C-14 · **Use case:** UC-05

```mermaid
flowchart TD
    A([C-01 Today's route]) --> B{Route assigned?}
    B -- No --> C([No route today])
    B -- Yes --> D[Start route]
    D --> E[C-02 Next stop]
    E --> F[Mark On the way]
    F --> G[Open navigation]
    G --> H[Arrive, UF-07]
    H --> I{Route changed?}
    I -- Yes --> J[Read and acknowledge] --> K
    I -- No --> K{Truck nearly full?}
    K -- Yes --> L[C-05 Drop-off, UF-08] --> M
    K -- No --> M{Stops left?}
    M -- Yes --> E
    M -- No --> N{Oil still in truck?}
    N -- Yes --> O[C-05 Drop-off, UF-08] --> P
    N -- No --> P[C-06 Summary]
    P --> Q{Unsent records?}
    Q -- Yes --> R[C-09 Send when online] --> S
    Q -- No --> S([Route completed])
    E -. Problem .-> T[C-08 Report] --> U[UF-10 Replan]
```

**Offline:** every step works without a connection except receiving route changes. The collector can finish the route and send records later. A completed route appears in C-07.

---

## UF-07 — Record a stop

**Stories:** US-C-05, US-C-06, US-C-09, US-C-13, US-C-15 · **Use case:** UC-06

```mermaid
flowchart TD
    A([Arrived, C-02]) --> A1{Expected waste type?}
    A1 -- No --> A2[Do not load<br/>Wrong waste type] --> F
    A1 -- Yes --> B{Liquid collected?}
    B -- No --> C[C-04 Choose reason]
    C --> D{Refused?}
    D -- Yes --> E[Observation and photo] --> F
    D -- No --> F([Saved: Not collected])
    B -- Yes --> B1[C-03 Quick checks, can be skipped]
    B1 --> G[C-03 Enter litres]
    G --> H{Fits in truck?}
    H -- No --> I[Correct it, or<br/>drop off first] --> G
    H -- Yes --> J{Far from plan?}
    J -- Yes --> K[Confirm value] --> L
    J -- No --> L[Container emptied?<br/>Observation]
    L --> M[Save on phone]
    M --> N{Connection?}
    N -- No --> O[Waiting to send] --> P
    N -- Yes --> P([Receipt created,<br/>quality estimate updated])
    P -. Likely mixed .-> V[Supervisor informed]
    P -. Mistake .-> Q{Dropped off already?}
    Q -- No --> R[Correct with reason] --> P
    Q -- Yes --> S([Contact supervisor, UF-11])
```

---

## UF-08 — Drop off oil

**Stories:** US-C-10 · **Use case:** UC-07

```mermaid
flowchart TD
    A([C-05 My load]) --> B[Choose facility]
    B --> C[Check collections and total]
    C --> D[Enter litres delivered]
    D --> E{All delivered?}
    E -- No --> F[Mark partial,<br/>rest stays in truck] --> G
    E -- Yes --> G{Unexplained difference<br/>above tolerance?}
    G -- Yes --> H[Confirm and comment] --> I[Alert supervisor] --> J
    G -- No --> J([Drop-off saved])
```

---

## UF-09 — Plan and publish routes

**Stories:** US-S-02, US-S-03, US-S-04, US-S-05, US-S-08, US-S-12, US-D-04 · **Use case:** UC-08

```mermaid
flowchart TD
    A([W-08 Route planning]) --> B[Choose a day, up to 7 days ahead,<br/>and one waste type]
    B --> C[Review requests W-10<br/>and forecast W-07]
    C --> D[Choose depot, collectors, vehicles]
    D --> E[Generate]
    E --> F{Result?}
    F -- Fails or too slow --> G{Retry?}
    G -- Yes --> E
    G -- No --> H[Build manually in W-09]
    F -- No feasible route --> I[Cause shown] --> D
    F -- Proposed --> J[W-09 Stops, reasons,<br/>sites left out, comparison]
    J --> K{Change it?}
    K -- Yes --> L[Edit, totals updated] --> M
    K -- No --> M{Publish now?}
    H --> M
    M -- No --> N([Draft or forecast preview])
    M -- Yes --> O{Checks pass?}
    O -- No --> P[Capacity, double booking<br/>or newer version] --> L
    O -- Yes --> Q[Confirm]
    Q --> R([Collectors and owners notified])
```

---

## UF-10 — Follow the day and replan

**Stories:** US-S-06, US-S-07, US-C-11 · **Use case:** UC-09

```mermaid
flowchart TD
    A([Alert, or W-08 today]) --> B[W-09 Route progress]
    B --> C{Action needed?}
    C -- No --> D([Continue])
    C -- Yes --> E{Choice}
    E -- Recalculate --> F[New order for remaining stops]
    E -- Other collector --> G[Reassign stops]
    E -- Another day --> H[Return to waiting list]
    F --> I[Compare old and new]
    G --> I
    H --> I
    I --> J{Publish?}
    J -- No --> B
    J -- Yes --> K{Collector has seen it?}
    K -- Yes --> L([Plan updated])
    K -- Not yet --> M[Not seen yet, call] --> K
```

---

## UF-11 — Review records and resolve alerts

**Stories:** US-D-01, US-D-02, US-D-03, US-D-05, US-S-10, US-S-11, US-S-12, US-D-10 · **Use cases:** UC-10, UC-11

```mermaid
flowchart TD
    A([W-03 Overview]) --> B{Goal}
    B -- Find records --> C[W-05 Log or W-04 Map]
    C --> D{Results?}
    D -- No --> E[Show and clear filters] --> C
    D -- Yes --> F[W-06 Collection details]
    F --> G[W-12 Site or W-14 Collector]
    C --> H[W-18 Export]
    H --> H1{Export worked?}
    H1 -- No --> H2[Retry or shorter period] --> H
    H1 -- Yes --> H3([File ready])
    B -- Handle alert --> I[W-17 Alerts]
    I --> J[Compare figures and history]
    J --> K{Role allows changes?}
    K -- No --> L([Read only])
    K -- Yes --> M{Decision}
    M -- Correct --> N[New value and reason] --> P
    M -- Keep --> O[Comment] --> P([Resolved, people informed])
    M -- Need information --> Q([Stays open])
```

---

## UF-12 — Review forecast and performance

**Stories:** US-S-01, US-S-03, US-D-06, US-D-07, US-D-08, US-D-09 · **Use cases:** UC-08, UC-10

```mermaid
flowchart TD
    A([W-07 Forecast]) --> B[Choose day and area]
    B --> C{Enough data?}
    C -- No --> D[Low-confidence message] --> E
    C -- Yes --> E[Litres, readiness, confidence]
    E --> F{Next step}
    F -- Inspect a site --> G[W-12 Site details]
    F -- Plan --> H([W-08, UF-09])
    F -- Check accuracy --> I[Forecast and actual]
    J([W-18 Reports]) --> K[Savings, inactive sites,<br/>collector results]
    K --> L([Assumptions shown])
```

---

## UF-13 — Manage people, places and settings

**Stories:** US-A-01, US-A-02, US-A-03, US-A-04, US-A-05, US-S-09 · **Use case:** UC-12

```mermaid
flowchart TD
    A([W-11, W-13, W-15,<br/>W-16, W-19 or W-20]) --> B{Action}
    B -- Add or edit --> C[Fill in form]
    C --> D{Valid and unique?}
    D -- No --> E[Error next to the field] --> C
    D -- Yes --> F[Save]
    B -- Deactivate --> G{Used by a published route?}
    G -- Yes --> H[Explain, reassign first] --> A
    G -- No --> F
    B -- Verify site --> I{Decision}
    I -- Verify --> F
    I -- Reject --> J[Reason required] --> F
    F --> K([Saved and logged in W-21])
```

---

## UF-14 — Confirm or dispute a receipt

**Stories:** US-G-12, US-G-13 · **Use case:** UC-06

```mermaid
flowchart TD
    A([Notification or G-05 History]) --> B[G-06 Receipt]
    B --> C{Within 48 hours?}
    C -- No --> D([No response, read only])
    C -- Yes --> E{Litres correct?}
    E -- Yes --> F([Confirmed])
    E -- No --> G[Own figure and comment] --> H([Disputed, UF-11])
```

---

## UF-15 — Change or cancel a request

**Stories:** US-G-07, US-G-15 · **Use case:** UC-02

```mermaid
flowchart TD
    A([G-02 Home or M-05 Notifications]) --> B[G-04 Request]
    B --> C{Collector on the way?}
    C -- Yes --> D([Changes closed, call contact])
    C -- No --> E{Action}
    E -- Edit --> F[G-03 with current values] --> G
    E -- Cancel --> H[Confirm] --> G
    G{Already planned?}
    G -- Yes --> I[Alert supervisor] --> J([Updated])
    G -- No --> J
```

## 3. Rules shared by all flows

| Situation | Behaviour |
|---|---|
| Connection lost on mobile | Keep the data, show "Not sent yet", send automatically |
| Connection lost on web | Keep form content, show a message, allow retry |
| Session expired | Sign in again and return to the same place |
| Two people edit the same item | Show the newer version before saving; never overwrite silently |
| Permission refused by the phone | Explain the effect and offer a manual way |
| Action that affects other people | Say who will be informed before confirming |
