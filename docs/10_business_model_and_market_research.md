# 10 — Business Model and Market Research

**Document status:** Proposal for team discussion
**Date:** 22 December 2026
**Replaces:** the funding gap in OQ-03, and challenges DEC-01 and the "government-hired collector" vocabulary in [01](01_project_overview.md)

---

## 0. Summary

1. **Our documents describe collectors as government employees, and that is wrong for Algeria today.** Used oil is collected by **Naftal** (a Sonatrach subsidiary), mostly through its service stations, and by **a small number of private companies approved by the Ministry of Environment**. Informal buyers take the rest. The government regulates and inspects, but it does not drive the trucks.
2. **Garages already have a reason to use us: inspectors ask them for proof of disposal.** A garage owner told El Watan that inspectors "come and demand the sale slips for the oil". A digital receipt that holds up in an inspection is a stronger reason to adopt than "it is convenient".
3. **Right now the bottleneck is downstream, not routing.** Since 2023, export needs an authorisation for every shipment, and Algeria has no regeneration plant running. Collectors' tanks are full and some stopped buying in 2025. The pitch has to say so plainly. The jury scores "potential and unintended consequences".
4. **Recommended model: a neutral traceability and operations platform for approved collectors, with a read-only view for the regulator.** It moves through three phases:
   - **Phase 1:** collectors pay a subscription (B2B). Naftal is the anchor client to aim for.
   - **Phase 2:** a pilot in one wilaya, funded by a grant (UNDP / GEF SGP, who back this hackathon), with the wilaya environment directorate as the public partner.
   - **Phase 3:** a future lubricant eco-organism pays per verified litre. Law 25-02 (2025) created the legal basis for one.
5. **Bypassing stops being a risk if we charge for the workflow and the legal record, not for the match.** If the collector pays per truck, a garage and collector who "go around us" gain nothing. The receipt only exists inside the platform.

---

## 1. What the Algerian used-oil chain really looks like

### 1.1 Volumes (cite with source; still to be confirmed by the ministry, see OQ-15)

| Figure | Value | Source |
|---|---|---|
| Lubricants consumed per year | ~180,000 t | El Watan, Sept. 2025, citing national waste agency reports |
| Used oil generated per year | 90,000–110,000 t | Same |
| Share formally collected | 20–25% | Same |
| Naftal collection | ~15,000 t/yr (the Energy Minister has also cited 18,000 t) | El Watan; Algérie360 |
| Local regeneration capacity | None running | El Watan |

**What this means:** roughly 70,000–85,000 tonnes a year leave the formal chain. That is the gap we address.

### 1.2 The actors as they are

| Actor | Who they are | What they want | Tech level |
|---|---|---|---|
| **Garage / vidange** | Thousands of small workshops | Space for their drums, proof for inspectors, sometimes a few dinars | WhatsApp, Facebook |
| **Naftal** | State company, collects through its stations, sells by international tender for export | Volume, compliance, a public image | Corporate IT |
| **Approved private collectors** | A few SMEs on the Ministry of Environment's approved list (for example Futur World's Oil in Ouled Moussa, active since 1998, with contracts with Cevital, Tosyali, Lafarge and GICA) | Supply, fewer empty trips, export or regeneration permits, faster payment | The manager uses a PC; the drivers use phones |
| **Informal buyers** | Individuals with vans who buy for fuel, resale or, in the worst cases, counterfeit rebottling (workshops reported in Arzew) | Cheap oil | Phone |
| **Regulator** | Ministry of Environment, wilaya environment directorates (inspectors) | Proof that hazardous waste is tracked, reporting data | Office software |
| **Exporters / future regenerators** | Naftal; private firms waiting for approval | A stable stock of known quality | Corporate |

### 1.3 Pain points we can prove (with quotes)

- **Garage:** "Je n'ai plus où stocker les huiles de vidange." (Dellys garage owner; collection went from weekly to nothing for a month)
- **Garage, compliance:** "Il y a des inspecteurs qui viennent parfois nous exiger des bons de vente des huiles."
- **Collector, stock:** "Nos bacs et nos citernes sont pleins."
- **Collector, cash:** "On attend parfois des mois pour être payés."
- **Exporter:** "Cela fait deux ans qu'on n'a pas exporté." (the 2023 per-shipment authorisation)

### 1.4 The legal hooks (to check with a lawyer, OQ-01)

| Text | What it gives us |
|---|---|
| Decree 93-162 (1993), Decree 04-88 (2004) | Used-oil collection and treatment must go through approved channels |
| Decree 05-315 (2005): declaring special hazardous waste | Holders must declare. Our receipts and records can feed that declaration |
| Decree 04-409 (2004): transport of special hazardous waste | Transport needs authorisation and tracking. That is a digital tracking slip (bordereau) |
| Decree 19-10 (2019): export of special hazardous waste | Each export needs proof of origin and volume. Traceable batches can shorten the file |
| **Law 25-02 (Feb. 2025)**, amending Law 01-19 | Creates **extended producer responsibility (EPR)** and **eco-organisms**, and a **national waste information and mapping system** (art. 5 bis 1). In April 2026 the minister announced a national digital platform for tracking waste, to be built with the High Commission for Digitalisation |
| Law 13-01 (hydrocarbons) | Classes regeneration as refining, which is reserved to Sonatrach. This is why no private regeneration plant exists |

**Strategic reading:** the state has said it wants a national digital tracking system. We should not compete with it. We should be **the used-oil module that feeds it**, already tested in the field.

---

## 2. What other countries did

| Country | Model | Who pays | Collectors | Results | Lesson for us |
|---|---|---|---|---|---|
| **Italy: CONOU** | EPR consortium, running since the 1980s | A contribution on every tonne of lubricant sold (cut from €110/t to €70/t in 2021) | **58 private concessionaire companies** | Collection = 47% of lubricant consumption (close to all collectable oil); 98% of it regenerated | The state sets the rules, private collectors do the work, lubricant sellers fund it. Collectors stay private |
| **France: Cyclevia** | EPR eco-organism since 2022 | Eco-contributions from lubricant marketers | Approved private collectors; **free collection** for garages | 65.4% collection, 78% regeneration (2023) | The garage pays nothing. A removal slip (bon d'enlèvement) with quantity and quality is mandatory. In Guadeloupe it reaches **informal garages** through free drop-off points |
| **South Africa: ROSE Foundation** | Voluntary industry body | Levy of about 10 cents per litre of new oil | Private collectors, who get **incentives per volume collected**, plus training and equipment | Long-running, no government levy | Pay collectors for results, not for running costs. A yearly **collectors' roadshow** for awareness |
| **Tunisia: SOTULUB / Eco-Zit** | Regenerator (SOTULUB) partnered with a fuel distributor (Agil) | Value of the regenerated oil | SOTULUB plus Agil service stations as drop-off points | ~30% of the regenerable oil (2018) | A **label** (Eco-Zit), and **stations as collection points**, the same role Naftal stations could play. Fights "unfair competition" from informal buyers |
| **Morocco** | Framework still being written | — | Mostly informal | Only ~16% of professional used cooking oil collected | The plan is to **bring informal buyers into the chain**, not fight them |
| **India: Used Oil India** | Private app | Pickup service | Platform collectors | Garages, restaurants, industry | **The closest product to ours:** pickup request, digital weighing, **receipt with a GPS stamp**, audit trail |
| **India: Kabadiwalla Connect** | Social enterprise | Started on a WEF grant; later sells software and services to cities and producer responsibility organisations | Brings informal scrap dealers into the chain | Mapped thousands of informal actors | **Map first, then integrate.** Grant money, then B2B and B2G. That fits our "collectors are few and low-tech" problem |

**The pattern across the countries that succeeded:** the state writes the rules and inspects, private collectors operate, and lubricant producers pay through EPR. Collection is free or paid to the garage. Proof of disposal is mandatory. No successful country made collectors civil servants.

---

## 3. The three options the team is weighing

| | A. Pure B2G (government runs the collectors) | B. Pure private marketplace | **C. Hybrid (recommended)** |
|---|---|---|---|
| Who pays | Ministry or wilaya | Garages or collectors, per transaction | Collectors by subscription, then grant-funded pilot, then eco-organism |
| Matches reality? | No. Collectors are Naftal and private firms | Partly | Yes |
| Sales cycle | Very long, tender, political | Short | Short at first, longer later |
| Bypass risk | "Solved" by enforcement, which does not exist yet | **High**: once garage and collector meet, they leave | Low: the value is in the record, not the match |
| Scale of revenue | One big contract, or nothing | Small: there are few collectors | Grows with the EPR scheme |
| Fit with Law 25-02 | Good | Weak | Very good: it can become the eco-organism's verification tool |

### Why pure B2G is fragile
- It assumes that a government body employs collectors, and none does.
- It assumes enforcement (DEC-01), but there are no sanctions or rules naming our tool.
- The ministry has announced its own national platform, so we would be pitching to the people building the competitor.

### Why a pure marketplace is fragile
- There are few collectors, so per-transaction fees do not add up.
- Disintermediation: after the first pickup, the collector gives the garage their phone number.
- Garages are not used to paying for disposal.

---

## 4. Recommended model in detail

### 4.1 Positioning

> **Qatra is the digital tracking slip for used oil in Algeria.** Every litre goes from the garage to the collector to the depot and then to export or regeneration, with a record that inspectors, exporters and the future eco-organism can trust.

Routing and forecasting stay, but as the reason collectors use it every day, not as the headline.

### 4.2 Who pays, and when

| Phase | Time | Customer | What they pay for | Price idea (to test) |
|---|---|---|---|---|
| 0 | Hackathon to 6 months | **Grant** (GEF SGP, UNDP Algeria, startup programmes) | Pilot in one wilaya: map the garages, onboard 1–2 collectors | Grant |
| 1 | 6–18 months | **Approved collectors** (private SMEs, then Naftal regions) | Routes, forecasts, digital receipts, a ready-made file for regulators and export applications | Monthly subscription per truck, plus a free tier for the smallest collectors |
| 2 | 12–24 months | **Wilaya environment directorate / ministry** | Read-only regulator dashboard and data feed into the national waste platform (art. 5 bis 1) | Licence or service contract, ideally after the pilot proves the value |
| 3 | When the EPR decree for lubricants exists | **Lubricant eco-organism** (funded by Naftal Lubrifiants and private brands) | **Verification per litre**: proof that a litre was really collected, so incentives are paid on real volume (the ROSE / CONOU logic) | A small fee per verified litre |
| Side | Any time | **Lubricant brands** | Anti-counterfeit evidence: used oil that is tracked is not rebottled and sold as new | Sponsorship or data partnership |

### 4.3 How we deal with bypassing

| Risk | Answer |
|---|---|
| Garage and collector deal by phone | We do not charge per pickup. The collector pays per truck, so a phone call costs us nothing |
| The garage needs a receipt anyway | The receipt (with QR code, time, place and litres) is produced only by the platform, and it is what inspectors ask for |
| The collector skips logging | Their regulator report and export file come from the logs: no log, no proof of volume |
| Informal buyers | Offer them a role: register as **sub-collectors** who deliver to an approved collector (Morocco's planned approach). This turns a competitor into supply |

### 4.4 How we onboard actors who are not tech-savvy

- **The driver onboards the garage, not the garage itself.** On the first visit, the driver sticks a **QR sticker on the drum** and registers the garage in 30 seconds. The garage owner only confirms with their phone number.
- **WhatsApp first for garages.** "Send 1 when your drum is full" through a WhatsApp Business bot or SMS. The app is optional. (This changes the assumption that every site owner must have the app, A-04.)
- **Three-button driver app:** next stop, litres, done. It works offline (already in the spec).
- **The collector manager uses the web dashboard.** These are the real "supervisors", not ministry staff.
- **A field survey before launch** (the Kabadiwalla lesson): two students and one collector map every vidange in one commune in a week. That gives the pilot's baseline and fills OQ-09 and OQ-16.

### 4.5 What changes in our documents

| Current text | Proposed change |
|---|---|
| Collector = "government-hired worker" | **Approved collector**: a driver working for Naftal or a ministry-approved private company |
| Supervisor / administrator = government staff | **Collector company dispatcher and manager** |
| Decision-maker = government | **Regulator (read-only)**: the wilaya environment directorate. A new, lighter role |
| DEC-01: use is enforced by government | **Use is driven by proof of disposal**, which inspectors already ask for. Enforcement is a bonus, not a requirement |
| OQ-03: who funds? | Answered by section 4.2 |
| Site owners must have the app | App **or** WhatsApp/SMS. The driver can register a site |

---

## 5. Awareness: build it into the product

The hackathon has an "Awareness" track, and awareness drives supply.

| Audience | Action | Inspired by |
|---|---|---|
| Garages | **"Garage Vert" label**: a certified-garage sticker and a public map. Car owners can choose a garage that disposes properly | Eco-Zit label (Tunisia), "certified" collectors (ROSE) |
| Garages | A monthly SMS summary: "You recycled 240 L this year, the same as protecting X m³ of water" | Behavioural nudges |
| Car owners | A QR code on the receipt the garage gives the customer: "Your old oil was collected properly" | Used Oil India GPS receipt |
| Car owners doing their own oil change | A map of **drop-off points at Naftal stations** | Agil stations (Tunisia), Guadeloupe drop-off points (France) |
| Collectors | A yearly roadshow or meeting; the platform shows them their impact | ROSE roadshow |
| Schools / universities | Use the anonymised open data (litres collected per wilaya) in environment clubs | — |
| Public | Facts on the dangers. *"One litre can pollute 1,000 m³ of water"* is widely cited in the Algerian press; quote it as a commonly cited estimate | El Watan |

---

## 6. Unintended consequences to state in the pitch (jury criterion 5)

| Consequence | Mitigation |
|---|---|
| We collect more oil, but export is blocked and tanks are full, so the pressure moves to collectors | Show this honestly. Clean, traceable data helps exporters get per-shipment authorisations and supports the case for local regeneration (reform of Law 13-01) |
| Informal buyers lose income | Offer them a sub-collector role |
| Collectors feel watched | Position is recorded only at events (already in the spec); the company owns its data |
| Data could be used to punish small garages | Phase 1 is about service, not sanctions; inspectors get aggregate data |
| Duplicating the ministry's national platform | Build an open data export (API) so we feed it instead of replacing it |

---

## 7. Jury criteria and where this document answers them

| Criterion (symbiose.youthled.org/en/rules) | Our answer |
|---|---|
| 1. Relevance to Algeria | Real volumes, quotes from Algerian collectors and garages, Algerian law (25-02) |
| 2. Innovation or adaptation | Adapts the CONOU, Cyclevia and ROSE models and the Used Oil India receipt to Algeria |
| 3. Working demo | Already planned (30–50 simulated sites) |
| 4. Scientific evidence | Sourced figures (section 1), forecast method, honest limits |
| 5. Potential and unintended consequences | Section 6 |
| 6. Next steps | Section 4.2 phases and section 8 |

---

## 8. Next steps (to validate quickly)

1. **Call 2–3 approved collectors** from the ministry's 2024 list. Ask how they plan routes today, how many trucks they run, and whether they would pay per truck.
2. **Visit 10 vidanges** in the demo city. Ask what happens to their oil, whether inspectors have asked for slips, and whether they would use WhatsApp.
3. **Ask the wilaya environment directorate** what proof they accept from garages.
4. **Apply to GEF SGP Algeria** (via the Youth LED network) for the pilot.
5. **Follow the Law 25-02 implementing decrees**: the lubricant EPR decree is our Phase 3 trigger.

---

## Sources

- [El Watan: collectors call on the authorities (4 Sept. 2025)](https://elwatan.dz/recuperation-et-stockage-des-huiles-usagees-les-collecteurs-interpellent-les-autorites/)
- [El Watan: tonnes of used oil may end up in nature (29 Sept. 2025)](https://elwatan.dz/des-tonnes-dhuiles-de-vidange-risquent-de-se-retrouver-dans-la-nature-une-veritable-menace-pour-lenvironnement/)
- [Ministry of Environment: list of approved collectors, 2024 (PDF)](https://www.me.gov.dz/wp-content/uploads/2024/05/liste-collecteurs-2024.pdf) (not opened during this research: certificate error)
- [Algérie360: Naftal used-oil refinery project](https://www.algerie360.com/traitement-des-huiles-industrielles-usagees-naftal-va-realiser-une-raffinerie/)
- [Algérie360: clandestine workshops rebottling motor oil in Arzew](https://www.algerie360.com/des-ateliers-clandestins-auraient-ete-localises-a-arzew-et-mettent-en-bouteille-des-huiles-moteurs-trafiqueesla-maffia-des-lubrifiants-sinstalle/)
- [Law 25-02, Official Journal no. 12, 2025 (PDF)](https://bet-khatraoui-abdessamie.com/wp-content/uploads/2025/02/Loi-25-02-modifiant-et-completant-la-loi-01-19-relative-a-la-gestion-des-dechets.pdf) · [Radio Algérie: law published](https://news.radioalgerie.dz/fr/node/60689) · [Radio Algérie: redefining waste as a resource](https://news.radioalgerie.dz/fr/node/58695) · [UNEP LEAP: Law 25-02](https://leap.unep.org/en/countries/dz/national-legislation/loi-ndeg-25-02-du-21-chaabane-1446-correspondant-au-20-fevrier)
- [APS: minister on the national digital waste platform](https://www.aps.dz/fr/algerie/sante-et-environnement/mnkk7dso-krikou-souligne-l-importance-de-la-plateforme-numerique-de-suivi-de-la-gestion-et-de-la-valorisation-des-dechets)
- Hazardous waste decrees via FAOLEX: [alg43523](https://faolex.fao.org/docs/pdf/alg43523.pdf), [alg200194](https://faolex.fao.org/docs/pdf/alg200194.pdf)
- [Renewable Matter: CONOU, a winning EPR model](https://www.renewablematter.eu/en/Used-Oils-CONOU-Winning-Model-EPR) · [Agenzia Nova: CONOU 2022 budget](https://www.agenzianova.com/en/news/the-conou-assembly-approves-the-2022-budget/) · [Il Sole 24 Ore: record collection 2025](https://en.ilsole24ore.com/art/lubricating-oils-record-collection-in-2025-195000-tonnes-AICYsvoD)
- [French Ministry of Ecology: used oils](https://www.ecologie.gouv.fr/huiles-usagees) · [ADEME: LUB EPR scheme](https://filieres-rep.ademe.fr/en/filieres-REP/filiere-LUB) · [Cyclevia in Guadeloupe (PDF)](https://www.guadeloupe.developpement-durable.gouv.fr/IMG/pdf/cp_cyclevia_guadeloupe_091023.pdf)
- [Engineering News: how South Africa manages used oil (2026)](https://www.engineeringnews.co.za/article/from-generator-to-recovery-how-south-africa-manages-used-oil-2026-07-14) · [ROSE levy (acts.co.za)](https://www.acts.co.za/national-environmental-management-waste/n5535_addendum_d_international) · [BusinessTech: ROSE collectors roadshow](https://businesstech.co.za/news/industry-news/833260/from-waste-to-wealth-rose-foundation-ceo-champions-a-greener-future-at-the-rose-foundation-annual-oil-collectors-roadshow/)
- [Kapitalis: Eco-Zit, Agil and Sotulub](https://kapitalis.com/tunisie/?p=373763) · [WebManagerCenter: 48,000 t of lubricants in Tunisia](https://www.webmanagercenter.com/2018/06/04/420739/environnement-48-mille-tonnes-dhuiles-de-lubrification-raffinees-en-tunisie/)
- [Finances News Hebdo: used cooking oil in Morocco](https://fnh.ma/article/actualite-economique/huiles-alimentaires-usagees-un-manque-a-gagner-de-1-md-de-dh)
- [Used Oil India](https://usedoilindia.com/) · [Used Oil India FAQ](https://usedoilindia.com/faq)
- [ITU: Kabadiwalla Connect](https://www.itu.int/en/myitu/News/2021/07/29/16/51/Digital-solution-India-waste-pickers-Kabadiwalla-Connect) · [NextBillion: technology and informal waste pickers](https://nextbillion.net/from-trash-to-resource-how-technology-can-help-informal-waste-pickers-solve-indias-recycling-problem)
- [SYMBIOSE hackathon rules and jury criteria](https://symbiose.youthled.org/en/rules)
