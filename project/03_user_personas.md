# 03 — User Personas

> These personas are **working hypotheses**. The roles are confirmed in the brief, but their details have not been validated by interviews (OQ-16). Each persona ends with questions to check.

| ID | Persona | Type | Uses |
|---|---|---|---|
| P-1 | Oil-change shop owner | Primary | Mobile app |
| P-2 | Occasional producer (body shop, car wash) | Secondary | Mobile app |
| P-3 | Government collector | Primary | Mobile app |
| P-4 | Collection supervisor | Primary | Web dashboard |
| P-5 | Government decision-maker | Secondary | Web dashboard |
| P-6 | Administrator | Secondary | Web dashboard |

Refinery staff are not a persona because they have no access in the MVP (FF-01).

---

## P-1 — Oil-change shop owner

> "My drums are nearly full. I need to know if someone is coming this week or not."

| | |
|---|---|
| **Profile** | Owns or runs an oil-change shop or general workshop with one to five workers. Also stands for service stations, dealerships and heavy-vehicle workshops |
| **Goals** | Free up storage space; avoid trouble over disposal; spend as little time as possible on it |
| **Motivation** | A clean, uninterrupted workshop; meeting the government requirement (DEC-01), with a receipt as proof |
| **Needs** | A very short request; a clear expected date; a receipt |
| **Pain points** | Does not know when anyone will come; small quantities may be ignored; unsure what the rules require |
| **Technical familiarity** | Comfortable with calls, WhatsApp and Facebook; little patience for long forms |
| **Context** | Standing in a noisy workshop, dirty or gloved hands, bright daylight, frequent interruptions, basic Android phone |
| **Typical use** | Opens the app one to three times a week, for under a minute. Rarely records daily activity without a reason |

**Accessibility:** large buttons, few typed fields, strong contrast for sunlight, simple words. Some users may read slowly, so icons always accompany text and never replace it.

**Design consequences**
- The request can be sent from the home screen with the volume already filled in.
- Recording activity is optional and takes a few taps. The forecast must still work without it.
- The next expected event is always visible.

**To validate:** What happens to the oil today? If it is sold, how would the owner react to a required service? (OQ-04, OQ-17)

---

## P-2 — Occasional producer

> "I only have a little oil from time to time. Is it worth calling anyone?"

| | |
|---|---|
| **Profile** | Body shop, car wash, motorcycle workshop or scrapyard where used oil is a side effect of the main work |
| **Goals** | Get rid of small or mixed quantities without hassle |
| **Motivation** | Avoiding smells, spills and complaints |
| **Needs** | To know if their waste is accepted; to describe it without technical knowledge |
| **Pain points** | Too little oil to interest a collector; oil often mixed with water or other fluids; no proper container |
| **Technical familiarity** | Similar to P-1 |
| **Context** | Wet or dusty workplace; the app is used only when the container is full |
| **Typical use** | Once or twice a month or less. May forget how the app works between visits |

**Accessibility:** as P-1. Screens must be understandable without remembering earlier use.

**Design consequences**
- "I don't know" is always a valid answer about mixing.
- Small volumes are accepted without discouraging messages.
- Oily water is accepted (DEC-02). The app asks for the waste type in plain words, such as "Oil" or "Dirty water with oil".
- A poor quality estimate is never shown as a fault of the owner.

**To validate:** How much oil do these businesses really produce? Is oily water their main problem?

---

## P-3 — Government collector

> "Tell me where to go, how much is there, and let me get on with it."

| | |
|---|---|
| **Profile** | Government employee who drives a collection vehicle and handles the oil |
| **Goals** | Finish the route on time; avoid wasted trips; have proof of the work done |
| **Motivation** | A predictable day; fair recognition when a stop fails for reasons outside their control |
| **Needs** | A clear stop order, reliable addresses, contact numbers, remaining capacity, quick recording |
| **Pain points** | Closed sites, wrong addresses, less oil than announced, poor signal, paper forms |
| **Technical familiarity** | Uses a smartphone and navigation daily; may be wary of being monitored |
| **Context** | In and out of a vehicle, gloves, oil on hands, sunlight, weak connection. **Must not use the app while driving** |
| **Typical use** | All day, in many short moments: check the next stop, navigate, record, continue |

**Accessibility:** very large main action, readable at arm's length, one-handed use, vibration as well as sound for new information.

**Design consequences**
- The next stop always comes first.
- Everything works offline, and the app clearly shows what has not yet been sent.
- Position is saved only when an event is recorded, and the app says so.
- Missed-stop reasons are quick to choose and neutral in tone.
- Quality checks take a few seconds and never require the collector to touch or deliberately smell the liquid.

**To validate:** Do collectors work alone or in pairs? How is volume measured? Are phones supplied? (OQ-09, OQ-12)

---

## P-4 — Collection supervisor

> "I want to see tomorrow's plan, understand it, fix what's wrong, and send it."

| | |
|---|---|
| **Profile** | Government operations staff responsible for the collectors and vehicles in an area |
| **Goals** | Serve requests on time; use vehicles well; prevent overflowing sites |
| **Motivation** | Fewer emergencies and complaints; decisions that can be justified |
| **Needs** | Forecast by day and area; a route proposal with reasons; the ability to change it; alerts that matter |
| **Pain points** | Planning through phone calls and habit; learning about problems too late; doubts about automatic decisions |
| **Technical familiarity** | Good with office software; not a data specialist |
| **Context** | Office computer, often interrupted, sometimes planning several days at once |
| **Typical use** | Daily: morning check, follow the day, prepare the next plan in the afternoon |

**Accessibility:** full keyboard use, readable tables, status never shown by colour alone, a list alternative to every map.

**Design consequences**
- Every proposal shows its reasons, and changes immediately show their effect.
- Forecasts show their confidence.
- Nothing reaches a collector until it is published.

**To validate:** How is planning done today? How much local knowledge would the system miss? (OQ-08, OQ-09)

---

## P-5 — Government decision-maker

> "How much did we collect, where are the gaps, and is it improving?"

| | |
|---|---|
| **Profile** | Manager or environment official who oversees results across an area |
| **Goals** | Measure progress; find areas that are poorly covered; justify budgets |
| **Motivation** | Trustworthy figures for reports and decisions |
| **Needs** | Clear totals and trends, comparison by area and period, exports |
| **Pain points** | Late, incomplete or inconsistent reports; figures without a source |
| **Technical familiarity** | Moderate; reads reports more than operates tools |
| **Context** | Office computer, meetings, sometimes a projected or printed page |
| **Typical use** | Weekly or monthly, for 10 to 20 minutes |

**Accessibility:** charts have text summaries and data tables, and remain readable in print and on a projector.

**Design consequences**
- The overview answers the main questions without any setup.
- Measured values, estimates and forecasts look different.
- This role reads and exports but does not change operations.

**To validate:** Which reports are required today, and in what format? (OQ-01, OQ-02)

---

## P-6 — Administrator

> "A new collector starts Sunday. I need the account and the truck ready."

| | |
|---|---|
| **Profile** | Government staff member in charge of accounts and reference data. In a small team this may also be the supervisor |
| **Goals** | Keep people, vehicles, facilities and settings correct |
| **Needs** | Simple forms, clear warnings before changes with wide effects, a history of changes |
| **Pain points** | Errors in vehicle capacity or facility position silently damage every route |
| **Technical familiarity** | Good |
| **Context** | Office computer, occasional use |
| **Typical use** | A few times a month |

**Accessibility:** as P-4.

---

## Persona and feature map

● main use · ○ occasional use

| Feature | P-1 | P-2 | P-3 | P-4 | P-5 | P-6 |
|---|---|---|---|---|---|---|
| F-01 Accounts and access | ○ | ○ | ○ | ○ | ○ | ● |
| F-02 Site profile | ● | ● | | ○ | | |
| F-03 Requests | ● | ● | | ● | | |
| F-04 Stock and activity | ● | ○ | | | | |
| F-05 Route and tasks | | | ● | | | |
| F-06 Collection recording | ○ | ○ | ● | ○ | ○ | |
| F-07 Drop-off | | | ● | ○ | ○ | |
| F-08 Forecast | | | | ● | ○ | |
| F-09 Route planning | | | | ● | ○ | |
| F-10 Dashboard and records | | | | ● | ● | |
| F-11 Management | | | | ○ | | ● |
| F-12 Notifications | ● | ● | ● | ● | | |
| F-13 Waste type and quality | ● | ● | ● | ● | ○ | |
