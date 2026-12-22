# Route optimisation

Gives every collector their own ranked list of requests, and builds the trip that recovers the most recyclable oil
for the least time and fuel. The model is explained in [FORMULATION.md](FORMULATION.md).

> Every result here comes from **simulated** days. They compare methods with each other. They do not predict
> what will happen in Algiers: that needs a pilot.

## Results

Two parts work together: a **reinforcement learning agent** sets the priorities for the situation, and an **optimiser**
builds the list and the trip. Two trucks, 400 workshops, 24 days, 12 regions neither had ever seen. Same days for all.

| Per working day | At random | Nearest first | Optimiser alone | **Optimiser + AI** |
|---|---|---|---|---|
| Oil collected | 5,228 L | 6,254 L | 7,553 L | **7,710 L** |
| Oil of good quality | 3,842 L | 4,622 L | 5,458 L | **5,582 L** |
| Oil produced with no room to keep it | 2,113 L | 1,297 L | 308 L | **185 L** |
| Longest wait | 26 days | 23 days | 9 days | **6 days** |
| Road, both trucks | 379 km | **180 km** | 298 km | 291 km |

- **Against random choice:** +48% oil (± 3) with 23% fewer km.
- **Against "nearest first", the best simple habit:** +24% oil (± 4) and 85% less oil without room, for 111 km more a day.
- **What the AI adds to the optimiser:** +2.1% oil (± 0.3), 40% less oil without room, 30% shorter longest wait, 2% fewer km.
  It collected more in all 12 regions.

![Busy day](results/1_busy_day.png)
![Three loads](results/2_three_loads.png)
![Learning](results/3_learning.png)

### What the results also say

- **Most of the gain comes from the optimiser.** The AI improves an already good method. Do not say that the AI alone gives +24%.
- **On quiet days nobody collects more** than "nearest first" (+0.5%, within the margin), and the AI adds no oil. The
  longest wait does fall, from 13 days to 4.
- **We drive more than "nearest first".** It drives little because it leaves distant workshops waiting: about 60
  requests were more than a week old at the end, against none with us.
- **When there are far too many requests,** we collect 36% more than "nearest first", but no method can serve everybody.
- **Sharing requests between collectors** adds less than 1% oil with two trucks. Its real use is that two collectors
  do not run after the same request.

### What the AI learned

- **Waiting matters much more than we thought** (2.4 to 4 times). Workshops keep producing while they wait, so an old
  request is often a drum about to overflow.
- **Short trips matter more when requests pile up** (x2.6 on an overloaded morning) and less on a quiet afternoon (x0.4).
- **The bonus for full drums matters less** than we had set, probably because waiting already says the same thing.
  Full drums are still served better: that is the 40% above.

### Is the plan really the best one?

On 400 small cases (11 requests), compared with every possible trip: the proven best plan was found **99.5%** of the
time, and the average gap is 0.03%. The worst case was 10.5% away. A plan among 40 requests takes about 0.05 s.

## Simulated requests

`data/requests.csv` has 390 invented requests: every quality × every age (today to 30 days) × every fill level (nearly
empty to several drums), three times each, with opening hours, areas and 30 requests of oily water. The counts are in
[data/coverage.md](data/coverage.md). The app's demo data also has 24 varied requests.

## Files

| File | What it does |
|---|---|
| `model.py` | What a request is worth, and the trade-offs |
| `ranking.py` | The list of each collector, shared fairly between colleagues, with the reasons |
| `planner.py` | The plan, the reasons for what is left out, and the exact solver used as a check |
| `agent.py`, `learn.py`, `learned.json` | The learning agent, its training, and what it learned |
| `travel.py` | Road time and distance when no stored distance exists |
| `world.py`, `methods.py` | The simulated region, and the ways of choosing that are compared |
| `cases.py` | Writes `data/requests.csv` |
| `tune.py`, `benchmark.py`, `proof.py`, `charts.py` | Choose the trade-offs, compare, check, draw |
| `tests.py` | 19 tests |

The app uses it through `backend/core/services/plan.py`.

## Run it

From the project folder, with the Python of the backend:

```
backend\.venv\Scripts\python -m pip install -r ai\requirements.txt
backend\.venv\Scripts\python -m unittest ai.route_optimization.tests
backend\.venv\Scripts\python -m ai.route_optimization.cases
backend\.venv\Scripts\python -m ai.route_optimization.benchmark 2     (quick look; 12 takes about 9 minutes)
backend\.venv\Scripts\python -m ai.route_optimization.learn 27        (trains again, about 35 minutes)
backend\.venv\Scripts\python -m ai.route_optimization.charts
```

## For the jury

1. **Problem:** about 110,000 t of used oil a year in Algeria, about 30,000 t recycled (ARH, January 2025).
2. **Idea:** the same trucks and the same hours can recover more, if each collector knows what to do next.
3. **Model:** a reinforcement learning agent decides what matters now, a team orienteering optimiser builds the trip.
4. **Proof:** +24% oil against the best simple habit, on regions never seen before, and 99.5% proven best plans.
5. **Honesty:** simulated data, no traffic, quality is declared by the workshop. First step of a pilot: measure today's trips.

**Likely questions**

- *Is this AI?* Yes: the priorities are learned by reinforcement learning. The trip itself is mathematical optimisation.
- *Can the AI do something dangerous?* No. It only changes priorities, by 4 at most. Truck, fuel and hours are checked by the
  optimiser. Tests with completely random agents never broke a limit.
- *How much does the AI add?* +2.1% oil and 40% less oil without room on busy days. The optimiser gives the rest.
- *Why not simply Google Maps?* It orders stops that are already chosen. Here the question is which ones to choose.
- *What about poor oil?* It ranks lower but its value grows with waiting, so it is always collected in the end.
- *Why should we believe the weights?* The starting ones were chosen on other simulated days, then the agent learned when to change them.
