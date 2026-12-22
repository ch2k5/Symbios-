# 02 — Product Requirements Document

Vocabulary and labels are defined in [01](01_project_overview.md#how-to-read-this-package).

## 1. Product vision and objectives

Give every used-oil site a simple way to request collection, give every collector the most useful route for the day, and give the government a reliable view of oil collected and oil expected.

Objectives OBJ-1 to OBJ-5 are defined in [01, section 4](01_project_overview.md#4-objectives-and-expected-outcomes).

## 2. Core features

| ID | Feature | Users | Objective |
|---|---|---|---|
| F-01 | Accounts and access | All | OBJ-4 |
| F-02 | Site registration and profile | Site owner, supervisor | OBJ-1 |
| F-03 | Collection requests | Site owner, supervisor | OBJ-1, OBJ-3 |
| F-04 | Stock estimate and activity | Site owner | OBJ-5 |
| F-05 | Collector route and tasks | Collector | OBJ-2, OBJ-3 |
| F-06 | Collection recording | Collector, site owner | OBJ-4 |
| F-07 | Drop-off recording | Collector | OBJ-4 |
| F-08 | Oil forecast | Supervisor, decision-maker | OBJ-5 |
| F-09 | Route planning and optimisation | Supervisor | OBJ-2 |
| F-10 | Government dashboard and records | Supervisor, decision-maker | OBJ-4 |
| F-11 | Management of people, vehicles and places | Administrator | OBJ-4 |
| F-12 | Notifications | All | OBJ-3 |
| F-13 | Waste type and quality estimate | Site owner, collector, supervisor | OBJ-2, OBJ-4 |

## 3. Functional requirements

Priority: **Must** = the MVP does not work without it. **Should** = in the MVP if time allows. **Could** = nice to have.

### F-01 Accounts and access

| ID | Requirement | Priority |
|---|---|---|
| FR-ACC-01 | A site owner can create an account with a phone number, verified by a one-time code | Must |
| FR-ACC-02 | Collector and government accounts are created only by an administrator | Must |
| FR-ACC-03 | Users can sign in and out, and land in the area for their role | Must |
| FR-ACC-04 | Users can only see data and actions allowed for their role | Must |
| FR-ACC-05 | Users can choose Arabic or French and change it at any time | Must |
| FR-ACC-06 | An administrator can suspend and reactivate an account | Should |
| FR-ACC-07 | A user who has lost access can recover it or reach support | Should |

### F-02 Site registration and profile

| ID | Requirement | Priority |
|---|---|---|
| FR-SIT-01 | A site owner can register a site with name, type, map position, commune and contact | Must |
| FR-SIT-02 | A site owner can state the current oil level. Capacity is not asked: one standard container is assumed (DEC-05) | Must |
| FR-SIT-03 | A site owner can state opening days and hours | Must |
| FR-SIT-04 | A site owner can edit the site profile | Must |
| FR-SIT-05 | A supervisor can mark a site as verified, rejected or closed, with a reason | Must |

### F-03 Collection requests

| ID | Requirement | Priority |
|---|---|---|
| FR-REQ-01 | A site owner can request a collection with an estimated volume and optional access note | Must |
| FR-REQ-02 | A site can have only one open request per waste type; a second attempt opens the existing one | Must |
| FR-REQ-03 | A site owner can see the request status and, once planned, the expected date | Must |
| FR-REQ-04 | A site owner can edit or cancel a request until the collector is on the way | Must |
| FR-REQ-05 | A site owner can see past requests and collections | Must |
| FR-REQ-06 | The app predicts whether the oil may be mixed; the site owner enters nothing (DEC-06) | Should |
| FR-REQ-07 | A site owner can attach a photo of the container | Could |
| FR-REQ-08 | **Dropped (DEC-07).** Forecasts are not shown to workshops or collectors | — |
| FR-REQ-09 | A supervisor can see all requests, filter them and see how long each has waited | Must |

### F-04 Stock estimate and activity

| ID | Requirement | Priority |
|---|---|---|
| FR-STK-01 | The workshop sees the litres it entered, with the last update | Must |
| FR-STK-02 | A site owner can record activity: number of oil changes, or litres added | Must |
| FR-STK-03 | A site owner can correct the current oil level | Must |
| FR-STK-04 | The app suggests a request when the estimate approaches capacity | Should |

### F-05 Collector route and tasks

| ID | Requirement | Priority |
|---|---|---|
| FR-TSK-01 | A collector can see the requests taken, or the route assigned, as an ordered list and on a map | Must |
| FR-TSK-10 | A collector sees all open requests, nearest first, and takes them one by one. The first to take a request gets it, and it disappears for the others | Must |
| FR-TSK-11 | A collector can ask for an optimised plan by giving a number of requests, the fuel available and the litres they can take, then take it or not | Must |
| FR-TSK-12 | Another collector can take a request from a plan unless its collector is about to do it. The plan is then recalculated from where its collector is | Must |
| FR-TSK-13 | The next request of a plan is kept: the others see that they must wait until it is taken or the plan is cancelled | Must |
| FR-TSK-14 | A plan is done as a whole. It can be cancelled as a whole; a request taken alone can be cancelled alone. Both return to the shared list at once | Must |
| FR-TSK-15 | The litres taken never exceed the truck's free space. A workshop cannot request more than the largest truck holds | Must |
| FR-TSK-02 | A collector can see each stop's address, contact, hours, requested litres, notes and declared quality | Must |
| FR-TSK-03 | A collector can start the route and mark that they are heading to a stop | Must |
| FR-TSK-04 | A collector can open a stop in the phone's navigation app | Must |
| FR-TSK-05 | The app shows litres loaded and remaining truck capacity | Must |
| FR-TSK-06 | When a supervisor changes a published route, the collector sees what changed and acknowledges it | Should |
| FR-TSK-07 | The route and all recording work without a connection and synchronise later | Must |
| FR-TSK-08 | A collector can report a problem that affects the route, such as a breakdown | Should |
| FR-TSK-09 | A collector can see an end-of-day summary and past routes | Should |

### F-06 Collection recording

| ID | Requirement | Priority |
|---|---|---|
| FR-COL-01 | A collector can record litres collected and whether the container was emptied; time, position, collector and vehicle are saved automatically | Must |
| FR-COL-02 | A collector can record that nothing was collected, with a reason | Must |
| FR-COL-03 | A collector can note visible problems, add a photo, and refuse the oil | Should |
| FR-COL-04 | A site owner can confirm or dispute the recorded volume | Should |
| FR-COL-05 | Every collection has a unique reference and a digital receipt visible to the site owner | Must |
| FR-COL-06 | A correction never erases the original value; author, time and reason are kept | Must |

### F-07 Drop-off recording

| ID | Requirement | Priority |
|---|---|---|
| FR-DEL-01 | A collector can record a drop-off: facility, litres delivered, time | Must |
| FR-DEL-02 | A drop-off is linked to the collections in the truck at that time | Must |
| FR-DEL-03 | The system flags a difference between collected and delivered litres above a set tolerance | Should |

### F-08 Oil forecast

| ID | Requirement | Priority |
|---|---|---|
| FR-FOR-01 | The system estimates oil available at each site for each of the next 1–7 days | Must |
| FR-FOR-02 | The system gives each site a readiness status for a selected day | Must |
| FR-FOR-03 | The dashboard shows total forecast oil by day and by commune | Must |
| FR-FOR-04 | Each forecast shows its confidence and what it is based on; sites with little data are clearly marked | Must |
| FR-FOR-05 | The dashboard compares past forecasts with litres actually collected | Should |

### F-09 Route planning and optimisation

| ID | Requirement | Priority |
|---|---|---|
| FR-ROU-01 | The system proposes routes for a chosen day using requests (never forecasts alone, DEC-07), distance, truck capacity, opening hours and available collectors | Must |
| FR-ROU-02 | A supervisor can preview forecast-based routes for any of the next 7 days | Must |
| FR-ROU-03 | The system explains why each stop is included and why other ready sites are not | Must |
| FR-ROU-04 | A supervisor can add, remove or reorder stops and change the collector or vehicle; totals are recalculated | Must |
| FR-ROU-05 | Publishing a route assigns it to the collector; nothing is sent before publishing | Must |
| FR-ROU-06 | The dashboard compares the optimised route with a baseline route using the same sites and vehicle | Must |
| FR-ROU-07 | A supervisor can recalculate the remaining stops during the day | Should |
| FR-ROU-08 | If optimisation fails, a supervisor can build and publish a route manually | Must |

### F-10 Government dashboard and records

| ID | Requirement | Priority |
|---|---|---|
| FR-DSH-01 | An overview shows litres collected, collections, open requests, sites needing collection and forecast oil | Must |
| FR-DSH-02 | A collection log shows what, when, where and by whom, with search and filters | Must |
| FR-DSH-03 | A map shows sites, readiness, collections and routes | Must |
| FR-DSH-04 | The filtered collection log can be exported as a CSV file | Should |
| FR-DSH-05 | The dashboard shows results per collector in context (stops, litres, reasons for missed stops) | Should |
| FR-DSH-06 | Each site has a page with profile, stock estimate, forecast, requests and collections | Must |
| FR-DSH-07 | Estimated fuel, cost and environmental benefits are shown with the assumptions behind them | Should |
| FR-DSH-08 | The dashboard lists registered sites with no recent activity or collection, for follow-up | Must |
| FR-DSH-09 | A supervisor can follow the progress of today's routes by stop | Should |

### F-11 Management

| ID | Requirement | Priority |
|---|---|---|
| FR-MGT-01 | An administrator can create and edit collectors and set their availability | Must |
| FR-MGT-02 | An administrator can create and edit vehicles with their capacity | Must |
| FR-MGT-03 | An administrator can create and edit facilities: depots and delivery places | Must |
| FR-MGT-04 | An administrator can change operating thresholds (section 5) | Should |
| FR-MGT-05 | Important actions are kept in an audit log that cannot be edited | Should |

### F-12 Notifications

| ID | Requirement | Priority |
|---|---|---|
| FR-NOT-01 | A site owner is notified when a request is planned, on the way, collected or not collected | Must |
| FR-NOT-02 | A collector is notified when a route is published | Must |
| FR-NOT-03 | Mobile users have a list of past notifications | Should |
| FR-NOT-04 | Supervisors see alerts for urgent sites, missed stops, disputes, volume differences and reported problems | Should |

### F-13 Waste type and quality estimate

| ID | Requirement | Priority |
|---|---|---|
| FR-QLT-01 | Every site, stock, request and collection states its waste type: used oil or oily water | Must |
| FR-QLT-02 | The system gives each request and collection a quality estimate, with its reasons and what it is based on | Must |
| FR-QLT-03 | A collector can record simple checks at the site that improve the estimate | Should |
| FR-QLT-04 | Used oil and oily water are never planned or loaded together | Must |
| FR-QLT-05 | Forecasts, totals and reports show used oil and oily water separately | Must |

How the estimate works is described in section 6.

## 4. Non-functional requirements

Numbers are **proposed targets** to be confirmed (A-12).

| ID | Area | Requirement |
|---|---|---|
| NFR-01 | Security | All traffic is encrypted; passwords are never stored in readable form; codes expire and attempts are limited |
| NFR-02 | Security | Permissions are enforced by the server, not only hidden in the interface |
| NFR-03 | Privacy | Only necessary personal data is collected; collector position is saved at recorded events, not tracked continuously (A-09) |
| NFR-04 | Performance | Main mobile screens show content within 3 seconds on a 3G connection |
| NFR-05 | Performance | A route proposal for 50 sites and up to 5 vehicles is ready within 60 seconds, with progress shown |
| NFR-06 | Performance | Dashboard filters return within 2 seconds for one year of pilot data |
| NFR-07 | Reliability | No collection record is lost if the app closes, the phone restarts or the connection drops |
| NFR-08 | Reliability | Sending the same record twice never creates a duplicate |
| NFR-09 | Availability | Mobile users can read their latest data offline |
| NFR-10 | Accessibility | Web and mobile meet WCAG 2.2 level AA as the design target |
| NFR-11 | Accessibility | Main mobile actions have targets of at least 48 × 48 dp and work with large system text |
| NFR-12 | Localisation | Full Arabic (right to left) and French; litres, dinars, Africa/Algiers time |
| NFR-13 | Compatibility | Works on low-cost Android phones; minimum version open (OQ-12) |
| NFR-14 | Scalability | Design supports growth from one city to several wilayas without changing the user model |
| NFR-15 | Traceability | Every collection can be traced from site to drop-off |
| NFR-16 | Honesty | Estimates, forecasts and simulated data are always visibly different from measured values |

## 5. Business rules

Values in **bold** are proposed defaults, adjustable under FR-MGT-04 (A-07).

| ID | Rule |
|---|---|
| BR-01 | One account manages one site in the MVP |
| BR-02 | A site has at most one open request per waste type |
| BR-03 | Any volume above zero can be requested. Small requests are grouped with nearby stops, not refused |
| BR-04 | A request should be served within **7 days**; after that the site becomes Urgent |
| BR-05 | Estimated stock = last known level + estimated oil produced since − oil collected. It cannot fall below zero |
| BR-06 | A collection or a corrected level becomes the new "last known level" |
| BR-07 | Readiness for a day: **Urgent** at 90% of capacity or more, or an overdue request. **Ready** with an open request, at 60% of capacity, or at 100 L or more. **Soon** if it will become Ready within 3 days. Otherwise **Not ready**. The highest status applies |
| BR-08 | Planned litres on a route cannot exceed the vehicle's usable capacity unless a drop-off is planned between stops |
| BR-09 | Stops are planned only within the site's opening hours |
| BR-10 | Collectors only visit workshops that made a request. Forecasts stay on the dashboard, for planning ahead (DEC-07) |
| BR-11 | Accepting a suggested pickup creates a normal request with the origin "suggested" |
| BR-12 | Only a supervisor or administrator can publish a route |
| BR-13 | A missed stop returns its request to the waiting list, keeping its original date. If the oil was refused or the owner says there is none, the request closes as "Not collected" |
| BR-14 | A site owner has **48 hours** to confirm or dispute a volume. After that it is marked "No response" and the record stands |
| BR-15 | A volume difference is flagged above **5%** or **10 L**, whichever is greater. A flag means "to check", never "fraud" |
| BR-16 | A collector can correct a record until the drop-off. After that, only a supervisor can |
| BR-17 | The system never certifies quality. The estimate helps people decide; the facility's own tests decide acceptance |
| BR-18 | Rejected and closed sites cannot make requests. Sites awaiting verification can |
| BR-19 | A route carries **one waste type**. A vehicle changes waste type only when empty. Whether it must also be cleaned is open (OQ-19) |
| BR-20 | Quality estimate: **Likely good**, **To check**, **Likely mixed**, or **Not enough information**. It applies to used oil. Oily water has its own label and is not ranked against used oil |
| BR-21 | A collection marked "Likely mixed" is still collected if the vehicle can carry it, but the supervisor is told before drop-off |
| BR-22 | Litres of oily water are litres of liquid. They are never added to litres of used oil |

### Status definitions

| Object | Statuses |
|---|---|
| Request | Submitted → Planned → On the way → Collected. Other endings: Not collected, Cancelled |
| Route | Draft → Published → In progress → Completed. Other ending: Cancelled |
| Stop | Pending → On the way → Collected or Not collected. Other ending: Removed |
| Site | Awaiting verification, Verified, Rejected, Closed |
| Volume confirmation | Awaiting reply, Confirmed, Disputed, No response, Resolved |

## 6. What the AI does and does not do

| Part | Input | Output | Limit |
|---|---|---|---|
| Forecast | Activity, collection history, site type, day of week | Litres per site per day, with confidence | Weak for new sites until data builds up |
| Readiness | Forecast, capacity, requests | One of four statuses | Rule-based and explainable |
| Route optimisation | Sites, litres, distance, capacity, hours | Ordered stops per vehicle | Mathematical optimisation rather than machine learning; describe it accurately in pitches |

**New sites:** with no history, the forecast uses the declared activity and typical values for the site type, and is marked "Low confidence".

**Optimisation goal:** collect as many useful litres as possible while limiting travel cost and avoiding overdue or overflowing sites. The balance between these needs team input (OQ-08).

**Baseline for comparison (recommendation):** visit the same sites in registration order with the same vehicle and capacity. The method must be shown next to the result, because a weak baseline would exaggerate the benefit (OQ-09).

### Quality estimate

The team decided to estimate oil quality (DEC-02). The exact method is not decided. This is the **recommended** path:

| Step | When | Method | Based on |
|---|---|---|---|
| 1 | MVP | Clear scoring rules | Site type, declared mixing, collector's checks, earlier results from the same site |
| 2 | After laboratory results exist (FF-02) | Trained model, used only if it beats the rules | Step 1 data and verified results |

**Possible checks at the site**, to be validated with a specialist (OQ-18): visible water layer after settling, milky appearance, visible sediment, unusual smell noticed without deliberately sniffing, and water-detecting paste on a dipstick if collectors are given it.

**Limits to respect**
- A phone photo cannot measure water, glycol, solvents or metals. It can only support a visible observation.
- A model cannot be trained without verified laboratory results. Until then, call it a "rule-based estimate", not AI.
- "Likely good" never means "safe" or "accepted by the facility".

## 7. MVP scope

| Priority | Content |
|---|---|
| **1. Demo core** | Forecast, readiness, route proposal, map, baseline comparison, publish, simple quality estimate |
| **2. Working loop** | Site registration, request, collector route, collection record, drop-off, collection log |
| **3. Completeness** | All remaining Must requirements |
| **4. If time allows** | Should requirements, then Could |

**Hackathon demo scenario:** 30–50 simulated sites in one Algerian city, with simulated history. A site owner sends a request, the forecast updates, a supervisor generates and publishes a route, a collector records the litres, and the dashboard updates. Simulated data must be labelled as such on screen (NFR-16).

Priorities 1 and 2 are enough for the demo. The full Must list is a pilot-ready MVP and is probably too large for a short hackathon.

## 8. Future features

| ID | Feature | Why later |
|---|---|---|
| FF-01 | Facility or refinery dashboard: confirm received volume, accept or reject loads | Not among the three requested actors |
| FF-02 | Laboratory results and a trained quality model | Needs verified laboratory data |
| FF-03 | AI assistant for questions about the data | Optional in the brief |
| FF-04 | Automatic reading of paper receipts | Not needed if records start digital |
| FF-05 | Several sites and staff members per owner | Adds complexity to registration |
| FF-06 | Incentives or payment for oil | Depends on OQ-04; less urgent if use is required (DEC-01) |
| FF-07 | Integration with government systems | None identified |
| FF-08 | SMS or voice channel for owners without smartphones | Validate demand first |

## 9. Assumptions

| ID | Assumption |
|---|---|
| A-01 | One mobile app serves site owners and collectors, with different areas after sign-in |
| A-02 | The list of site types in 01 is suitable |
| A-03 | Arabic and French are required; other languages are not in the MVP |
| A-04 | Site owners have a smartphone and at least occasional internet access |
| A-05 | A supervisor approves routes before collectors receive them. **Confirmed: DEC-03** |
| A-06 | Each collector works alone, with one vehicle per day |
| A-07 | The default thresholds in section 5 are starting points, not industry standards |
| A-08 | Volumes are read from the truck gauge, container marks or an estimate; the app does not measure |
| A-09 | Continuous tracking of collectors is not required |
| A-10 | Site owners sign in with phone and code; government users with email and password |
| A-11 | Collectors record drop-offs because facilities have no account in the MVP |
| A-12 | Non-functional targets are realistic for a pilot |
| A-13 | The recovered oil per oil change defaults to 4 L, as in the brief, and can be changed per site |
| A-14 | Oily water has no default production value; it is based on what the car wash declares |
| A-15 | A vehicle carries one waste type at a time; vehicles with separate compartments are not handled in the MVP |

## 10. Dependencies

| Dependency | Needed for | Status |
|---|---|---|
| Map data and map tiles (OpenStreetMap proposed) | All maps | Provider for production not chosen; public tiles are unsuitable for heavy use |
| Road distances and travel times | FR-ROU-01, FR-ROU-06 | **Gap in the brief:** OR-Tools does not calculate these; a routing service is needed |
| Optimisation library (OR-Tools proposed) | F-09 | Proposed |
| SMS provider covering Algeria | FR-ACC-01 | Not chosen |
| Push notification service | F-12 | Not chosen |
| Historical collection data | F-08 | Not available; simulated for the demo |

## 11. Decisions and open questions

### Decisions made by the team

| ID | Decision | Effect on the product |
|---|---|---|
| DEC-01 | This is a service for government. Its use is expected to be enforced by the government, so bypassing it is not treated as a product problem | Site verification and the inactive-site list become Must, because enforcement needs to know who takes part |
| DEC-02 | Oily water from car washes is accepted, and a model or other mechanism estimates oil quality | New feature F-13; separate routes and totals |
| DEC-03 | A supervisor approves every route | A-05 confirmed |
| DEC-04 | For a forecast-only stop without the owner's confirmation, the supervisor decides | **Replaced by DEC-07** |
| DEC-05 | Workshops are not asked for their capacity | One container assumed: 200 L of oil, 1,000 L of oily water; more if they hold more. **Values to confirm** |
| DEC-06 | The workshop chooses a quality category; there is no prediction | No open data to train a model. A trained model stays a later step (FF-02) |
| DEC-07 | Collectors work only from requests entered by workshops | Forecasts are for the administration only |
| DEC-08 | Collectors choose their work from a shared list, first come first served | FR-TSK-10 to 13 |

**Limit of DEC-01:** the app shows registered sites that are inactive. It cannot see workshops that never register (OQ-20), and it applies no sanctions.

### Open questions

| ID | Question | Who can answer | Blocks |
|---|---|---|---|
| OQ-01 | Which legal texts are in force, and what records and approvals do they require? | Ministry of Environment, legal adviser | Launch |
| OQ-02 | Which government body runs the service and employs the collectors? | Team, sponsor | Roles, branding |
| OQ-03 | Who funds the product? | Team | Business case |
| OQ-04 | Use is required, but is the oil given free, bought, or collected for a fee? | Government body | Receipt content, FF-06 |
| OQ-05 | **Answered (DEC-02):** oily water is accepted. Still open: which facilities can receive it? | Treatment facility | F-07, W-16 |
| OQ-06 | **Answered (DEC-03):** a supervisor approves every route | — | — |
| OQ-07 | **Answered (DEC-04):** the supervisor decides | — | — |
| OQ-08 | What matters most when goals conflict: litres, distance or waiting time? | Supervisors | Optimisation |
| OQ-09 | How are routes really planned today? This should become the baseline | Collectors | FR-ROU-06 |
| OQ-10 | Where is the oil delivered, and does that place check the volume? | Government body | F-07, FF-01 |
| OQ-11 | Must site registration be verified, and with what documents? | Government body | FR-SIT-05 |
| OQ-12 | Which phones do collectors use, and does the employer supply them? | Government body | NFR-13 |
| OQ-13 | How long must records and personal data be kept, and what does Law 18-07 on personal data require? | Legal adviser | Privacy |
| OQ-14 | Which city is used for the demo? | Team | Demo data |
| OQ-15 | What are the official volumes of used oil produced and collected? | Naftal, ministry | Pitch figures |
| OQ-16 | Do real owners, collectors and officials confirm these needs? | Interviews | Whole concept |
| OQ-17 | **Answered as an assumption (DEC-01):** government enforcement prevents bypassing. Still open: which legal text and which body enforce it? | Government body, legal adviser | Pitch, launch |
| OQ-18 | Which checks can collectors do safely at the site, and which results matter to the facility? | Treatment facility, oil specialist | F-13 |
| OQ-19 | Must a vehicle be cleaned between oily water and used oil? | Government body, facility | BR-19, route planning |
| OQ-20 | Is there an official list of workshops to compare with registered sites? | Government body | Enforcement |

**Most important now:** OQ-18 (how quality is checked), OQ-05 (who receives oily water) and OQ-20 (how unregistered workshops are found).

## 12. Feature traceability

| Feature | Stories (04) | Flows (05) | Screens (07) |
|---|---|---|---|
| F-01 | US-G-01, US-G-03, US-G-16, US-C-01, US-A-01, US-A-03 | UF-01, UF-02, UF-13 | M-01 to M-04, M-06, M-07, W-01, W-02, W-19, W-22 |
| F-02 | US-G-02, US-G-14, US-S-09 | UF-01, UF-04, UF-13 | G-01, G-08, W-11, W-12 |
| F-03 | US-G-04 to US-G-07, US-G-11, US-G-13, US-S-08 | UF-03, UF-05, UF-09, UF-14, UF-15 | G-02 to G-05, G-09, W-10 |
| F-04 | US-G-08 to US-G-10 | UF-03, UF-04 | G-02, G-07 |
| F-05 | US-C-02 to US-C-04, US-C-07, US-C-08, US-C-11, US-C-12, US-C-14 | UF-06, UF-10 | C-01, C-02, C-06 to C-09 |
| F-06 | US-G-12, US-C-05, US-C-06, US-C-09, US-C-13 | UF-07, UF-14 | G-06, C-03, C-04, W-06 |
| F-07 | US-C-10, US-S-11 | UF-08, UF-11 | C-05, W-17 |
| F-08 | US-S-01, US-S-03, US-D-06 | UF-12 | W-07, W-12 |
| F-09 | US-S-02 to US-S-05, US-S-07, US-D-04 | UF-09, UF-10 | W-08, W-09 |
| F-10 | US-S-06, US-S-10, US-D-01 to US-D-03, US-D-05, US-D-07 to US-D-09 | UF-10, UF-11, UF-12 | W-03 to W-06, W-12, W-14, W-18 |
| F-11 | US-A-01, US-A-02, US-A-04, US-A-05 | UF-13 | W-13 to W-16, W-19 to W-21 |
| F-12 | US-G-06, US-G-15, US-C-02, US-S-11 | UF-03, UF-06, UF-11, UF-15 | M-05, W-17 |
| F-13 | US-G-17, US-C-15, US-S-12, US-D-10 | UF-01, UF-03, UF-07, UF-09, UF-11 | G-01, G-03, C-02, C-03, W-05, W-06, W-08 |
