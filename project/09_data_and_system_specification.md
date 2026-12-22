# 09 — Data and System Interaction Specification

> **Nothing in this document has been built.** It describes the information the system must handle and what it must be able to do. It intentionally contains no API addresses.

| Label | Meaning |
|---|---|
| **Confirmed need** | Required by the brief |
| **Proposed** | Suggested in the brief or here, not yet decided |
| **Open** | No decision |

## 1. Technical status

What is built and tested is tracked in `IMPLEMENTATION_PLAN.md`.

| Part | Suggestion | Status |
|---|---|---|
| Backend | Django REST Framework | **Built** |
| Database | PostgreSQL | SQLite in the demo. PostgreSQL by configuration, not tested |
| Forecast | Scikit-learn; simple calculation first, regression when enough history exists | **Built.** The averages are used: the regression did not perform better on demo data |
| Quality estimate | Scoring rules first; trained model after laboratory results exist | **Built** with rules (DEC-02). The trained model waits for laboratory results |
| Route optimisation | Google OR-Tools | **Built** |
| Web dashboard | React | **Built** |
| Maps | Leaflet and OpenStreetMap | **Built.** Public map images are for the demo only |
| Mobile app technology | — | **Built** as a phone-width web app that works offline. A store app is still open |
| Road distance service | — | Demo distances were calculated once with the public OSRM service. A production service is **open** |
| SMS, push notifications, hosting, photo storage | — | **Open** |

For a hackathon, distances can be calculated once in advance for the fixed set of demo sites.

## 2. Data entities

```mermaid
erDiagram
    USER ||--o| SITE : owns
    USER ||--o| COLLECTOR : is
    SITE ||--o{ STOCK_ENTRY : has
    SITE ||--o{ REQUEST : makes
    SITE ||--o{ FORECAST : has
    ROUTE }o--|| COLLECTOR : assigned_to
    ROUTE }o--|| VEHICLE : uses
    ROUTE }o--|| FACILITY : starts_at
    ROUTE ||--|{ STOP : contains
    STOP }o--|| SITE : visits
    STOP }o--o| REQUEST : serves
    STOP ||--o| COLLECTION : results_in
    REQUEST ||--o{ QUALITY_ESTIMATE : has
    COLLECTION ||--o{ QUALITY_ESTIMATE : has
    COLLECTION ||--o{ CORRECTION : has
    COLLECTION ||--o| CONFIRMATION : receives
    DROP_OFF ||--|{ DROP_OFF_LINE : lists
    COLLECTION ||--o{ DROP_OFF_LINE : delivered_in
    DROP_OFF }o--|| FACILITY : at
    ROUTE ||--o{ DROP_OFF : includes
    ALERT }o--o| COLLECTION : concerns
    ALERT }o--o| ROUTE : concerns
    ALERT }o--o| SITE : concerns
```

| Entity | Main information | Created by | Changed by |
|---|---|---|---|
| User | Name, phone or email, role, language, status | Owner or administrator | Self, administrator |
| Site | Name, type, position, commune, wilaya, contact, waste types with capacity for each, hours, litres per service, status | Site owner | Site owner; supervisor for status |
| Collector | User, availability | Administrator | Administrator |
| Vehicle | Registration, usable capacity, fuel use, status | Administrator | Administrator |
| Facility | Name, use, waste types accepted, position, hours, status | Administrator | Administrator |
| Stock entry | Waste type, entry type (activity, level correction, collection), value, time | Site owner or system | Undo of the last entry only |
| Request | Waste type, volume, declared mixing, note, photo, origin, status, dates | Site owner | Site owner, system |
| Quality estimate | Level, reasons, information used, method version, time | System | Never; a new one is added |
| Forecast | Site, waste type, day, litres, confidence, basis, calculation time | System | Never; replaced by a newer one |
| Route | Day, waste type, collector, vehicle, depot, status, totals, baseline totals, version | System or supervisor | Supervisor, administrator |
| Stop | Order, site, planned litres, reason, confirmed or not, status, missed reason | System or supervisor | Supervisor, collector for results |
| Collection | Reference, waste type, quality checks, litres, emptied or litres left, event time, received time, position, observations, photo | Collector | Through a correction only |
| Correction | Old value, new value, reason, author, time | Collector or supervisor | Never |
| Confirmation | Answer, owner's figure, comment, time | Site owner | Supervisor, to resolve |
| Drop-off | Facility, litres, full or partial, comment, time | Collector | Supervisor, through a correction |
| Drop-off line | Collection, litres delivered from it | System | Recalculated with the drop-off |
| Alert | Type, item, status, comments | System or collector | Supervisor, administrator |
| Audit entry | Person, action, old and new values, time | System | Never |

A collection may be delivered in more than one drop-off when a drop-off is partial, which is why the drop-off line exists. In that case the litres are shared in proportion, because oil from different sites is already mixed in the truck.

### Sources and ownership

| Data | Source | Type | Trust |
|---|---|---|---|
| Site profile | Site owner | Declared | Medium until verified |
| Activity and level | Site owner | Declared | Medium |
| Forecast, readiness | System | Estimated | Shown with confidence |
| Quality checks | Collector | Observed | Medium; depends on training |
| Quality estimate | System | Estimated | Low to medium; never a test result |
| Collected litres | Collector | Measured or read | High, depends on method (A-08) |
| Delivered litres | Collector | Measured or read | High; not independently confirmed in the MVP |
| Savings and benefits | System | Calculated from assumptions | Always shown with assumptions |

Who legally owns the data is open (OQ-02, OQ-13).

## 3. Inputs and validation

| Form (screen) | Field | Required | Rule |
|---|---|---|---|
| Phone (M-03) | Mobile number | Yes | Algerian mobile: 05, 06 or 07 and 8 more digits; +213 format accepted |
| Code (M-04) | One-time code | Yes | Expires; limited attempts |
| Site (G-01, G-08) | Name | Yes | 2–80 characters, Arabic or Latin |
| | Type | Yes | From the list; "Other" needs a description |
| | Position | Yes | Inside the service area; warning if it does not match the commune |
| | Commune | Yes | From the official list |
| | Waste types | Yes | At least one |
| | Capacity | Yes, per waste type | Above 0 L; confirmation if unusually large |
| | Current level | Yes | 0 to capacity |
| | Opening days and hours | Yes | At least one day; closing after opening |
| | Contact phone | Yes | Account number by default |
| Request (G-03) | Waste type | Yes | One the site produces; no open request for the same type |
| | Volume | Yes | Above 0 L; confirmation above capacity |
| | Mixing | No | "Not mixed" and "I don't know" cannot be combined with other choices |
| | Note | No | Up to 300 characters |
| | Photo | No | Compressed before sending |
| Activity (G-07) | Oil changes or litres | One of them | Whole number of changes; litres above 0 |
| | Corrected level | If chosen | 0 to capacity |
| Suggestion (G-09) | Answer | Yes | Accept or decline before the route starts |
| Collection (C-03) | Waste type | Yes | Same as the route |
| | Quality checks | No | "Not checked" by default |
| | Litres | Yes | Above 0; within remaining capacity; confirmation if more than 50% from plan |
| | Emptied | Yes | If no, litres left may be entered |
| Not collected (C-04) | Reason | Yes | Comment required for "other" |
| Drop-off (C-05) | Facility | Yes | Active delivery facility |
| | Facility and load | Yes | Facility accepts the waste type |
| | Litres delivered | Yes | Above 0; comment if the difference is above tolerance |
| Problem (C-08) | Type | Yes | Comment required for "other" |
| Correction (C-03, W-06) | New value and reason | Yes | Different from the current value |
| Dispute (G-06) | Own figure | Yes | 0 or more; comment optional |
| Route (W-08) | Day, waste type, depot, collectors, vehicles | Yes | Today to 7 days ahead; available and not already assigned |
| Collector (W-13) | Name, phone | Yes | Phone not already used |
| Vehicle (W-15) | Registration, capacity | Yes | Unique registration; capacity above 0 |
| Facility (W-16) | Name, use, position | Yes | At least one use |
| User (W-19) | Name, email, role | Yes | Email not already used |
| Settings (W-20) | Threshold | Yes | Within the allowed range |

Validation happens in the app for quick help and again on the server for safety.

## 4. Information shown on each screen

| Screen | Displays | Depends on |
|---|---|---|
| G-02 | Stock estimate, request status, suggestion | Site, stock entries, request, stop |
| G-04 | Status, date, reason | Request, stop, route |
| G-05, G-06 | Collections and receipts | Collection, correction, confirmation |
| C-01, C-02 | Route, stops, site details | Route, stop, site, request, vehicle |
| C-05 | Load on board | Collections minus drop-off lines |
| C-06, C-07 | Totals | Route, stop, collection, drop-off |
| W-03 | Totals and trends, trucks at work, road avoided, next action | Collection, request, forecast, route, stop, vehicle, alert |
| W-04 | Map items | Site, forecast, collection, route, facility |
| W-05, W-06 | Collection records | Collection and everything linked to it |
| W-07 | Expected oil | Forecast, site, collection for accuracy |
| W-08, W-09 | Routes and reasons | Route, stop, forecast, request, vehicle, collector |
| W-10 | Requests | Request, site |
| W-11, W-12 | Sites | Site, stock entries, forecast, request, collection |
| W-13, W-14 | Collectors | Collector, route, collection |
| W-17 | Alerts | Alert and linked item |
| W-18 | Results | Collection, route, forecast, settings |

The remaining screens show only account, form or management data.

## 5. System interactions

These are capabilities, not API definitions.

| Capability | Used by | Direction | Works offline |
|---|---|---|---|
| Verify phone and open a session | M-03, M-04 | Two-way | No |
| Sign in with email, reset password | W-01, W-02 | Two-way | — |
| Create and update a site | G-01, G-08 | Send | Kept until sent |
| Send, edit or cancel a request | G-03, G-04 | Send | Kept until sent |
| Record activity or level | G-07 | Send | Kept until sent |
| Read own site, requests, receipts | G-02, G-04, G-05, G-06 | Receive | Last loaded data |
| Answer a suggestion; confirm or dispute | G-09, G-06 | Send | No, because time limits apply |
| Read the assigned route | C-01, C-02 | Receive | Yes, after first load |
| Send stop results, corrections and drop-offs | C-03, C-04, C-05 | Send | Yes |
| Report a problem | C-08 | Send | Kept, with advice to call |
| Read records, totals and forecasts | Most W screens | Receive | — |
| Generate or recalculate routes | W-08, W-09 | Request, then result | — |
| Save, publish or cancel a route | W-09 | Send | — |
| Export records | W-05, W-18 | Receive a file | — |
| Manage people, vehicles, facilities, settings | W-13, W-15, W-16, W-19, W-20 | Two-way | — |

### External services

| Service | Purpose | If it fails |
|---|---|---|
| Map tiles | Background maps | Lists and addresses still work |
| Road distances | Route calculation | Use stored distances if available, otherwise plan manually |
| SMS | Sign-in codes | Resend, then contact support; open sessions are not affected |
| Push notifications | Status messages | Status is still correct in the app |
| Phone navigation app | Directions | Copy the address |

No government, Naftal or facility system is assumed to be connected.

## 6. Processing

### Stock estimate (BR-05, BR-06)

```text
Estimated stock = last known level
                + oil declared since then, or expected if nothing was declared
                − oil collected since then
```

Expected oil per day = expected services × litres per service (default 4 L). For oily water there is no default: the estimate uses declared litres and past collections (A-14). Each waste type is calculated separately.

A day with a declaration uses the declared value only. Declared and expected oil are never added for the same day.

### Forecast

| Stage | When | Method |
|---|---|---|
| 1 | New site | Declared activity, or a typical value for the site type |
| 2 | Some history | Average production between past collections, adjusted by day of week |
| 3 | Enough history | Trained regression model, used only if it performs better than stage 2 |

The typical values per site type **do not exist yet** and must come from interviews or a pilot. In the demo they are simulated.

**Confidence (proposed)**

| Level | Condition |
|---|---|
| High | At least 6 collections and a real data point in the last 14 days |
| Medium | At least 3 collections, or a level update in the last 7 days |
| Low | Anything else |

**Learning from collections:** when a container is emptied, the collected litres show how much was really produced since the previous emptying. When it is only partly emptied, the litres left are needed for the same calculation.

### Quality estimate (BR-20)

**Method for the MVP (proposed).** Rules are applied in this order, and the first match gives the level:

| Order | Condition | Level |
|---|---|---|
| 1 | A check finds a water layer or milky appearance, or the owner declares mixing | Likely mixed |
| 2 | Visible sediment, an unusual observation, or an earlier collection from the site was "Likely mixed" | To check |
| 3 | Checks were done and found nothing, and mixing was not declared | Likely good |
| 4 | Anything else, including "I don't know" with no checks | Not enough information |

- Before collection, only the declaration and history are known, so the best possible level is "To check" or "Not enough information". "Likely good" needs checks at the site.
- The reasons shown are the conditions that matched.
- These rules are a starting point and must be reviewed by a specialist (OQ-18).
- Mixed loads: once oil from several sites is in one truck, the load takes the lowest level among its collections.
- When laboratory results exist (FF-02), they are stored beside each estimate to measure how often it was right.

Oily water does not use these levels. Its record shows the litres of liquid and the observations.

### Route proposal

1. For one waste type, take sites that are Ready or Urgent on the chosen day, and all open requests.
2. Remove rejected and closed sites, and sites closed that day.
3. Use the requested volume when a request exists, otherwise the forecast.
4. Calculate routes within capacity and hours, ending at a facility that accepts the waste type.
5. Record the reason for each stop and for each site left out.
6. Calculate the baseline with the same sites, vehicle and capacity.
7. Save as draft for the supervisor.

Previews for later days assume that routes already published for earlier days are completed, so the same oil is not planned twice.

### Main calculated results

| Result | Calculation |
|---|---|
| Litres per km | Litres collected ÷ route distance |
| Distance saved | Baseline distance − optimised distance, for the same litres |
| Fuel saved (estimate) | Distance saved × vehicle fuel use |
| Forecast error | Average difference between forecast and collected litres, for emptied containers |
| Service rate | Requests collected within the target time ÷ all requests due |
| Volume difference | Collected litres − delivered litres, for the same load |

If the optimised route and the baseline collect different amounts, compare litres per km instead of distance. Actual driven distance is not measured, so reports show **planned** distance.

## 7. Roles and permissions

C = create · R = read · U = update · — = no access

| Data | Site owner | Collector | Supervisor | Decision-maker | Administrator |
|---|---|---|---|---|---|
| Own account | C R U | R U | R U | R U | R U |
| Other accounts | — | — | R (collectors) | — | C R U |
| Sites | C R U own | R on own route | R, U status | R | R, U status |
| Requests | C R U own | R on own route | R | R | R |
| Quality estimate | — | R on own route, C checks | R | R | R |
| Stock and forecast | C R own stock | R planned litres | R | R | R |
| Routes and stops | R own date and status | R own, U results | C R U | R | C R U |
| Collections | R own | C R U own | R, U by correction | R | R, U by correction |
| Confirmations | C R own | — | R, U to resolve | R | R, U to resolve |
| Drop-offs | — | C R own | R, U by correction | R | R, U by correction |
| Alerts | — | C by report | R U | R | R U |
| Vehicles, facilities | — | R when assigned | R | R in records | C R U |
| Settings, audit history | — | — | — | — | R U settings, R history |
| Exports | — | — | R | R | R |

- Site owners see a collector reference, not a full name or personal number (recommendation).
- Collectors see site contacts only for their current routes.
- Limiting supervisors to one geographic area is not in the MVP. It should be decided before use in several areas (OQ-02).

## 8. Authentication

| Users | Method | Status |
|---|---|---|
| Site owners, collectors | Phone and one-time code | Proposed (A-10) |
| Government users | Email and password | Proposed (A-10) |
| Second step for administrators | — | Recommended before real use |

- Mobile sessions stay open long enough for a full offline working day.
- A session that expires offline never deletes unsent records.
- Suspending an account ends its sessions. An offline phone is blocked at its next connection, and valid records made before the suspension are still accepted for review.

## 9. Interface states

### Loading

| Case | Behaviour |
|---|---|
| Screen data | Structure first, then content |
| Refresh | Old data stays visible with its time |
| Route generation | Current step and elapsed time; can be cancelled |
| Photo sending | In the background; the record is saved first |

### Empty

| Screen | Message idea | Next action |
|---|---|---|
| G-02 | "No collection planned" | Request a collection |
| G-05 | "Your receipts will appear here" | — |
| C-01 | "No route today" | See upcoming routes |
| C-05 | "No oil on board" | — |
| W-05 | "No collection matches these filters" | Clear filters |
| W-07 | "Not enough data for this area" | View sites |
| W-08 | "No route for this day" | Generate routes |
| W-17 | "No open alerts" | — |

### Success

| Action | Feedback |
|---|---|
| Request | "Request sent" and what happens next |
| Collection | "120 L saved" and the next stop |
| Saved offline | "Saved on this phone. Will be sent later" |
| Publishing | "Route sent" and who was informed |

### Errors and recovery

| Error | User sees | Recovery |
|---|---|---|
| No connection | Data is safe on the phone | Automatic retry |
| Invalid value | Message beside the field | Correct it |
| Newer version exists | What changed and who changed it | Review, then save again |
| Record refused by the server | Which record and why | Correct it or contact the supervisor |
| Route calculation failed | Cause if known | Retry or build manually |
| Forecast failed | Last valid forecast and its date | Automatic retry; planning still possible |
| No permission | Explanation | Return |
| Phone storage full | The record cannot be saved safely | Free space; photos are optional |

## 10. Offline synchronisation

1. Every record gets a unique identifier on the phone, so sending it twice creates only one record (NFR-08).
2. Records are sent in the order they were made.
3. The server keeps both the event time and the time received.
4. The collector's result for a stop takes priority over a plan change made while they were offline. The supervisor is told about the conflict.
5. If two results exist for one stop, the first is kept and the second creates an alert.
6. Capacity is calculated on the phone while offline and checked again by the server.

## 11. Privacy and security

| Topic | Rule |
|---|---|
| Data collected | Only what the features need |
| Collector position | Saved at start, stop results and drop-off. No continuous tracking |
| Photos | Containers and access only; ask users to avoid people; remove hidden photo data that is not needed |
| Export | Contains no personal phone numbers by default; each export is logged |
| Storage | Encrypted in transit and at rest; protected backups |
| On the phone | Only the current user's data; removed after sign-out once everything is sent |
| Information for users | Plain explanation of what is collected, why, and who sees it |
| Retention | Open (OQ-13) |
| Law | Compliance with Algerian Law 18-07 on personal data must be checked by a legal adviser (OQ-13) |
| Hosting location | May be restricted for public bodies; open (OQ-02) |
| Demo | Fictional people and businesses only; real map locations must not suggest a real business is involved |

## 12. Demo data

| Item | Needed |
|---|---|
| Sites | 30–50 in one city, mixed types and sizes |
| History | About 8–12 weeks of activity and collections per site, with irregular days |
| Vehicles and collectors | At least 1 of each; 2–3 make a better demonstration |
| Facilities | 1 depot and 1 delivery place |
| Quality | Simulated checks and declarations giving all four levels |
| Special cases | A car wash with oily water, a new site, a nearly full site, a small request, a site closed that day, a volume difference |

Keep the last two weeks of simulated history out of training and use them to test the forecast. Accuracy on simulated data proves only that the process works. **It says nothing about accuracy in real life**, and the pitch should say so.
