# 01 — Project Overview

**Working title:** OILFLOW AI (from the project brief; not a confirmed brand)
**Document status:** Draft for team review
**Market:** Algeria

## How to read this package

These labels are used in all nine documents:

| Label | Meaning |
|---|---|
| **Confirmed** | Stated in the project brief |
| **Assumption (A-xx)** | Filled in to keep the specification complete; listed in [02, section 9](02_product_requirements.md#9-assumptions) |
| **Recommendation** | A suggested choice that the team may change |
| **Open question (OQ-xx)** | Needs a human answer; listed in [02, section 11](02_product_requirements.md#11-decisions-and-open-questions) |

Where the brief's long industry analysis differs from the later, shorter instructions about the three actors, **the later instructions win**.

### Vocabulary

| Term | Meaning |
|---|---|
| **Site** | Any workshop or business that produces used motor oil and is registered in the app |
| **Site owner** | The person responsible for a site. Uses the mobile app |
| **Collector** | A government-hired worker who drives to sites and collects the oil. Uses the mobile app |
| **Supervisor** | Government staff member who plans and follows collection. Uses the web dashboard |
| **Decision-maker** | Government staff member who reads results and reports. Uses the web dashboard |
| **Administrator** | Government staff member who manages accounts, vehicles and settings |
| **Facility** | A depot where routes start or a place where collected oil is delivered |
| **Request** | A site owner's demand for a collection |
| **Forecast** | The estimated oil available at a site on a future day |
| **Waste type** | Either **used oil** or **oily water** (mostly water contaminated with oil, typically from car washes) |
| **Quality estimate** | An indication of how clean a collected liquid probably is. It is not a laboratory result |
| **Readiness** | How ready a site is for collection: Not ready, Soon, Ready, Urgent |
| **Route** | An ordered list of stops assigned to one collector and one vehicle for one day |
| **Collection** | The record of oil actually taken from a site |
| **Drop-off** | The record of oil actually delivered to a facility |

## 1. Description and vision

OILFLOW AI connects the businesses that produce used motor oil with the government collectors who pick it up, and gives the government a clear view of the whole operation.

It has three parts:

1. **A mobile app for site owners**, who request a collection and follow it.
2. **A mobile app for collectors**, who receive a daily route on a map and record what they collect.
3. **A web dashboard for the government**, which shows what was collected, when, where and by whom, forecasts how much oil will be available, and proposes optimised routes based on that forecast.

**Vision:** every litre of used motor oil in Algeria has a known origin, a planned pickup and a recorded destination.

## 2. Problem statement

Used motor oil has value and is harmful when dumped. Today the collection network does not know where the oil is or when it will be ready.

| Who | Problem | Consequence |
|---|---|---|
| Site owners | No simple way to hand oil over and prove it was done properly | Oil accumulates, leaks, is dumped, or goes to informal buyers |
| Collectors | They travel without knowing the quantity waiting | Wasted trips, fuel and hours |
| Government | Records are scattered across calls, paper and spreadsheets | No clear picture of volumes, coverage or performance |
| Environment and community | Oil leaves the formal chain | Soil and water pollution, lost resource |

**Root cause:** an information gap. The oil exists, but nobody can see where, how much, or when.

These patterns come from the brief's analysis. They have **not yet been validated by interviews** with Algerian site owners, collectors or officials (OQ-16).

### Legal context

| Text | Subject | Relevance |
|---|---|---|
| Executive Decree 93-161 | Discharge of oils and lubricants into the natural environment | Dumping is regulated, so a legal route for disposal is needed |
| Executive Decree 93-162 (10 July 1993) | Conditions for recovering and treating used oils, including collection and storage conditions | Defines how collection should work |
| Executive Decree 04-88 (22 March 2004) | Treatment and regeneration of used oils | Defines holders, collectors and treatment facilities |

It is unclear which provisions of the 1993 texts are still in force after 2004. The full texts must be checked with the relevant authority before launch (OQ-01).

Sources: [Decree 93-161 (UNEP)](https://leap.unep.org/en/countries/dz/national-legislation/decret-executif-no-93-161-reglementant-le-deversement-des-huiles) · [Official Gazette no. 18, 24 March 2004](https://archive.gazettes.africa/archive/dz/2004/dz-government-gazette-dated-2004-03-24-no-18.pdf)

### Market size: do not quote yet

Public figures conflict. Press reports put Naftal's annual recovery anywhere from about 18,000 tonnes upwards, and some published numbers are clearly wrong by orders of magnitude. No figure should appear in a pitch or in the product until it is confirmed by Naftal or the ministry (OQ-15).

Source: [Algérie360 on Naftal's used-oil refinery project](https://www.algerie360.com/traitement-des-huiles-industrielles-usagees-naftal-va-realiser-une-raffinerie/)

## 3. Proposed solution

```mermaid
flowchart LR
    A[Site owner<br/>requests a collection<br/>and records activity] --> B[Forecast<br/>oil per site, 1 to 7 days]
    H[Collection history] --> B
    B --> C[Route optimisation<br/>volume, distance,<br/>truck capacity, hours]
    A --> C
    C --> D[Supervisor<br/>reviews and publishes]
    D --> E[Collector<br/>follows the route and<br/>records litres]
    E --> F[Drop-off<br/>at a facility]
    E --> G[Government dashboard<br/>what, when, where, by whom]
    F --> G
    E --> H
```

The key idea is that **routes are built from forecast oil, not only from today's requests**. A supervisor can see the likely route for several days ahead, before the requests arrive.

## 4. Objectives and expected outcomes

| ID | Objective | How it is measured |
|---|---|---|
| OBJ-1 | Make it easy for sites to hand over oil legally | Registered sites; requests per active site |
| OBJ-2 | Collect more oil per kilometre | Litres collected per km, compared with a baseline route |
| OBJ-3 | Serve requests reliably | Share of requests collected within the target time |
| OBJ-4 | Know what is collected, when, where and by whom | Share of collections with complete records |
| OBJ-5 | Anticipate oil availability | Difference between forecast and collected volume |

No percentage improvement is promised. Targets should be set after a pilot provides a baseline.

## 5. Target market and audience

### Sites that produce used motor oil

| Site type | French label | Expected source of oil | Note |
|---|---|---|---|
| Oil-change shop | Vidange | Engine oil changes | Core producer |
| General mechanic | Mécanicien | Servicing and engine repair | Core producer |
| Service station with a service bay | Station-service | Oil changes | Core producer |
| Dealership workshop | Concessionnaire | Scheduled servicing | Core producer, likely has records |
| Heavy-vehicle workshop | Atelier poids lourds | Trucks, buses, construction machines | Large volume per service |
| Fleet or transport depot | Parc roulant | In-house maintenance | Regular, predictable volume |
| Motorcycle workshop | Atelier motos | Small oil changes | Small volume |
| Agricultural machinery workshop | Machines agricoles | Tractors and harvesters | Seasonal, often remote |
| Scrapyard | Casse automobile | Draining of end-of-life vehicles | Often mixed fluids |
| Body shop | Tôlier | Occasional draining during repairs | Usually low volume |
| Car wash | Lavage | Oily washing water; oil only if it also does oil changes | **Oily water: see the note below** |
| Other | Autre | Free description | For generators, boats and similar |

Oil-change shops, body shops and car washes are **confirmed** in the brief. The others are an assumption based on "all types that discharge used oil" (A-02).

> **Oily water is accepted (decided, DEC-02).** Car-wash waste is mostly water, which is costly for treatment plants. The product therefore treats it as a separate waste type, never mixes it with used oil in a truck, counts its litres separately, and gives each collection a quality estimate.

### Government users

The public body that employs the collectors and oversees collection. Which body this is (ministry, wilaya, agency or public company) is open (OQ-02).

## 6. Value proposition

| For | Value |
|---|---|
| Site owners | A pickup requested in under a minute, clear status, and a receipt as proof of proper disposal |
| Collectors | One clear route each day, with fewer wasted trips |
| Government | Reliable records, a view of which sites take part, a view of what is coming, and better use of trucks and staff |
| Environment | More oil entering the formal chain |

## 7. Key differentiators

1. **Forecast-based routes.** The plan uses expected oil, not a fixed weekly tour.
2. **Optimised for useful litres, not only short distance.** Volume, truck capacity, opening hours and urgency all count.
3. **No sensors needed.** It works with phones and information people already have.
4. **Explained proposals.** The supervisor sees why each stop was chosen and stays in control.
5. **Traceability from site to facility.**
6. **Quality known early.** Each collection has a quality estimate before it reaches the facility.

## 8. Scope and boundaries

| In the MVP | Later | Out of scope |
|---|---|---|
| Site registration and requests | Refinery or treatment-plant dashboard | Refining processes |
| Stock estimates, activity records and a rule-based quality estimate | Laboratory results and a trained quality model | Sensors or other hardware |
| Collector route, map and records | AI assistant that answers questions | Certifying oil quality from photos |
| Drop-off records | Reading paper receipts automatically | Detecting illegal dumping |
| 1–7 day forecast and route planning | Several sites per owner | Payments |
| Government dashboard and records | Integrations with government systems | Issuing fines or sanctions |

## 9. Constraints

| Constraint | Status |
|---|---|
| Site owners must have a mobile app | Confirmed |
| Collectors are hired by the government | Confirmed |
| Collectors' tasks come from optimised routes based on location and quantity | Confirmed |
| Software only, no custom hardware | Confirmed |
| Hackathon demo may use simulated data for 30–50 sites in one Algerian city | Confirmed |
| No claim that AI identifies chemical contamination or solves illegal dumping | Confirmed |
| Use of the service is required by the government (DEC-01) | Confirmed by the team; legal basis to be checked (OQ-01) |
| Oily water is accepted and its quality is estimated (DEC-02) | Confirmed by the team |
| Interface in Arabic and French | Assumption (A-03) |

## 10. Known contradictions in the source material

| Topic | Analysis section says | Later instructions say | Used here |
|---|---|---|---|
| Who employs collectors | Independent companies | The government | Government |
| Who buys the product | Collectors and refineries, by subscription | Not stated | Government body, funding open (OQ-03) |
| Third interface | Refinery dashboard | Government dashboard | Government; refinery moves to later |
| Example working days | Monday–Friday | Not stated | Set per site; the Algerian weekend is Friday–Saturday |
