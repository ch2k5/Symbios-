# 11 — Business Model Canvas

**Document status:** Proposal for team discussion (B2G and B2B in parallel)
**Date:** 22 December 2026
**Builds on:** [10](10_business_model_and_market_research.md) and the team's government-buyer draft. Rendered version: [11_business_model_canvas.html](11_business_model_canvas.html); send-ready copy: [Qatra_business_model.html](Qatra_business_model.html); images in [design/](design/).

> **The state buys Qatra to follow every litre from the garage to its new life.** Qatra is the used-oil part of Algeria's national waste platform. Approved collectors and Naftal record every pickup in it, so the state sees real, measured data from the garage that drained the oil to the plant that reuses it. Two kinds of customer from day one: the state pays for the core it needs, and businesses pay for optional tools that earn them money. Garages never pay, and nobody pays to record what the law requires.

All prices are **hypotheses** to test with the wilaya directorate. Forecast results come from **simulated data**. DA = Algerian dinar, about 150 DA to the euro.

---

## 1. The canvas

| Block | Content |
|---|---|
| **Customer segments** | B2G: Ministry of Environment, starting with one wilaya environment directorate · B2B and users: Naftal and approved collectors (recording free, Qatra Pro paid) · Users: garages (oil-change shops, mechanics, service stations, heavy-vehicle workshops, car washes) · Users: receiving plants, which confirm what they receive · B2B: lubricant producers and importers (voluntary now, eco-organism later) · B2B: exporters and receiving plants needing certified batches |
| **Value propositions** | The whole circle traced, garage to truck to depot to plant · State: real, measured data instead of paper declarations and estimates; map of uncovered areas; data ready for the national platform (Law 25-02) · State: existing rules applied in practice (declarations and transport slips produced from records) · Collectors: fuller trucks, paperwork done · Lubricant producers: verified tonnes and reports proving their collection duty, evidence against counterfeit oil · Receiving plants: batches of known origin and quality · Garages: compliance made easy, disposal record created at each collection |
| **Channels** | Pilot agreement with one wilaya directorate, co-funded by UNDP / GEF SGP · Direct sale to the ministry with pilot results, then per-wilaya or national contract through public procurement · Collectors join through the authority (pilot agreement, later approval condition) · Garages join at the collector's first visit |
| **Customer relationships** | Pilot first, results measured with the directorate · Training and technical support · Explainable forecasts, staff decide · Personal data protected under Law 18-07 · Neutral by contract: same records for everyone, no payer can change them · Source-code escrow for the state · "Garage Vert" label |
| **Revenue streams** | Pilot grant via Youth LED Algeria · B2G: licence per wilaya (yearly), installation and training, maintenance and support, new waste modules · B2B collectors: Qatra Pro ~9,000 DA/truck/month · B2B exporters and plants: batch certificate ~1,000 DA/t · B2B producers: yearly reports now, per-tonne fee via eco-organism later |
| **Key resources** | Chain-of-custody record · Forecasting engine (simulated: 16.6% error vs 25.4% for owners' declarations) · Route optimisation (OR-Tools) · Apps (driver, web, WhatsApp/SMS; Arabic/French; offline) · Development team |
| **Key activities** | Map the pilot area's garages · Forecasts and routes · Legal records (decrees 05-315, 04-409) · Close the loop: plant confirms each batch · Training and maintenance |
| **Key partners** | Ministry of Environment, wilaya directorates, national waste agency (AND) · High Commission for Digitalisation · Naftal and approved collectors · Plants that close the loop: Sonatrach's announced regeneration plant, GICA cement plants, later battery and tyre recyclers · Lubricant producers and importers (future co-funders) · UNDP / GEF SGP with Youth LED Algeria · Map, hosting, SMS providers |
| **Cost structure** | Development team · Hosting, maps, SMS · Installation, training, support · Law 18-07 compliance and legal advice · Trucks, collection and payments to garages stay with collectors and the state |

**Rules:** the state licenses Qatra and owns all the data; we keep the software. Recording what the law requires is always free; businesses pay only for optional tools that earn them money. Never sell raw data; never buy or sell oil.

## 1b. B2G and B2B in parallel

| Who | Pays for | When | Why |
|---|---|---|---|
| Ministry and wilayas (B2G) | Licence, installation, support, waste modules | From the first contract | Real data, rules applied, national platform module |
| Collectors (B2B) | Qatra Pro: forecasts, routes, fleet reports | From the pilot (free during it) | Each half-empty trip avoided saves ~15,000 DA |
| Exporters and plants (B2B) | Batch certificates | From the first batches | Fewer rejected loads; ready export files |
| Lubricant producers (B2B) | Yearly reports; later a per-tonne fee | Voluntary now, required under the decree | Proof of their collection duty; less counterfeit oil |
| Garages; basic recording | Nothing | Always | The state asks them to record |

**Strong points:** two engines at once (state legitimacy plus business revenue that does not wait for a tender) · money that grows with recycling · no forced fee · state owns the data, we own the software, escrow protects the state · legal by design (approved companies collect, Qatra never touches oil so needs no waste approval, Law 18-07) · neutral records · plugs into the national platform · one platform for every garage waste.

**Legality (to confirm with a lawyer):** private collection is legal with a ministry approval (decrees 93-162, 04-88; transport under 04-409), illegal without · sale to the state goes through public procurement · producer fees are voluntary contracts until the decree · only aggregated data goes to business customers, personal data under Law 18-07 · Qatra is software only, so no collection approval is needed.

## 2. What changed from the team's draft

| Team's draft | Now | Why |
|---|---|---|
| Government only | B2G and B2B in parallel | Revenue does not stop if a budget is cut or a tender is slow |
| The government owns the solution | The state licenses Qatra and owns the data; code in escrow | A licence keeps the business alive; escrow removes the state's risk |
| Collectors are government-hired drivers | State buys Qatra; Naftal and approved private collectors use it | Matches how collection works in Algeria (relevance criterion) |
| Use enforced by the government (DEC-01) | Voluntary in pilot → approval condition → Law 25-02 decree | No text requires a specific platform today |
| Garages first in value propositions | Circular traceability first; garages last, as compliance made easy | Avoids inviting the bypass question |
| Channels listed apps | Channels are how we reach and sell; apps moved to key resources | Apps are product, not channels |
| University clubs, Kabadiwalla reference | Removed | Not key partners; jargon |
| Oil only | One visit, several wastes, with named receiving plants | Bigger contract for the state |
| Fewer wasted trips | Fuller trucks | Diesel is 31 DA/L, ~7% of a truck-day's cost |
| (missing) | Real data for the state; Law 18-07; data access rules | Published collection figures disagree by 2× |

## 3. Phases

| Phase | Time | What | Use of the platform |
|---|---|---|---|
| 0 Pilot | 0–6 months | 1 wilaya, 1–2 collectors, ~150 garages, grant | Voluntary, pilot agreement |
| 1 First contract | 6–18 months | Pilot wilaya licence + 3 more | Approval condition (lawyer to confirm) |
| 2 National module | 18–36 months | Module of the national platform; extra waste modules | Official under Law 25-02 decree |
| 3 All wilayas, EPR | When decree issued | 58 wilayas; eco-organism per-tonne fee; used cooking oil | — |

## 4. Economics (assumptions)

- Licence 4.0 M DA per wilaya per year (support included); installation 2.5 M DA per new wilaya.
- Year 3: revenue 43.8 M DA = B2G 31.5 (licences 24.0 for 6 wilayas, installation 7.5) + B2B 12.3 (batch certificates 5.0 for 5,000 t, Qatra Pro 4.3 for 40 trucks, producer reports 3.0 for 3 brands); costs 19.9 M DA (team of 6: 9.4; support staff: 2.5; hosting/SMS: 2.5; travel: 2.5; legal/18-07: 1.5; B2B sales and test kits: 1.5); operating result 23.9 M DA.
- Break-even ≈ 2 wilayas with B2B revenue, ≈ 5 without. All 58 wilayas ≈ 232 M DA a year before modules and per-tonne fees.
- Collectors' motivation before it is required: a truck-day costs ~15,100 DA, diesel only ~1,100 of it.

## 5. Data and Law 18-07

Ministry/AND see national totals and gaps; directorates see their wilaya; collectors their own routes; garages their own records; the eco-organism verified totals. Law 18-07 is Qatra's obligation: declare processing to the national data protection authority, keep data only as long as needed, host in Algeria. Raw data is never sold.

## 6. Waste streams and who takes them

| Waste | Taken by | When |
|---|---|---|
| Used motor oil | Sonatrach regeneration plant (announced), GICA cement plants (Meftah trials), export | Pilot |
| Oily water | Treatment facilities (to confirm) | Pilot |
| Oil filters | Scrap metal recovery | Phase 2 |
| Batteries | Eco-Recyclage (Aïn Ouassara); lead ingot exports banned | Phase 2 |
| Tyres | Road-surfacing firms, ENR project, GICA fuel study | Phase 2 |
| Used cooking oil | Biodiesel makers | Phase 3 |

Roads: raw used oil is not used in roads; re-refining residue goes into asphalt (≤ ~5%) once a re-refinery runs. Tyre rubber already goes into road surfaces.

## 7. Next steps

1. Meet the wilaya environment directorate about a pilot agreement.
2. Ask a lawyer: procurement route, data and escrow clauses, approval conditions, Law 18-07 declaration.
3. Talk to 2 lubricant brands about producer reports and a per-tonne fee.
4. Call 2 approved collectors (including the Qatra Pro price) and 1 exporter or cement plant (batch certificate price).
5. Contact GICA and Sonatrach about confirming received batches.
6. GEF SGP application with Youth LED Algeria; startup label.

Sources are listed in the HTML version.
