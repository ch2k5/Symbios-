# Problem formulation

## 1. The problem

Workshops ask for their used oil to be collected. Each collector sees many requests and chooses alone.
Without help, they take what is near, what is big, or whatever comes first. The trucks drive more than
needed, some workshops wait for weeks, and a workshop whose drum is full has nowhere to put its oil.

**Question.** Which request should each collector do next, and in what order, so that the same trucks and
the same hours recover as much recyclable oil as possible?

### Why it matters (published figures)

| Figure | Source |
|---|---|
| About 30,000 t of used oil are recycled each year in Algeria and 80,000 t are not | ARH, quoted by [La Nouvelle Tribune, January 2025](https://lanouvelletribune.info/2025/01/maghreb-une-usine-speciale-de-recyclage-annoncee/) |
| The oil of one oil change can contaminate one million gallons of fresh water | [US EPA](https://www.epa.gov/recycle/managing-reusing-and-recycling-used-oil). An illustration, not a measurement |
| One gallon of used oil gives as much lubricating oil as 42 gallons of crude | US EPA, same page |
| Diesel costs 31 DA a litre since 1 January 2026 | [ObservAlgérie](https://observalgerie.com/2026/01/01/economie/carburants-en-algerie-hausse-surprise-des-prix/) |
| Planning routes cut the distance by 13% for a waste cooking oil collector | [Gomes et al.](https://docentes.fct.unl.pt/mirg/publications/planning-waste-cooking-oil-collection-systems). Another oil, one company |

Sources disagree on the Algerian quantities (90,000 to 110,000 t produced). Say "about".
We found no published figure for the cost of today's unplanned collection: **it has to be measured in a pilot.**

## 2. Data

For each open request *i*: place, litres *Lᵢ*, declared quality *qᵢ*, days since it was sent *dᵢ*, opening hours *[aᵢ, bᵢ]*.
For each collector *k*: place now, free space *Cₖ*, km possible with the fuel left *Rₖ*, end of the working day *H*,
and the number of requests wanted *Nₖ*. Between two places: driving time *t* and distance *c*.

## 3. What a request is worth

```
vᵢ  =  Lᵢ · Q(qᵢ) · (1 + α · uᵢ)   +   β · (dᵢ / 7)²
       useful litres    full drum         waiting
```

| Part | Meaning |
|---|---|
| *Q* | Share that can be recycled well: 1 good, 0.8 unknown, 0.7 to check, 0.4 mixed (**assumed**) |
| *uᵢ = max(0, (fᵢ − 0.5)/0.5)²* | Zero up to a half-full drum, then rises fast to 1 when full. *fᵢ = min(1, Lᵢ/200)* |
| *β·(dᵢ/7)²* | Grows without limit and does not depend on quality |

The last part gives a guarantee: **no request can wait for ever**, not even a small one with poor oil. Good oil goes
first, but bad oil is still collected instead of being thrown away.

## 4. The list: one per collector

```
scoreₖᵢ  =  vᵢ  +  γ · Σⱼ vⱼ · e^(−tᵢⱼ/8 min)  −  λ · (tₖᵢ + 10 min)  −  δ · [i suits a colleague better]
            worth   worth of close neighbours      collector's time       team
```

- *λ* is the price of one minute: the litres that a minute of work should bring.
- **Team.** The next requests are shared between all collectors at work by solving an *assignment problem*
  (Hungarian method), three times in a row. What suits a colleague moves down in my list. Two collectors standing
  at the same place therefore do not get the same first request.
- Requests that no longer fit in the truck come last.

## 5. The plan: an orienteering problem

This is a *team orienteering problem with capacity and time windows*, solved for one collector at a time. It contains
the travelling salesman problem, so it is NP-hard. With *xᵢ = 1* if request *i* is in the plan:

```
maximise    Σ vᵢ xᵢ  −  λ · (duration of the trip)

subject to  Σ Lᵢ xᵢ ≤ Cₖ                      truck
            Σ xᵢ ≤ Nₖ                         number of requests chosen by the collector
            Σ distances ≤ Rₖ                  fuel
            aᵢ ≤ arrivalᵢ ≤ bᵢ                opening hours
            arrival at the reception centre ≤ H
            one connected trip: here → requests → reception centre
```

The plan takes candidates from the top of the collector's list (the first 30) with the same values *vᵢ*. It may skip a
high request when the detour costs more than its oil is worth, and the app says why.

**Quiet days.** When there are few requests, a minute costs less. If the plan has fewer than *Nₖ* requests, *λ* is
lowered in steps until it is full or until a real limit stops it.

## 6. How it is solved

1. **Several starts:** nothing, then each of the six most valuable requests.
2. **Insertion:** add the request with the best gain at its best place, waiting at the door included.
3. **Local search:** reverse part of the trip, move a stop, remove a stop that costs more than it brings.
4. **Iterated:** take out 1 to 3 requests at random, forbid one, rebuild, keep the best. 60 times.

When another collector takes a request, or a workshop cancels, the rest is put in order again from where the collector is.

**How good is it?** `proof.py` compares it with every possible trip (dynamic programming) on small cases: see README.

## 7. Trade-offs

α = 0.3, β = 80, λ = 5, γ = 0.05, δ = 60. These starting values were chosen by `tune.py` among 37 settings on simulated days that are
**not** used for the results. The goal was: useful litres − litres without room − 2 × km. These are choices, and the
administration should be able to change them.

## 8. What is assumed

- One 200 L drum per workshop. Quality shares *Q*. 10 minutes per stop, 20 minutes to unload.
- Real road distances for the demo places; elsewhere a formula fitted on 2,062 real road trips. **No traffic.**
- A truck carries one liquid at a time. Oily water has no quality grade.
- Collectors do not come back to the reception centre inside one plan.

## 9. The learning agent

The best trade-offs are not the same on a quiet and on an overloaded day. An agent learns to change them.

- **State** *s*: requests per collector, litres per free space, truck space left, time left today, average wait, share of late
  requests, of nearly full drums and of good oil, plus a constant (9 numbers).
- **Action**: five multipliers for α, β, λ, γ and δ. `m = exp(ln 4 · tanh(θ s))`, so each stays between 1/4 and 4.
  θ has 45 parameters. θ = 0 is the optimiser alone.
- **Reward**, over simulated days: `R = useful litres − litres with no room − 2 × km`.
- **Learning**: evolution strategies (Salimans et al., 2017). For 12 pairs of opposite random changes ε, with σ = 0.15:

```
g = 1/(nσ) · Σ [ F(θ + σεᵢ) − F(θ − σεᵢ) ] · εᵢ        F = rank among the 24 versions
θ ← θ + step(g)                                        (Adam)
```

27 generations of 72 simulated periods. The agent kept is the best on 10 validation regions (generation 21). The results
come from 12 other regions. Because β can only be divided by 4, the guarantee of section 3 still holds: nothing waits for ever.

## 10. Is it AI?

Yes, in a precise sense. The priorities are **learned by reinforcement learning**; the trip is **operations research**. The
quality *qᵢ* comes from the category the workshop chooses, not from a model.
