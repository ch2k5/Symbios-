# 04 — User Stories and Use Cases

Priorities match the requirements in [02](02_product_requirements.md#3-functional-requirements). Business rules (BR) are in 02, section 5.

## 1. Site owner stories

| ID | Story | Priority | Requirements |
|---|---|---|---|
| US-G-01 | As a site owner, I want to create an account with my phone number, so that I can start without an email or password | Must | FR-ACC-01, FR-ACC-03 |
| US-G-02 | As a site owner, I want to register my workshop, so that collectors can find it and know when it is open | Must | FR-SIT-01, FR-SIT-02, FR-SIT-03 |
| US-G-03 | As a mobile or dashboard user, I want to choose Arabic or French, so that I understand everything | Must | FR-ACC-05 |
| US-G-04 | As a site owner, I want to request a collection quickly, so that my containers do not overflow | Must | FR-REQ-01, FR-REQ-02 |
| US-G-05 | As a site owner, I want to say that my oil may be mixed, so that the collector is prepared | Should | FR-REQ-06, FR-REQ-07 |
| US-G-06 | As a site owner, I want to follow my request, so that I know when to expect the collector | Must | FR-REQ-03, FR-NOT-01 |
| US-G-07 | As a site owner, I want to change or cancel my request, so that nobody travels for nothing | Must | FR-REQ-04 |
| US-G-08 | As a site owner, I want to see and correct my estimated stock, so that I know when to act | Must | FR-STK-01, FR-STK-03 |
| US-G-09 | As a site owner, I want to record my activity in a few taps, so that the estimate stays accurate | Must | FR-STK-02 |
| US-G-10 | As a site owner, I want a reminder before my storage is full, so that I request in time | Should | FR-STK-04 |
| US-G-11 | As a site owner, I want to accept or decline a suggested pickup, so that collectors come only when it suits | Should | FR-REQ-08 |
| US-G-12 | As a site owner, I want a receipt I can confirm or dispute, so that I have fair proof of what was taken | Must | FR-COL-04, FR-COL-05 |
| US-G-13 | As a site owner, I want to see past requests and collections, so that I can find a record later | Must | FR-REQ-05 |
| US-G-14 | As a site owner, I want to update my site details, so that collectors have correct information | Must | FR-SIT-04 |
| US-G-15 | As a mobile user, I want to see past notifications, so that I can find something I missed | Should | FR-NOT-03 |
| US-G-16 | As a user who has lost access, I want to recover my account, so that I can continue | Should | FR-ACC-07 |
| US-G-17 | As a site owner, I want to say whether I have used oil or oily water, so that the right truck comes | Must | FR-QLT-01 |

In US-G-12 the receipt is Must and the confirmation is Should.

### Acceptance criteria

**US-G-01**
- A valid Algerian mobile number receives a one-time code.
- A wrong or expired code shows a clear message and allows a new attempt.
- A number that already has an account goes to sign-in without losing the user's place.

**US-G-02**
- Name, type, map position, commune, capacity and opening days are required.
- The position can be set by GPS or by moving a pin, even if location permission is refused.
- Leaving part-way keeps the information already entered.
- After saving, the site is "Awaiting verification" and can already make requests.

**US-G-03**
- The choice is offered at first launch and in settings.
- Arabic displays right to left throughout. Changing language never loses entered data.

**US-G-04**
- The volume is prefilled from the estimate and can be changed.
- The request needs no more than three taps from the home screen when nothing is changed.
- A volume of zero is refused. A volume above declared capacity asks for confirmation.
- If a request is already open for that waste type, the app opens it instead of creating another.

**US-G-05**
- Choices are water, coolant, fuel, solvent, other, "I don't know" and "Not mixed".
- The photo is optional, and the app never presents it as a quality test.

**US-G-06**
- The current status and the time it last changed are visible on the home screen.
- An expected date appears once the request is planned.
- A notification is sent for each change listed in FR-NOT-01.

**US-G-07**
- Edit and cancel are available while Submitted or Planned.
- Once the collector is on the way, the app explains why changes are closed and offers the contact number.
- Cancelling a planned request alerts the supervisor.

**US-G-08**
- The estimate shows litres, share of capacity, the word "estimate" and the last update.
- Correcting the level updates the estimate immediately.

**US-G-09**
- The user can enter a number of oil changes or a number of litres.
- The last entry can be undone.

**US-G-10**
- The reminder appears once when the site first reaches Ready, and again at Urgent, not every day.
- No reminder is sent if a request is open.

**US-G-11**
- The suggestion shows the proposed day and estimated litres.
- Accepting creates a request. Declining asks for an optional reason.
- No answer leaves the stop "not confirmed" for the supervisor.

**US-G-12**
- The receipt shows the reference, date, time, site, waste type, litres, collector reference and vehicle.
- The owner can confirm, or dispute with their own figure and a comment.
- After 48 hours the choice closes and the status is "No response".

**US-G-13**
- The list is ordered by date and can be opened offline for records already loaded.

**US-G-14**
- Changing position, type or capacity updates future planning only.
- If a request is planned, a position change alerts the supervisor.

**US-G-15**
- Each notification opens the related item. Unread items are marked.

**US-G-16**
- A government user can reset a password by email.
- A mobile user who no longer has their number sees how to contact support.
- Messages do not reveal whether an account exists.

**US-G-17**
- The site states which waste types it produces. If there is only one, it is preselected in requests.
- Capacity, level and requests are kept separately for each type.
- The choice uses plain words and an example, not technical terms.

## 2. Collector stories

| ID | Story | Priority | Requirements |
|---|---|---|---|
| US-C-01 | As a collector, I want to sign in with the account prepared for me, so that I can see my work | Must | FR-ACC-02, FR-ACC-03 |
| US-C-02 | As a collector, I want to see today's route as a list and a map, so that I know my day | Must | FR-TSK-01, FR-NOT-02 |
| US-C-03 | As a collector, I want the details of each stop, so that I arrive prepared | Must | FR-TSK-02 |
| US-C-04 | As a collector, I want to start my route and open navigation, so that I reach each stop easily | Must | FR-TSK-03, FR-TSK-04 |
| US-C-05 | As a collector, I want to record the litres taken, so that there is proof of my work | Must | FR-COL-01, FR-COL-05 |
| US-C-06 | As a collector, I want to say why nothing was collected, so that the reason is known | Must | FR-COL-02 |
| US-C-07 | As a collector, I want to see my remaining capacity, so that I do not overload the truck | Must | FR-TSK-05 |
| US-C-08 | As a collector, I want to work without a connection, so that weak signal does not stop me | Must | FR-TSK-07 |
| US-C-09 | As a collector, I want to note visible problems or refuse the oil, so that good oil is not spoiled | Should | FR-COL-03 |
| US-C-10 | As a collector, I want to record a drop-off, so that my load is accounted for | Must | FR-DEL-01, FR-DEL-02 |
| US-C-11 | As a collector, I want to see what changed in my route, so that I follow the latest plan | Should | FR-TSK-06 |
| US-C-12 | As a collector, I want to report a problem, so that the supervisor can help | Should | FR-TSK-08 |
| US-C-13 | As a collector, I want to correct a mistake, so that my records are right | Must | FR-COL-06 |
| US-C-14 | As a collector, I want to see my day and past routes, so that I can check my work | Should | FR-TSK-09 |
| US-C-15 | As a collector, I want to check the liquid quickly and never mix waste types, so that a good load is not spoiled | Must | FR-QLT-03, FR-QLT-04 |

### Acceptance criteria

**US-C-01**
- An unknown number cannot create a collector account and is told to contact the administrator.
- A suspended account cannot sign in and sees a neutral explanation.

**US-C-02**
- The route shows stops in order, planned litres, total distance and progress.
- With no route, the screen says so and shows the next planned one, if any.

**US-C-03**
- Forecast-only stops that are not confirmed are clearly marked.
- The contact can be called in one tap.

**US-C-04**
- Marking "on the way" notifies the site owner.
- Navigation opens in the phone's own app. If there is none, the address can be copied.

**US-C-05**
- Litres are required and must be above zero.
- A value above the remaining capacity is blocked until corrected, or until a drop-off is recorded.
- A value more than 50% away from the planned volume asks for confirmation.
- The app asks whether the container was emptied. If not, the litres left can be entered.
- If GPS is unavailable, the record is saved and marked "no position".

**US-C-06**
- Reasons: closed, owner absent, no oil, access blocked, oil refused, wrong waste type, vehicle full, other. "Other" needs a comment.
- "Wrong waste type" returns the request to the waiting list with the corrected type.
- The next stop is shown immediately afterwards.

**US-C-07**
- Loaded and remaining litres update after every collection and drop-off, including offline.

**US-C-08**
- A route opened once with a connection can be completed without one.
- Unsent records are counted and visible, and are sent automatically later.
- Signing out with unsent records shows a warning.

**US-C-09**
- Notes are visible observations, not chemical results.
- Refusing requires a reason, and a photo is suggested.

**US-C-10**
- The drop-off lists the collections in the truck and their total.
- After a full drop-off, the load returns to zero. A partial drop-off leaves the rest in the truck.

**US-C-11**
- Added, removed and moved stops are listed. The collector acknowledges before continuing.
- A stop already on the way cannot be removed without the collector being warned.

**US-C-12**
- Types: breakdown, accident, road blocked, spill, vehicle full, other.
- For an accident or spill, the app tells the collector to follow their employer's emergency procedure first.

**US-C-13**
- A correction needs a reason. The original value stays visible in the history.
- After the drop-off, the collector is directed to the supervisor.
- The site owner is notified and can confirm or dispute again.

**US-C-14**
- The summary shows completed and missed stops, litres collected and delivered, and unsent records.

**US-C-15**
- The expected waste type is shown before arrival and when recording.
- Checks are quick choices, each with "Not checked". They can be skipped, and the estimate then relies on other information.
- If the liquid is a different waste type from the route, the app does not allow it to be loaded and offers "Not collected: wrong waste type".

In US-C-15, keeping waste types apart is Must and recording checks is Should.

## 3. Supervisor stories

| ID | Story | Priority | Requirements |
|---|---|---|---|
| US-S-01 | As a supervisor, I want to see forecast oil and readiness by site, so that I know where to send trucks | Must | FR-FOR-01, FR-FOR-02, FR-FOR-04 |
| US-S-02 | As a supervisor, I want proposed routes with reasons, so that I can plan fast and trust the result | Must | FR-ROU-01, FR-ROU-03, FR-ROU-08 |
| US-S-03 | As a supervisor, I want to preview routes for the coming days, so that I can prepare staff and vehicles | Must | FR-ROU-02, FR-FOR-03 |
| US-S-04 | As a supervisor, I want to change a proposed route, so that it reflects what I know locally | Must | FR-ROU-04 |
| US-S-05 | As a supervisor, I want to publish a route, so that the collector receives it | Must | FR-ROU-05 |
| US-S-06 | As a supervisor, I want to follow today's routes, so that I can react to problems | Should | FR-DSH-09 |
| US-S-07 | As a supervisor, I want to recalculate the rest of a route, so that a problem does not ruin the day | Should | FR-ROU-07 |
| US-S-08 | As a supervisor, I want to see all requests and waiting times, so that nobody is forgotten | Must | FR-REQ-09 |
| US-S-09 | As a supervisor, I want to verify new sites, so that the government knows who takes part | Must | FR-SIT-05 |
| US-S-10 | As a supervisor, I want one page per site, so that I understand its situation | Must | FR-DSH-06 |
| US-S-11 | As a supervisor, I want alerts for disputes, differences and urgent sites, so that I can follow up | Should | FR-DEL-03, FR-NOT-04 |
| US-S-12 | As a supervisor, I want a quality estimate with reasons, so that I can warn the facility and plan the right truck | Must | FR-QLT-02, FR-QLT-04 |

### Acceptance criteria

**US-S-01**
- A day from 1 to 7 days ahead can be selected.
- Each site shows forecast litres, readiness, confidence and the date of its last real data.

**US-S-02**
- The supervisor chooses day, depot, collectors and vehicles, then generates.
- The result shows stops, litres, distance, duration, used capacity and reasons.
- Ready sites that were left out are listed with a reason.
- If generation fails or takes too long, the supervisor can retry or build manually.

**US-S-03**
- Preview routes are marked "Forecast" and show the share of litres already confirmed by requests.
- A preview is recalculated when newer data exists, and the supervisor is told when it is out of date.

**US-S-04**
- Totals update after each change.
- Changes that break capacity or opening hours are flagged. Exceeding capacity blocks publishing.

**US-S-05**
- Publishing asks for confirmation and shows collector, vehicle, day and stops.
- A collector or vehicle already assigned that day blocks publishing.
- If another supervisor has changed the route, the latest version is shown first.

**US-S-06**
- Each route shows completed, missed and remaining stops and the time of the last update.
- Old information is marked, because collectors may be offline.

**US-S-07**
- Completed stops never change. The old and new plans can be compared before publishing.

**US-S-08**
- Requests can be filtered by status, commune, type and waiting time. Overdue requests come first.

**US-S-09**
- Rejecting requires a reason, which the site owner can see and act on.

**US-S-10**
- The page shows profile, stock estimate, forecast, requests, collections and declared mixing.

**US-S-11**
- Each alert has a status: open or resolved, with a comment.
- The wording is neutral. It never suggests fraud.

**US-S-12**
- The estimate uses the four levels in BR-20 and lists its reasons.
- With too little information it says so instead of guessing.
- It is recalculated when the collector adds checks, and the earlier estimate stays in the history.
- It is never worded as a certificate or a laboratory result.

## 4. Decision-maker stories

| ID | Story | Priority | Requirements |
|---|---|---|---|
| US-D-01 | As a decision-maker, I want an overview, so that I understand the situation quickly | Must | FR-DSH-01 |
| US-D-02 | As a decision-maker, I want to see what was collected, when, where and by whom, so that I can answer questions with facts | Must | FR-DSH-02 |
| US-D-03 | As a decision-maker, I want a map of activity, so that I can see coverage gaps | Must | FR-DSH-03 |
| US-D-04 | As a decision-maker, I want to compare optimised and baseline routes, so that I can judge the benefit | Must | FR-ROU-06 |
| US-D-05 | As a decision-maker, I want to export data, so that I can prepare reports | Should | FR-DSH-04 |
| US-D-06 | As a decision-maker, I want to see how accurate forecasts were, so that I know how far to trust them | Should | FR-FOR-05 |
| US-D-07 | As a decision-maker, I want estimated savings and benefits, so that I can justify the programme | Should | FR-DSH-07 |
| US-D-08 | As a decision-maker, I want to see registered sites that are inactive, so that teams can follow up | Must | FR-DSH-08 |
| US-D-09 | As a decision-maker, I want results per collector in context, so that workload can be balanced fairly | Should | FR-DSH-05 |
| US-D-10 | As a decision-maker, I want used oil and oily water shown separately, so that totals are not misleading | Must | FR-QLT-05 |

### Acceptance criteria

**US-D-01**
- Period and area can be changed. Every total opens the records behind it.
- Measured values, estimates and forecasts are visually different.

**US-D-02**
- Each line shows reference, litres, date and time, site, commune, collector, vehicle and drop-off.
- Filters combine, and the total always matches the filtered list.

**US-D-03**
- Every item on the map is also available as a list.

**US-D-04**
- Both routes are on the same map with distance, litres and litres per km.
- The baseline method is explained beside the result. A negative result is shown honestly.

**US-D-05**
- The export contains exactly the filtered records and states the filters and date.
- Arabic text opens correctly in common spreadsheet software.

**US-D-06**
- Only days with real collections are compared.

**US-D-07**
- Each estimate shows its formula and assumptions, such as fuel per 100 km.

**US-D-08**
- The list says "No recent activity". It does not accuse the site of dumping or informal sale.
- The list states that workshops that never registered are not included.

**US-D-09**
- Missed stops are shown with their reasons. There is no public ranking.

**US-D-10**
- No total adds the two waste types together.
- Filters, exports and charts name the waste type.

## 5. Administrator stories

| ID | Story | Priority | Requirements |
|---|---|---|---|
| US-A-01 | As an administrator, I want to create collector and government accounts, so that only authorised staff have access | Must | FR-ACC-02, FR-MGT-01 |
| US-A-02 | As an administrator, I want to manage vehicles and facilities, so that routes use correct data | Must | FR-MGT-02, FR-MGT-03 |
| US-A-03 | As an administrator, I want access to match each role, so that data stays protected | Must | FR-ACC-04, FR-ACC-06 |
| US-A-04 | As an administrator, I want to adjust thresholds, so that the system matches real operations | Should | FR-MGT-04 |
| US-A-05 | As an administrator, I want a history of important actions, so that changes can be explained | Should | FR-MGT-05 |

### Acceptance criteria

**US-A-01**
- A phone number or email already in use is refused.
- A collector can be marked unavailable for given dates and is then left out of planning.

**US-A-02**
- Capacity must be above zero. Facilities need a map position.
- A vehicle or facility used by a published route cannot be removed. It can be deactivated for later.

**US-A-03**
- Opening a forbidden page or action is refused by the server.
- An administrator cannot suspend their own account.
- Suspending a collector with a published route asks for the route to be reassigned.

**US-A-04**
- Each setting shows its default value and allowed range. Changes apply to new calculations only.

**US-A-05**
- Each entry shows who, what, when, and the old and new values.

## 6. Use cases

### UC-01 — Register a site
**Actor:** Site owner · **Stories:** US-G-01, US-G-02, US-G-03, US-G-17
**Before:** The app is installed. **After:** The site exists and can make requests.
1. Choose a language. 2. Enter a phone number and code. 3. Enter site details, position, waste types, capacity and hours. 4. Review and save.
**Alternatives:** Location refused: place the pin by hand. Number already registered: sign in.
**Errors:** Code not received: resend after a delay, then contact support. Connection lost: details are kept on the phone.

### UC-02 — Request a collection
**Actor:** Site owner · **Stories:** US-G-04, US-G-05, US-G-06, US-G-07, US-G-17
**Before:** Signed in, site not rejected or closed, no open request for the same waste type. **After:** The request is Submitted and visible to supervisors.
1. Tap "Request a collection". 2. Check or change the volume. 3. Add mixing information or a note if needed. 4. Send.
**Alternatives:** A request exists: open it. Change or cancel before the collector is on the way.
**Errors:** No connection: the request is kept and marked "Not sent yet". Volume above capacity: confirm or correct.

### UC-03 — Keep the stock estimate accurate
**Actor:** Site owner · **Stories:** US-G-08, US-G-09, US-G-10
**Before:** The site has a capacity. **After:** The estimate and future forecasts use the new information.
1. Open the stock. 2. Add activity or correct the level. 3. Save.
**Alternatives:** The new level is near capacity: the app proposes a request.
**Errors:** Level above capacity: correct it or update the capacity.

### UC-04 — Answer a suggested pickup
**Actor:** Site owner · **Stories:** US-G-11
**Before:** A forecast-only stop is planned. **After:** The stop is confirmed, declined or still not confirmed.
1. Open the notification. 2. Check the day and litres. 3. Accept or decline.
**Alternatives:** Accept with a different volume.
**Errors:** The route has already changed: the app explains that the suggestion has expired.

### UC-05 — Complete a route
**Actor:** Collector · **Stories:** US-C-01, US-C-02, US-C-03, US-C-04, US-C-07, US-C-08, US-C-11, US-C-12, US-C-14
**Before:** A route is published. **After:** Every stop has a result and the route is Completed.
1. Open today's route. 2. Start. 3. Mark "on the way" and navigate. 4. Record the result (UC-06). 5. Repeat. 6. Drop off the oil (UC-07). 7. Check the summary.
**Alternatives:** The route changes: read and acknowledge. Truck full: drop off, then continue.
**Errors:** Breakdown: report it, and the supervisor replans (UC-09). No signal: continue offline.

### UC-06 — Record a stop result
**Actor:** Collector · **Stories:** US-C-05, US-C-06, US-C-09, US-C-13, US-C-15, US-G-12
**Before:** The stop belongs to an active route. **After:** A collection with a receipt, or a missed stop with a reason, exists.
1. Check the waste type and record quick checks. 2. Enter litres. 3. Say whether the container was emptied. 4. Save. 5. The quality estimate is updated. 6. The owner receives a receipt and may confirm or dispute it.
**Alternatives:** Nothing collected: choose a reason. Oil refused: reason and photo. Wrong waste type: do not load it; the request returns to the waiting list.
**Errors:** Wrong value: correct it before the drop-off. Over capacity: correct it or drop off first.

### UC-07 — Record a drop-off
**Actor:** Collector · **Stories:** US-C-10
**Before:** The truck contains collected oil. **After:** The load is linked to a facility.
1. Choose the facility. 2. Check the listed collections. 3. Enter litres delivered. 4. Save.
**Alternatives:** Partial drop-off.
**Errors:** Difference above tolerance: confirm the figure, add a comment, and an alert is created. Facility closed: choose another or report a problem.

### UC-08 — Plan and publish routes
**Actor:** Supervisor · **Stories:** US-S-01, US-S-02, US-S-03, US-S-04, US-S-05, US-S-08, US-S-12, US-D-04
**Before:** At least one depot, one vehicle and one available collector. **After:** Routes are published to collectors.
1. Choose a day and waste type. 2. Review forecast, requests and quality estimates. 3. Generate. 4. Read the reasons and the baseline comparison. 5. Adjust. 6. Publish.
**Alternatives:** Save as draft. Preview only. Build manually.
**Errors:** No feasible route: the system names the cause, such as capacity or hours. Generation fails: retry or build manually.

### UC-09 — Replan during the day
**Actor:** Supervisor · **Stories:** US-S-06, US-S-07, US-C-11
**Before:** A route is in progress. **After:** The remaining stops have a new plan or return to the waiting list.
1. Open the alert or route. 2. Recalculate the remaining stops. 3. Compare. 4. Publish.
**Alternatives:** Give the stops to another collector, or move them to another day.
**Errors:** Collector offline: the change shows "Not seen yet", and the supervisor can call.

### UC-10 — Review results
**Actor:** Decision-maker, supervisor · **Stories:** US-D-01, US-D-02, US-D-03, US-D-05, US-D-06, US-D-07, US-D-08, US-D-09, US-D-10, US-S-10
**Before:** Signed in. **After:** The question is answered or the data exported.
1. Open the overview. 2. Choose period and area. 3. Open the log or map. 4. Export if needed.
**Alternatives:** Start from a site or a collector.
**Errors:** No result: show the active filters and offer to clear them. Export too large: ask for a shorter period.

### UC-11 — Resolve a dispute or difference
**Actor:** Supervisor · **Stories:** US-S-11
**Before:** An alert is open. **After:** The alert is resolved, with a comment.
1. Open the alert. 2. Compare the figures and history. 3. Contact those involved. 4. Correct the value or keep it. 5. Resolve.
**Errors:** Missing information: leave it open with a comment.

### UC-12 — Manage reference data
**Actor:** Administrator, supervisor for sites · **Stories:** US-A-01, US-A-02, US-A-03, US-A-04, US-A-05, US-S-09
**Before:** Signed in with the right role. **After:** The data is updated and the change is logged.
1. Open the list. 2. Add or edit. 3. Save.
**Errors:** The item is used by a published route: explain and offer to deactivate it later.

### Supporting stories
US-G-13, US-G-14, US-G-15 and US-G-16 are simple viewing or editing tasks and need no separate use case. Their flows are in 05.

## 7. Won't have in the MVP

| ID | Story | Future feature |
|---|---|---|
| US-X-01 | As a facility operator, I want to confirm the volume received, so that both sides agree | FF-01 |
| US-X-02 | As a facility operator, I want to record laboratory results, so that risky sources are identified | FF-02 |
| US-X-03 | As a decision-maker, I want to ask questions in plain language, so that I get answers without filters | FF-03 |
| US-X-04 | As an owner of several workshops, I want to manage them together, so that I save time | FF-05 |

## 8. Exceptional cases

| ID | Case | Expected behaviour |
|---|---|---|
| EX-01 | Two devices record the same stop | The first record is kept; the second is flagged for the supervisor |
| EX-02 | A record arrives hours later | It keeps its original time and shows when it was received |
| EX-03 | The site has much less oil than forecast | The real value is recorded and improves later forecasts; the collector is not penalised |
| EX-04 | The site has closed permanently | The collector chooses "closed" with a comment; the supervisor updates the site |
| EX-05 | A new site has no history | Forecast marked "Low confidence" |
| EX-06 | The site cancels while the collector is offline and already driving | The change appears when the connection returns; the stop can still be recorded |
| EX-07 | Phone time is wrong | The server also stores its own time and flags large gaps |
| EX-08 | Opening hours change, for example during Ramadan | The owner edits the hours; future routes use the new ones |
| EX-09 | Every available truck is full or absent | Remaining sites are listed as unserved, with the reason |
| EX-10 | Used oil turns out to contain a lot of water | Recorded with checks; estimate becomes "Likely mixed"; the supervisor is told before drop-off |
| EX-11 | A site produces both waste types | Two separate requests and routes |
