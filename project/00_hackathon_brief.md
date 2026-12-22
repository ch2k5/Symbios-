# Qatra — Hackathon Brief (2 days)

**Build from this page.** Files 01–09 describe the full product; use them only to look something up or answer a judge. Where they differ from this page, this page wins.

## The idea

Workshops request a pickup of their used motor oil. The system forecasts how much oil each workshop will have and proposes the best collection route. A government supervisor approves it, a collector follows it, and the government sees every litre collected.

**The moment to win on:** two routes on one map, the usual one and the optimised one, with litres and kilometres side by side.

## Build only these 6 screens

| # | Screen | User | Must show |
|---|---|---|---|
| 1 | **Workshop home** | Site owner (phone) | Estimated litres, "Request a collection" button, request status |
| 2 | **Request form** | Site owner (phone) | Oil or oily water, litres, "may be mixed?" |
| 3 | **My route** | Collector (phone) | Map, ordered stops, litres per stop, truck load |
| 4 | **Record pickup** | Collector (phone) | Litres taken, one quality check ("water visible?"), save |
| 5 | **Forecast and route** | Government (web) | Day selector, forecast per site on a map, "Generate route", comparison, "Publish" |
| 6 | **Dashboard** | Government (web) | Litres collected, list of what, when, where and by whom |

**Suggestion:** make all six pages of one React app, with the phone screens designed at phone width. A separate native app would cost too much time. A start page with three buttons (Workshop, Collector, Government) replaces sign-in.

## Real or simulated

| Real | Simulated | Skip |
|---|---|---|
| Forecast from past data | 30–50 workshops and 8 weeks of history | Sign-in, registration |
| Route optimisation (OR-Tools) | One truck, one depot | Offline mode, notifications |
| Request → route → pickup → dashboard | | Drop-off, disputes, alerts |
| Quality label from simple rules | | Admin pages, settings, reports |

Label simulated data as simulated.

## Keep the logic simple

- **Stock** = last level + oil produced since − oil collected.
- **Forecast** = a simple regression on day of week and recent activity. Use a plain average if it does no better.
- **Ready** = has a request, or is at least 60% full on the chosen day.
- **Route** = requested sites within truck capacity, shortest distance. Oily water is never on an oil route.
- **Comparison** = the same sites and truck, visited in registration order. Say so on screen.
- **Quality** = chosen by the workshop from four categories: oil only, mixed with water, mixed with another liquid, I don't know. The collector checks on site. Water seen by the collector → "Likely mixed". Checked and clear → "Likely good".
- **Distances** = calculate once and save them. If no routing service works, use straight-line distance × 1.3 and call it an estimate.

## Two-day plan

| When | Goal |
|---|---|
| **Day 1 morning** | Choose the city, generate the data, agree on the data format, design the 6 screens |
| **Day 1 afternoon** | Forecast and route working on their own; screens built with fixed data |
| **Day 1 evening** | Screen 5 shows real routes on the map |
| **Day 2 morning** | Connect request → route → pickup → dashboard |
| **Day 2 midday** | **Stop adding features.** Fix bugs, record a backup video |
| **Day 2 afternoon** | Slides, then rehearse the demo at least three times |

**If you fall behind, cut in this order:** quality label, screen 2 (use one button), screen 4 (use one button), screen 6 filters. **Never cut screen 5.**

## Demo (3 minutes)

1. A workshop requests a pickup. It appears in the list of every collector.
2. Collector 1 takes a request: it disappears for collector 2.
3. Collector 1 asks for a plan of 5 requests with 10 L of fuel, and takes it.
4. Collector 2 takes one from that plan: collector 1's plan is recalculated. The next request cannot be taken: "wait".
5. Collector 1 leaves, then records the litres.
6. The dashboard updates: what, when, where, by whom. The forecast page shows what is coming, for the administration only.

## Look

- Yellow `#FFC400` with dark text for actions and oil levels, black `#17171A` for text and the optimised route, background `#F1F1F2`. Details in 08.
- Baseline route: dashed, `#8E3B9E`.
- Font: Readex Pro, for French and Arabic. One language is enough for the demo.
- Large numbers for litres. One main button per phone screen.

## Answers for judges

| Question | Answer |
|---|---|
| Is the data real? | No, it is simulated. A pilot would provide real data |
| Where is the AI? | In forecasting the oil. The route is mathematical optimisation |
| Can you detect bad oil? | We estimate it with simple rules. A trained model needs laboratory results |
| Why would workshops use it? | It is a government service, and use would be required. The legal basis must be confirmed |
| What about workshops that never register? | We would compare with an official workshop list, if one is available |
