# 07 — Screen Inventory

This document defines what each screen is responsible for. It does not define layout.

**Release:** **Demo** = needed for the hackathon scenario · **MVP** = needed for a pilot · **MVP+** = supports only Should requirements · **Future** = later.

## 1. Summary

| ID | Screen | Users | Release |
|---|---|---|---|
| M-01 | Splash | Mobile users | MVP |
| M-02 | Language | Mobile users | MVP |
| M-03 | Phone number | Mobile users | MVP |
| M-04 | Code | Mobile users | MVP |
| M-05 | Notifications | Mobile users | MVP+ |
| M-06 | Settings | Mobile users | MVP |
| M-07 | Help and account recovery | Mobile users | MVP+ |
| G-01 | Site registration | Site owner | MVP |
| G-02 | Home | Site owner | Demo |
| G-03 | New or edit request | Site owner | Demo |
| G-04 | Request details | Site owner | Demo |
| G-05 | History | Site owner | MVP |
| G-06 | Receipt | Site owner | MVP |
| G-07 | Activity and level | Site owner | MVP |
| G-08 | My site | Site owner | MVP |
| G-09 | Suggested pickup | Site owner | MVP+ |
| C-01 | My route | Collector | Demo |
| C-02 | Stop details | Collector | Demo |
| C-03 | Record collection | Collector | Demo |
| C-04 | Not collected | Collector | MVP |
| C-05 | My load and drop-off | Collector | MVP |
| C-06 | Route summary | Collector | MVP+ |
| C-07 | My routes | Collector | MVP+ |
| C-08 | Report a problem | Collector | MVP+ |
| C-09 | Unsent records | Collector | MVP |
| C-10 | Open requests (first screen) | Collector | Demo |
| C-11 | Prepare a plan | Collector | Demo |
| W-01 | Sign in | Government | MVP |
| W-02 | Reset password | Government | MVP+ |
| W-03 | Overview | Government | Demo |
| W-04 | Map | Government | Demo |
| W-05 | Collections | Government | Demo |
| W-06 | Collection details | Government | MVP |
| W-07 | Forecast | Government | Demo |
| W-08 | Route planning | Supervisor, administrator; decision-maker reads | Demo |
| W-09 | Route details | Supervisor, administrator; decision-maker reads | Demo |
| W-10 | Requests | Supervisor; others read | MVP |
| W-11 | Sites | Government | MVP |
| W-12 | Site details | Government | MVP |
| W-13 | Collectors | Administrator, supervisor | MVP |
| W-14 | Collector details | Government | MVP+ |
| W-15 | Vehicles | Administrator, supervisor | MVP |
| W-16 | Facilities | Administrator, supervisor | MVP |
| W-17 | Alerts | Supervisor, administrator; decision-maker reads | MVP+ |
| W-18 | Reports | Government | MVP |
| W-19 | Users and access | Administrator | MVP |
| W-20 | Settings | Administrator | MVP+ |
| W-21 | Activity history | Administrator | MVP+ |
| W-22 | My account | Government | MVP |

**Total:** 47 screens, of which 12 are needed for the demo.

## 2. States shared by all screens

Unless a screen says otherwise:

| State | Behaviour |
|---|---|
| Loading | Show the page structure first; never block already loaded data |
| Empty | Say why it is empty and give the next useful action |
| Error | Say what failed, keep the user's input, offer retry |
| Success | Short confirmation naming what was saved |
| Disabled | The reason is visible next to the control |
| Offline (mobile) | Show saved data with its date; mark unsent items |
| No permission | Explain and link back; do not show an empty page |

Only additional states are listed below.

---

## 3. Shared mobile screens

### M-01 — Splash
- **Purpose:** Open the app and send the user to the right place.
- **Entry:** App icon. **Goes to:** M-02, M-03, G-02, C-01.
- **Content:** Product name, loading indicator.
- **Actions:** None.
- **States:** Offline with an existing session opens saved data. Unsupported version asks for an update.
- **References:** UF-01, UF-02 · FR-ACC-03

### M-02 — Language
- **Purpose:** Choose Arabic or French before anything else.
- **Entry:** First launch, M-06. **Goes to:** M-03 or back.
- **Content:** Each language written in its own script.
- **Actions:** Choose.
- **States:** Current choice marked.
- **References:** UF-01 · FR-ACC-05

### M-03 — Phone number
- **Purpose:** Identify the user by phone.
- **Entry:** M-01, M-02. **Goes to:** M-04, M-07.
- **Content:** Number field, short privacy explanation, note that collector accounts are created by the employer.
- **Actions:** Continue, open help.
- **States:** Invalid number, sending, too many attempts, suspended account.
- **References:** UF-01, UF-02 · FR-ACC-01, FR-ACC-02, FR-ACC-03

### M-04 — Code
- **Purpose:** Verify the phone number.
- **Entry:** M-03. **Goes to:** G-01, G-02, C-01, M-07.
- **Content:** Number used, code field, time before resend.
- **Actions:** Enter code, resend, change number.
- **States:** Wrong code, expired code, resend unavailable until the delay ends.
- **References:** UF-01, UF-02 · FR-ACC-01, FR-ACC-03

### M-05 — Notifications
- **Purpose:** Find past notifications.
- **Entry:** Header. **Goes to:** The related screen.
- **Content:** List with message, time, unread mark.
- **Actions:** Open, mark all as read.
- **States:** Empty; related item no longer available.
- **References:** UF-15 · FR-NOT-03

### M-06 — Settings
- **Purpose:** Manage language, notifications and session.
- **Entry:** Header. **Goes to:** M-02, M-07.
- **Content:** Name, phone, role, language, notification permission, privacy information, app version.
- **Actions:** Change language, sign out, open help.
- **States:** Sign-out warning when records are unsent; notifications blocked by the phone.
- **References:** UF-02 · FR-ACC-03, FR-ACC-05

### M-07 — Help and account recovery
- **Purpose:** Help users who are blocked.
- **Entry:** M-03, M-04, M-06. **Goes to:** Phone call or back.
- **Content:** Common problems, support contact, steps after losing a number.
- **Actions:** Call support.
- **States:** Readable offline.
- **References:** UF-01, UF-02 · FR-ACC-07

---

## 4. Site owner screens

### G-01 — Site registration
- **Purpose:** Create the site in short steps.
- **Entry:** M-04 when no site exists. **Goes to:** G-02.
- **Content:** Name and type; map position and commune; waste types; capacity and current level for each type; opening days and hours; contact; review.
- **Actions:** Continue, back, use my position, move pin, save.
- **States:** Location refused, map unavailable, unfinished registration restored.
- **References:** UF-01 · FR-SIT-01, FR-SIT-02, FR-SIT-03, FR-QLT-01

### G-02 — Home
- **Purpose:** Answer "how much oil do I have, and is someone coming?"
- **Entry:** App start, tab. **Goes to:** G-03, G-04, G-07, G-09.
- **Content:** Estimated litres and share of capacity with last update, per waste type; open request with status and date; suggested pickup; verification status.
- **Actions:** Request a collection, open request, update stock.
- **States:** No request; request open (request button replaced by its status); near capacity; site rejected with reason; estimate based on little data.
- **References:** UF-03, UF-04, UF-15 · FR-STK-01, FR-STK-04, FR-REQ-02, FR-REQ-03

### G-03 — New or edit request
- **Purpose:** Send or change a request in very little time.
- **Entry:** G-02, G-04. **Goes to:** G-04.
- **Content:** Waste type; volume prefilled from the estimate; quality category for oil (four choices, required), note.
- **Actions:** Change volume, add information, send.
- **States:** Zero volume, above capacity, not sent yet, photo failed (request can still be sent).
- **References:** UF-03, UF-15 · FR-REQ-01, FR-REQ-02, FR-REQ-04, FR-REQ-06, FR-REQ-07, FR-QLT-01

### G-04 — Request details
- **Purpose:** Follow one request.
- **Entry:** G-02, G-03, notification. **Goes to:** G-03, G-06.
- **Content:** Status history, volume, expected date, declared mixing, reason if missed, contact.
- **Actions:** Edit, cancel, call.
- **States:** One per request status; changes closed once on the way.
- **References:** UF-03, UF-05, UF-15 · FR-REQ-03, FR-REQ-04, FR-NOT-01

### G-05 — History
- **Purpose:** Find earlier requests and collections.
- **Entry:** Tab. **Goes to:** G-04, G-06.
- **Content:** Date, litres, status, total for the year.
- **Actions:** Open.
- **States:** Empty for new sites.
- **References:** UF-14 · FR-REQ-05

### G-06 — Receipt
- **Purpose:** Prove what was collected and let the owner react.
- **Entry:** G-04, G-05, notification. **Goes to:** G-05.
- **Content:** Reference, date, time, site, waste type, litres, collector reference, vehicle, observations, correction history, time left to answer.
- **Actions:** Confirm, dispute with own figure and comment, share.
- **States:** Awaiting reply, confirmed, disputed, no response, resolved, corrected.
- **References:** UF-14 · FR-COL-04, FR-COL-05, FR-COL-06

### G-07 — Activity and level
- **Purpose:** Improve the estimate quickly.
- **Entry:** G-02. **Goes to:** G-02, G-03.
- **Content:** Number of oil changes or litres; current level; new estimate; last entries.
- **Actions:** Add, correct level, undo last entry.
- **States:** Above capacity, near capacity with proposed request.
- **References:** UF-04 · FR-STK-02, FR-STK-03

### G-08 — My site
- **Purpose:** View and update the site profile.
- **Entry:** Tab. **Goes to:** G-02.
- **Content:** Everything entered in G-01, verification status and reason.
- **Actions:** Edit, save.
- **States:** Warning if a request is planned and the position changes.
- **References:** UF-04 · FR-SIT-02, FR-SIT-03, FR-SIT-04

### G-09 — Suggested pickup
- **Purpose:** Accept or decline a pickup based on the forecast.
- **Entry:** Notification, G-02. **Goes to:** G-04, G-02.
- **Content:** Proposed day, estimated litres, why it is suggested.
- **Actions:** Accept, change volume, decline with optional reason.
- **States:** Expired suggestion.
- **References:** UF-05 · FR-REQ-08

---

## 5. Collector screens

### C-01 — Today's route
- **Purpose:** Show the day's work and what comes next.
- **Entry:** App start, tab, notification. **Goes to:** C-02, C-06, C-08.
- **Content:** Next stop first; ordered stops with status and planned litres; map of the route; distance; progress; loaded and remaining litres; vehicle.
- **Actions:** Start route, switch between list and map, open stop, acknowledge changes, report a problem.
- **States:** No route; not started; in progress; changed; completed; map unavailable offline (list still works).
- **References:** UF-06, UF-10 · FR-TSK-01, FR-TSK-03, FR-TSK-05, FR-TSK-06, FR-TSK-07, FR-NOT-02

### C-02 — Stop details
- **Purpose:** Prepare and reach a stop.
- **Entry:** C-01. **Goes to:** C-03, C-04, navigation app, call.
- **Content:** Site name, type, address, position, hours, contact, waste type, planned litres, confirmed or not, quality estimate with reasons, declared mixing, photo, note.
- **Actions:** On the way, navigate, call, record collection, not collected.
- **States:** Not confirmed; outside opening hours; stop removed; no navigation app.
- **References:** UF-06, UF-07 · FR-TSK-02, FR-TSK-03, FR-TSK-04, FR-QLT-01, FR-QLT-02

### C-03 — Record collection
- **Purpose:** Save what was collected, with as little typing as possible.
- **Entry:** C-02. For a correction: C-02, C-05 or C-06. **Goes to:** C-02 of the next stop, C-05.
- **Content:** Waste type, quick quality checks, litres, planned litres for comparison, remaining capacity, container emptied or litres left, optional observation and photo.
- **Actions:** Save, correct with reason.
- **States:** Wrong waste type (loading blocked), checks skipped, over capacity, unusual value, no position, saved but not sent, correction closed after drop-off.
- **References:** UF-07 · FR-COL-01, FR-COL-03, FR-COL-05, FR-COL-06, FR-TSK-07, FR-QLT-03, FR-QLT-04

### C-04 — Not collected
- **Purpose:** Save why a stop failed.
- **Entry:** C-02. **Goes to:** C-02 of the next stop.
- **Content:** Reasons, comment, photo when refused.
- **Actions:** Choose, save.
- **States:** Comment required for "other"; saved but not sent.
- **References:** UF-07 · FR-COL-02, FR-COL-03

### C-05 — My load and drop-off
- **Purpose:** Show the oil in the truck and record its delivery.
- **Entry:** Tab, C-03, C-06. **Goes to:** C-01, C-06.
- **Content:** Collections on board, total, remaining capacity; facility, litres delivered, comment.
- **Actions:** Record full or partial drop-off.
- **States:** Empty truck; difference above tolerance; saved but not sent.
- **References:** UF-08 · FR-DEL-01, FR-DEL-02, FR-DEL-03, FR-TSK-05

### C-06 — Route summary
- **Purpose:** Close the day.
- **Entry:** After the last stop, C-01, C-07. **Goes to:** C-03, C-05, C-09.
- **Content:** Stops completed and missed, litres collected and delivered, distance, unsent count.
- **Actions:** Finish route, open a record to correct it.
- **States:** Oil still on board; unsent records.
- **Without this screen:** the route completes automatically after the last stop result, once the truck is empty.
- **References:** UF-06 · FR-TSK-09

### C-07 — My routes
- **Purpose:** See past and upcoming routes.
- **Entry:** Tab. **Goes to:** C-06.
- **Content:** Date, stops, litres, status.
- **Actions:** Open.
- **States:** Empty.
- **References:** UF-06 · FR-TSK-09

### C-08 — Report a problem
- **Purpose:** Tell the supervisor that the route is affected.
- **Entry:** C-01, C-02. **Goes to:** C-01, call.
- **Content:** Problem type, comment, photo, supervisor contact, emergency reminder for accidents and spills.
- **Actions:** Send, call.
- **States:** Offline: say clearly that nobody has been informed yet and suggest calling.
- **References:** UF-06, UF-10 · FR-TSK-08

### C-09 — Unsent records
- **Purpose:** Reassure the collector that work is safe, and show what is waiting.
- **Entry:** Header, C-06. **Goes to:** The related record.
- **Content:** Waiting records, last successful sending, errors.
- **Actions:** Try again.
- **States:** Everything sent; waiting; rejected record with explanation.
- **References:** UF-06 · FR-TSK-07

---

## 6. Web screens

### W-01 — Sign in
- **Purpose:** Give government users access.
- **Entry:** Web address. **Goes to:** W-03, W-02.
- **Content:** Email, password, language.
- **Actions:** Sign in, reset password.
- **States:** Generic error, too many attempts, suspended, session expired.
- **References:** UF-02 · FR-ACC-03, FR-ACC-05

### W-02 — Reset password
- **Purpose:** Recover access.
- **Entry:** W-01, email. **Goes to:** W-01.
- **Content:** Email, then new password and its rules.
- **Actions:** Request link, save.
- **States:** Same message whether or not the account exists; expired link.
- **References:** UF-02 · FR-ACC-07

### W-03 — Overview
- **Purpose:** Show the situation at a glance.
- **Control room (upper part):** key figures, live map with one colour per truck, trucks of the day with progress and next stop, road avoided per day, recommended next action (supervisors and administrators can apply it), impact in DA and CO₂, system state. Refreshed every 8 seconds. Truck positions are the last recorded place, not GPS.
- **Entry:** Sign-in, menu. **Goes to:** W-04, W-05, W-07, W-08, W-10, W-17.
- **Content:** Litres collected per waste type, collections, open and overdue requests, urgent sites, forecast for 7 days, trend, results by commune, today's routes, open alerts.
- **Actions:** Change period and area, open details.
- **States:** No data for the period; part of the data unavailable; data delayed.
- **References:** UF-11 · FR-DSH-01, FR-FOR-03, FR-DSH-09, FR-QLT-05

### W-04 — Map
- **Purpose:** Show where oil, collections and routes are.
- **Entry:** Menu, W-03. **Goes to:** W-06, W-09, W-12.
- **Content:** Sites by readiness, collections, routes, facilities; legend; matching list.
- **Actions:** Choose layers, day and filters; open an item.
- **States:** Many sites grouped together; map unavailable (list remains).
- **References:** UF-11 · FR-DSH-03, FR-FOR-02

### W-05 — Collections
- **Purpose:** Answer what, when, where and by whom.
- **Entry:** Menu, W-03, W-18. **Goes to:** W-06, W-18.
- **Content:** Reference, waste type, litres, quality estimate, date and time, site, commune, collector, vehicle, drop-off, confirmation; one total per waste type.
- **Actions:** Search, filter, sort, export.
- **States:** No match with visible filters; export being prepared.
- **References:** UF-11 · FR-DSH-02, FR-DSH-04, FR-QLT-05

### W-06 — Collection details
- **Purpose:** Show the full history of one collection.
- **Entry:** W-05, W-04, W-12, W-17. **Goes to:** W-09, W-12, W-14.
- **Content:** Forecast, requested, collected and delivered litres; waste type; quality estimate with reasons and history; time and position; observations; photo; owner's answer; corrections.
- **Actions:** Correct with reason (supervisor, administrator).
- **States:** Not dropped off yet, received late, no position, disputed.
- **References:** UF-11 · FR-COL-05, FR-COL-06, FR-DEL-02, FR-DSH-02, FR-QLT-01, FR-QLT-02

### W-07 — Forecast
- **Purpose:** Show how much oil is expected, where and when.
- **Entry:** Menu, W-03. **Goes to:** W-08, W-12.
- **Content:** Total by day and commune; sites with litres, readiness, confidence, last real data; forecast compared with actual.
- **Actions:** Choose day and area, sort, open a site, plan this day.
- **States:** Low confidence, out-of-date forecast, calculation failed (last valid forecast shown with its date).
- **References:** UF-12 · FR-FOR-01, FR-FOR-02, FR-FOR-03, FR-FOR-04, FR-FOR-05

### W-08 — Route planning
- **Purpose:** Prepare routes for a day.
- **Entry:** Menu, W-07, W-10. **Goes to:** W-09.
- **Content:** Day selector (today to 7 days ahead); waste type; routes and their status; available collectors and vehicles; depot; expected litres; confirmed share.
- **Actions:** Generate, build manually, open a route.
- **States:** Nothing planned, generating, no feasible route with cause, failed, preview out of date.
- **References:** UF-09, UF-10 · FR-ROU-01, FR-ROU-02, FR-ROU-08, FR-DSH-09, FR-QLT-04

### W-09 — Route details
- **Purpose:** Understand, change, publish and follow a route.
- **Entry:** W-08, W-04, W-06, W-17. **Goes to:** W-12, W-14, W-08.
- **Content:** Stops in order, reasons, sites left out, map, litres, distance, duration, capacity used, baseline comparison with method, progress, whether the collector has seen changes.
- **Actions:** Add, remove, reorder, reassign, recalculate, save draft, publish, cancel.
- **States:** Draft, forecast preview, published, in progress, completed, cancelled; over capacity; changed by someone else.
- **References:** UF-09, UF-10 · FR-ROU-03, FR-ROU-04, FR-ROU-05, FR-ROU-06, FR-ROU-07, FR-ROU-08, FR-DSH-09

### W-10 — Requests
- **Purpose:** Make sure every request is handled.
- **Entry:** Menu, W-03. **Goes to:** W-12, W-08.
- **Content:** Site, commune, waste type, volume, quality estimate, mixing, date, waiting time, status, origin (owner or suggested).
- **Actions:** Filter, sort, open the site, plan.
- **States:** No open requests; overdue.
- **References:** UF-09 · FR-REQ-09

### W-11 — Sites
- **Purpose:** Find and check sites.
- **Entry:** Menu. **Goes to:** W-12.
- **Content:** Name, type, commune, status, readiness, last collection.
- **Actions:** Search, filter.
- **States:** Sites awaiting verification.
- **References:** UF-13 · FR-SIT-05, FR-DSH-06

### W-12 — Site details
- **Purpose:** Show everything about one site.
- **Entry:** W-11, W-04, W-06, W-07, W-09, W-10, W-17. **Goes to:** W-06, W-09.
- **Content:** Profile, position, hours, stock estimate, forecast with confidence, requests, collections, declared mixing, verification history.
- **Actions:** Verify, reject with reason, mark as closed, call.
- **States:** New site without history, rejected, closed.
- **References:** UF-11, UF-12, UF-13 · FR-SIT-05, FR-DSH-06, FR-FOR-01, FR-FOR-04

### W-13 — Collectors
- **Purpose:** Manage collectors and availability.
- **Entry:** Menu. **Goes to:** W-14.
- **Content:** Name, phone, status, availability, current route.
- **Actions:** Add, edit, set unavailable dates (administrator).
- **States:** Phone already used, collector has a published route.
- **References:** UF-13 · FR-MGT-01

### W-14 — Collector details
- **Purpose:** Understand a collector's work in context.
- **Entry:** W-13, W-06, W-09, W-18. **Goes to:** W-09, W-06.
- **Content:** Routes, stops, litres, missed stops with reasons, availability.
- **Actions:** Choose period, edit (administrator).
- **States:** No work in the period.
- **References:** UF-11 · FR-DSH-05

### W-15 — Vehicles
- **Purpose:** Keep vehicle data correct.
- **Entry:** Menu. **Goes to:** Form on the same page.
- **Content:** Registration, usable capacity, status.
- **Actions:** Add, edit, deactivate (administrator).
- **States:** Duplicate registration, used by a published route.
- **References:** UF-13 · FR-MGT-02

### W-16 — Facilities
- **Purpose:** Keep depots and delivery places correct.
- **Entry:** Menu. **Goes to:** Form on the same page.
- **Content:** Name, use (depot, delivery or both), waste types accepted, position, hours, status.
- **Actions:** Add, edit, deactivate (administrator).
- **States:** Position missing, used by a published route.
- **References:** UF-13 · FR-MGT-03

### W-17 — Alerts
- **Purpose:** Handle what needs attention.
- **Entry:** Header, menu, W-03. **Goes to:** W-06, W-09, W-12.
- **Content:** Type, item, time, figures compared, comments, status.
- **Actions:** Filter, comment, resolve.
- **States:** No open alerts; already resolved by someone else.
- **References:** UF-10, UF-11 · FR-NOT-04, FR-DEL-03, FR-COL-04

### W-18 — Reports
- **Purpose:** Provide results for meetings and reports.
- **Entry:** Menu, W-05. **Goes to:** W-05, W-14, W-12.
- **Content:** Collected oil by period and area; optimised and baseline routes; estimated fuel, cost and environmental benefits with assumptions; forecast accuracy; collector results; inactive sites.
- **Actions:** Choose period and area, export, print.
- **States:** Not enough data; export failed.
- **References:** UF-11, UF-12 · FR-DSH-04, FR-DSH-05, FR-DSH-07, FR-DSH-08, FR-FOR-05

### W-19 — Users and access
- **Purpose:** Manage government accounts and suspend any account.
- **Entry:** Menu. **Goes to:** Form on the same page.
- **Content:** Name, email or phone, role, status, last sign-in.
- **Actions:** Add, change role, suspend, reactivate.
- **States:** Email already used; own account cannot be suspended.
- **References:** UF-13 · FR-ACC-02, FR-ACC-04, FR-ACC-06

### W-20 — Settings
- **Purpose:** Adjust operating thresholds.
- **Entry:** Menu. **Goes to:** W-21.
- **Content:** Values from 02 section 5, default oil per service, assumptions used for savings.
- **Actions:** Edit, restore default.
- **States:** Outside allowed range; effect explained before saving.
- **References:** UF-13 · FR-MGT-04

### W-21 — Activity history
- **Purpose:** Explain who changed what.
- **Entry:** Menu, W-20. **Goes to:** The related item.
- **Content:** Person, action, time, old and new values.
- **Actions:** Filter. No editing or deleting.
- **States:** No match.
- **References:** UF-13 · FR-MGT-05

### W-22 — My account
- **Purpose:** Manage personal settings.
- **Entry:** User menu. **Goes to:** W-01 after sign-out.
- **Content:** Name, email, role, language.
- **Actions:** Change language or password, sign out.
- **States:** Wrong current password.
- **References:** UF-02 · FR-ACC-03, FR-ACC-05

---

## 7. Future screens

| ID | Screen | Users | Purpose | Feature |
|---|---|---|---|---|
| X-01 | Incoming loads | Facility staff | Confirm received volume, accept or reject a load | FF-01 |
| X-02 | Laboratory results | Facility staff | Record test results | FF-02 |
| X-03 | Quality model results | Facility staff, supervisor | Compare estimates with laboratory results and decide what to test first | FF-02 |
| X-04 | Assistant | Government | Ask questions about the data | FF-03 |
| X-05 | Receipt reader | Government | Check data read from paper receipts | FF-04 |
| X-06 | Site switcher | Site owner | Manage several sites | FF-05 |

None of these should appear in the MVP interface, even as disabled items.
