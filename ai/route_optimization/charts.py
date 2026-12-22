"""Pictures for the presentation, from results/summary.json. All values are simulated and say so.

    python -m ai.route_optimization.charts
"""

import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

RESULTS = Path(__file__).parent / "results"
INK, MUTED, OURS, OTHER = "#17171A", "#57575F", "#FFC400", "#B9B9BF"
NAMES = {"random": "Au hasard", "largest": "La plus grosse d'abord", "oldest": "La plus ancienne d'abord",
         "nearest": "La plus proche d'abord", "our_plan": "Optimiseur seul", "our_agent": "Optimiseur + IA (RL)"}
PAINT = {"our_plan": "#FFE28A", "our_agent": OURS}
NOTE = "Données simulées : {r} régions, {d} jours, 2 camions, {w} ateliers. Mêmes jours pour chaque méthode."


def bars(ax, means, key, title, fmt="{:,.0f}", unit=""):
    names = [m for m in NAMES if m in means][::-1]
    values = [means[m][key] for m in names]
    best = names[0]
    ax.barh([NAMES[m] for m in names], values, color=[PAINT.get(m, OTHER) for m in names], height=0.62,
            edgecolor=[INK if m in PAINT else "none" for m in names], linewidth=1.2)
    for y, v in enumerate(values):
        ax.text(v + max(values) * 0.015, y, fmt.format(v).replace(",", " ") + unit, va="center", color=INK, fontsize=11,
                fontweight="bold" if names[y] == best else "normal")
    ax.set_title(title, loc="left", color=INK, fontsize=13, fontweight="bold", pad=10)
    ax.set_xlim(0, max(values) * 1.18)
    ax.xaxis.set_visible(False)
    ax.tick_params(axis="y", length=0, labelcolor=INK, labelsize=11)
    for side in ax.spines.values():
        side.set_visible(False)


def save(fig, name, note):
    fig.text(0.01, -0.03, note, color=MUTED, fontsize=9)
    fig.savefig(RESULTS / name, dpi=180, facecolor="white", bbox_inches="tight", pad_inches=0.25)
    plt.close(fig)


def main():
    s = json.loads((RESULTS / "summary.json").read_text())
    note = NOTE.format(r=s["regions"], d=s["days"], w=s["loads"]["busy"])
    busy = s["means"]["busy"]

    fig, axes = plt.subplots(2, 2, figsize=(13, 7.6))
    bars(axes[0][0], busy, "litres_day", "Huile collectée par jour ouvré", unit=" L")
    bars(axes[0][1], busy, "no_room_day", "Huile produite sans place pour la garder, par jour", unit=" L")
    bars(axes[1][0], busy, "km_day", "Route par jour, pour les 2 camions", unit=" km")
    bars(axes[1][1], busy, "wait_max", "Attente la plus longue", fmt="{:.0f}", unit=" jours")
    fig.tight_layout(h_pad=3, w_pad=3)
    fig.subplots_adjust(bottom=0.06)
    save(fig, "1_busy_day.png", note)

    fig, ax = plt.subplots(figsize=(11, 5.2))
    loads, labels = list(s["loads"]), {"calm": "Calme", "busy": "Chargé", "overloaded": "Saturé"}
    shown = [m for m in ("random", "nearest", "our_plan", "our_agent") if m in s["means"]["busy"]]
    wide = 0.8 / len(shown)
    for n, m in enumerate(shown):
        values = [s["means"][l][m]["litres_day"] for l in loads]
        at = [i + (n - (len(shown) - 1) / 2) * wide for i in range(len(loads))]
        ax.bar(at, values, wide * 0.92, color={"random": "#DCDCE0", "nearest": "#9A9AA2", **PAINT}[m], label=NAMES[m],
               edgecolor=INK if m in PAINT else "none", linewidth=1.2)
        for x, v in zip(at, values):
            ax.text(x, v + 90, f"{v:,.0f}".replace(",", " "), ha="center", fontsize=9.5, color=INK)
    ax.set_xticks(range(len(loads)), [f"{labels[l]}\n{s['loads'][l]} ateliers" for l in loads], color=INK, fontsize=11)
    ax.set_title("Plus il y a de demandes, plus le modèle fait la différence\nLitres collectés par jour ouvré, 2 camions", loc="left",
                 fontsize=13, fontweight="bold", color=INK, pad=12)
    ax.yaxis.set_visible(False)
    ax.tick_params(axis="x", length=0)
    for side in ax.spines.values():
        side.set_visible(False)
    ax.legend(frameon=False, loc="upper left", fontsize=10.5)
    ax.set_ylim(0, 1.25 * max(s["means"][l][m]["litres_day"] for l in loads for m in shown))
    save(fig, "2_three_loads.png", f"Données simulées : {s['regions']} régions, {s['days']} jours chacune.")
    learning()


def learning():
    """How the agent improved, and what it decides in three situations."""
    file = RESULTS / "learning.json"
    if not file.exists():
        return
    import numpy as np

    from .agent import DECIDES, trained
    from .model import Collector, Job

    curve = json.loads(file.read_text())["curve"]
    x, y = [0, *(c["generation"] for c in curve)], [0, *(c["gain_percent"] for c in curve)]
    fig, (a, b) = plt.subplots(1, 2, figsize=(13, 4.6), gridspec_kw={"width_ratios": [1, 1.25]})
    a.plot(x, y, color=INK, linewidth=2)
    a.scatter(x, y, color=OURS, edgecolor=INK, s=60, zorder=3)
    top = max(range(len(y)), key=y.__getitem__)
    a.annotate(f"+{y[top]:.1f} %".replace(".", ","), (x[top], y[top]), textcoords="offset points", xytext=(0, 10), ha="center", fontweight="bold", color=INK)
    a.set_title("L'IA progresse en s'entraînant", loc="left", fontsize=13, fontweight="bold", color=INK, pad=12)
    a.set_xlabel("Génération d'entraînement", color=MUTED)
    a.set_ylabel("Gain sur l'optimiseur seul (%)\nrégions de validation", color=MUTED)
    a.set_ylim(-0.5, max(y) * 1.25)
    a.grid(axis="y", color="#E6E6EA")
    a.set_axisbelow(True)

    rnd = np.random.default_rng(0)
    agent = trained()
    rows = []
    for name, n, days, now in (("Calme, matin", 8, 1, 540), ("Calme, fin de journée", 8, 1, 900), ("Chargé, matin", 45, 2.5, 540),
                               ("Chargé, fin de journée", 45, 2.5, 900), ("Saturé, matin", 180, 6, 540), ("Saturé, fin de journée", 180, 6, 900)):
        jobs = [Job(i, 36.7, 3.15, float(rnd.uniform(70, 200)), rnd.choice(["likely_good", "to_check", "likely_mixed"], p=[0.7, 0.2, 0.1]),
                    float(rnd.exponential(days))) for i in range(n)]
        me = Collector(1, 36.7, 3.15, 1100, now, 1000)
        rows.append((name, agent.multipliers(me, jobs, [me])))
    names = {"full": "Cuves\npleines", "wait": "Attente", "minute": "Trajets\ncourts", "around": "Demandes\ngroupées", "team": "Partage\néquipe"}
    grid = np.log2([[m[k] for k in DECIDES] for _, m in rows])
    b.imshow(grid, cmap=matplotlib.colors.LinearSegmentedColormap.from_list("w", ["#5B7C99", "#FFFFFF", OURS]), vmin=-2, vmax=2, aspect="auto")
    for i, (_, m) in enumerate(rows):
        for j, k in enumerate(DECIDES):
            b.text(j, i, f"×{m[k]:.1f}".replace(".", ","), ha="center", va="center", color=INK, fontsize=11)
    b.set_xticks(range(5), [names[k] for k in DECIDES], color=INK)
    b.set_yticks(range(6), [n for n, _ in rows], color=INK)
    b.set_title("Ce que l'IA a appris : quoi favoriser, et quand", loc="left", fontsize=13, fontweight="bold", color=INK, pad=12)
    for ax in (a, b):
        ax.tick_params(length=0)
        for side in ax.spines.values():
            side.set_visible(False)
    fig.tight_layout(w_pad=3)
    save(fig, "3_learning.png", "Données simulées. ×1 = priorité de l'optimiseur seul ; bleu = moins important, jaune = plus important.")
    for n, m in rows:
        print(f"{n:24}", {k: round(v, 2) for k, v in m.items()})


if __name__ == "__main__":
    main()
