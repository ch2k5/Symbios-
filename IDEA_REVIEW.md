# Smart Waste Collection for Algeria: Idea Review & Improved Pitch

> Hackathon brainstorm → reviewed, fixed, and turned into something you can pitch and demo.

---

## 1. The problem, in numbers

| Fact | Number | Source |
|---|---|---|
| Household & similar waste produced per year | **~11 million tonnes** (2021, AND); older estimates 12.6–13 Mt | AND via Algérie360 / ministry study |
| Per person | **~0.68–0.8 kg / day** (up to ~1 kg in cities) | AND, TSA |
| Share actually **recycled** | **~10%** | AND |
| Share that ends up in landfills | **~82%** | academic study (MDPI 2024) |
| Projected waste by 2035 | **> 20 million tonnes / year** | Ministry of Environment |
| National target | **30% recycled by 2035** (so we need ~3× today's rate) | National strategy 2035 |
| Collection cost | **~3,000 DA / tonne** (Constantine, 2015 data, so more today) | SCIRP study |
| Commune budget spent on collection + transport | **~32% of operating budget** | SCIRP study |
| Value of the recycling we don't do | **~USD 412 M / year** (0.25% of GDP, 2015) | academic estimate |
| Bread thrown away | **~900 million baguettes / year** | Algérie360 |

**Rough maths for the pitch:** 11 Mt × 3,000 DA/t ≈ **33 billion DA a year just to collect and transport**, using the old 2015 cost. Cutting kilometres by even 15–20% is worth billions of DA. Communes are paying a third of their budget to drive trucks on fixed routes.

**The pain is not "nobody collects".** Urban collection coverage is already ~85–90%. The real problems are:
1. **Fixed routes, blind trucks.** Trucks visit empty bins and skip overflowing ones. The result is the *"msagmin"* (piled-up) spots you see everywhere.
2. **Almost no sorting**, so ~90% of the value is buried.
3. **No data.** Communes, Netcom/Extranet-type public operators and private contractors can't measure performance, so they can't improve it.

> ✅ Your instinct was right: optimisation plus sorting is the correct angle. What needs fixing is *how* you collect the data and *who pays*.

---

## 2. Review of your current brainstorm

| Your idea | Verdict | Why / fix |
|---|---|---|
| Route optimisation for garbage trucks | ✅ **Keep. This is the core.** | Proven elsewhere. Commonly reported savings are 20–40% in km and fuel (verify before quoting). Cheap to demo with OpenStreetMap + OR-Tools. |
| Fill-level sensor in every street bin | ⚠️ **Change it** | Smart-bin sensors are a crowded global market (Sensoneo, Enevo, Bigbelly…), so judges have seen it. In Algerian streets they'll get stolen or broken, and a commune won't pay for thousands of them. See §3 for the fix. |
| "Hide sensors so people don't steal them" | ⚠️ Partly | Hiding helps, but the real fix is **putting no hardware on the street at all** (§3A). |
| Start B2B (campuses, hotels, schools, big organisations) | ✅ **Keep. Smart.** | Controlled environment, someone accountable, a clear payer, and you can enforce sorting. Use it as the beachhead and go to communes later. |
| Sorting bin that opens only for the right material | ❌ Drop for streets / ⚠️ OK as a campus gadget | Material-detecting lids are expensive, fragile and slow. Simpler: colour-coded bins + rewards + checks at collection time. Keep it as a **wow demo**, not the business. |
| Bins lock automatically when full | ❌ **Drop** | In practice people dump the bag *next to* the locked bin, which is worse. A full bin should trigger **a pickup**, not a lock. |
| Battery-free sensors | ⚠️ Not needed | Low-power ultrasonic + ESP32 sleeping between readings lasts months on batteries, or use a small solar cell. Not worth the complexity. |
| Resident card ("kol wa7id mas2oul 3an ra3iyatih") | ⚠️ Change it | Per-person ID cards for bins are heavy, raise privacy issues, and won't be enforced. Do it per **building / business / campus unit** instead. |
| Compacting bins (squash the trash) | ❌ Drop for now | Solar compactor bins cost thousands of USD each. Way outside the Algerian budget. The trucks already compact. |
| "It seems to work only in organisations" | ✅ Correct insight | That's exactly why B2B goes first. Put it in the pitch as a deliberate strategy. |

---

## 3. The fixed solution: "sense the bins from the truck, not on the street"

### 3A. Data collection without street hardware (main innovation)
Instead of a sensor in each bin, **mount one phone or dashcam on each truck**:
- At every stop, the camera photographs the bin before pickup → a **CV model estimates fill level** (empty / ¼ / ½ / full / overflowing + "dumped outside").
- GPS logs the route, stop times and kilometres.
- After a few weeks you have the **fill history of every collection point** → a **prediction model** ("point #142 fills in 2.5 days, more on Fridays and during Ramadan") → tomorrow's **optimised route**.

**Why this wins:**
- Hardware cost goes from *thousands of bins* to *one phone per truck* (~150 trucks, not 10,000 bins).
- Nothing on the street, so nothing gets stolen.
- It also **audits the contractor**: proof of which points were really collected (communes care a lot about this).

### 3B. Two cheap extra data sources
1. **Citizen reporting**: WhatsApp bot or simple web form, "📸 + location". Overflow reports feed the model and a public map. Free, and it builds public pressure and engagement.
2. **Real sensors only where they're safe**: campuses, hotels, hospitals and malls get an ESP32 + ultrasonic sensor (~a few thousand DA) inside the bin lid. This ground truth also **calibrates the camera model**.

### 3C. Optimisation engine
- Network = OpenStreetMap road graph + collection points + depot + landfill/CET (centre d'enfouissement technique) + sorting centres.
- Daily **Vehicle Routing Problem with capacities & time windows** (Google OR-Tools).
- Only visit bins predicted ≥ 70% full, plus mandatory points (markets, hospitals).
- Outputs: driver route on a phone, km/fuel saved, overflow incidents avoided.

### 3D. Sorting and value (where the profit is)
- B2B sites get **sorted streams**: PET, cardboard, aluminium, organic.
- We **sell clean sorted material to recyclers** or connect them via the platform and take a commission. Clean, sorted, *regular* supply is what Algerian recyclers lack.
- Organic waste is the biggest share of Algerian household waste (often cited around half; verify). It can go to **composting** for farms, municipal green spaces and nurseries.
- Dashboard shows each site its sorting rate, tonnes diverted and CO₂ avoided, which is useful for **ESG / CSR reports** (hotels, multinationals, Sonatrach-type partners).

---

## 4. Business model: who pays?

| Customer | What they get | How we charge |
|---|---|---|
| **Universities, hotels, hospitals, malls, industrial zones** (beachhead) | Sensors + sorting bins + dashboard + optimised pickup | Monthly subscription per site + setup fee |
| **Private collection contractors** | Route optimisation + proof-of-service | SaaS per truck / month |
| **Communes / EPIC operators (Netcom, Extranet-type)** (phase 2) | City-wide prediction, routing, contractor audit, citizen map | Annual licence, or **share of savings** (we take X% of the fuel/km saved, so it's zero-risk for them) |
| **Recyclers** | Regular, clean, traceable supply | Commission per tonne |

**Value proposition in one line:**
> *"Same trucks, fewer kilometres, no more overflowing bins, and the waste becomes a revenue stream instead of a cost."*

### Go-to-market
1. **Pilot**: one university campus (yours!). Sensors + sorting + route. Measure before/after for 1 month.
2. **Scale B2B**: hotels and hospitals in one wilaya.
3. **One pilot commune** with truck cameras only, sold on "share of savings".
4. Align with the government's sorting pilots in selected wilayas and the 2035 target of 30% recycled. You become the **data layer** they need to measure it.

---

## 5. Other ideas worth considering (alternatives or add-ons)

1. **Recyclables marketplace for informal collectors.** Thousands of informal pickers already collect plastic and metal. An app connecting them to recyclers with fair, transparent prices would give more income, more recycling and more traceability. Very little hardware needed.
2. **Bread / food-waste loop.** 900 M baguettes thrown away a year. Collect stale bread from bakeries and households and turn it into animal feed or compost. Strong emotional story for the pitch.
3. **"Netroc" points**: drop-off points where people bring sorted waste and get mobile credit or points (Djezzy / Mobilis / Ooredoo partnership). This tackles the motivation problem.
4. **Illegal dump detection** from citizen photos plus satellite/drone images, giving communes a priority clean-up map.

> **Recommendation:** keep **3A + 3C as the core**, with the B2B sorting (3D) as the money-maker. Add idea 1 or 3 as a "future roadmap" slide.

---

## 6. What to build for the hackathon demo (realistic in 24–48 h)

| Part | Tech | Effort |
|---|---|---|
| Map of a real Algiers/your-city neighbourhood with ~50 simulated bins | OpenStreetMap + Leaflet | Low |
| Fill-level simulation + simple prediction (moving average / regression) | Python | Low |
| Route optimisation: fixed route vs optimised, shown side by side with km saved | OR-Tools VRP | Medium |
| Dashboard: km saved, overflows avoided, tonnes sorted, DA saved | React (you already have a React setup) | Medium |
| **Physical prototype**: one bin with ESP32 + HC-SR04 ultrasonic sensor updating the map live | Arduino/ESP32 | Medium, but a huge wow effect on stage |
| Fill-level classifier on bin photos (optional) | Small pretrained model fine-tuned on a few photos you take | High, so only if time allows |

**Killer demo moment:** fill the physical bin on stage → the map turns red → the route recalculates live → "km saved: 23%".

---

## 7. Pitch structure (5 min)
1. **Hook**: photo of a *msagmin* corner + "11 million tonnes a year, 10% recycled, a third of commune budgets spent on trucks driving blind."
2. **Root cause**: fixed routes, no data, no sorting.
3. **Solution**: truck-eye data + prediction + optimised routes + B2B sorting.
4. **Live demo.**
5. **Business model**: B2B subscriptions → communes on share-of-savings → recycler commissions.
6. **Impact**: km/fuel/CO₂ saved, recycling rate, jobs (pickers, sorting).
7. **Roadmap & ask**: pilot campus → wilaya → national, aligned with the 2035 target.

---

## Sources
- [Algérie360: ~11 Mt/year, 54% treated, only 10% recycled (AND)](https://www.algerie360.com/environnement-10-seulement-des-dechets-sont-recycles-en-algerie/)
- [Algérie360: more than 10 Mt of household waste per year](https://www.algerie360.com/plus-de-10-millions-de-tonnes-de-dechets-menagers-generes-chaque-annee-le-recyclage-peine-a-se-developper/)
- [TSA: waste production reaches ~1 kg per inhabitant](https://www.tsa-algerie.com/algerie-la-production-de-dechets-atteint-1-kg-par-habitant/)
- [Radio Algérie: sorting pilot in three wilayas](https://news.radioalgerie.dz/fr/node/11974)
- [Algérie360: 900 million baguettes thrown away per year](https://www.algerie360.com/les-algeriens-jettent-chaque-annee-900-millions-de-baguettes-de-pain/)
- [SCIRP: MSW management in Constantine (cost/tonne, 32% of budget)](https://scirp.org/journal/paperinformation?paperid=73619)
- [MDPI Sustainability 2024: Algeria waste life-cycle study (82% landfilled)](https://www.mdpi.com/2071-1050/16/16/6930)
- [Sweep-Net / RETech: Algeria country profile (85–90% urban collection coverage)](https://www.retech-germany.net/fileadmin/retech/05_mediathek/laenderinformationen/Algerien_RA_ANG_WEB_0_Laenderprofile_sweep_net.pdf)
- [ZBW working paper: ministry study (13 Mt in 2018, >20 Mt by 2035)](https://www.zbw.eu/econis-archiv/bitstream/11159/4062/1/WP2020-03.pdf)

> ⚠️ Figures marked "verify" (route-optimisation savings %, organic share) are commonly cited ranges. Double-check them before you put them on a slide. Collection cost is from 2015 data, so present it as a *conservative* estimate.
