"""SlKLUH apex expression per accession beside a control gene, carriers of
the fw3.2 duplication (two or more copies per haplotype, as
build_tomato_fw32_depth.sh called them from read depth) pooled against
non-carriers: Alonge et al. 2020 (Cell 182:145) Figure 5C, from the paper's
own apex 3' RNA-seq.

Carriers are pooled, not split by copies: the three-copy rows' median sits
below the two-copy rows', so bars per copy number would invite a dosage
reading the data contradict. Each row names its M9 call, and a non-carrier
with the derived M9 is called out, since M9 was once credited with the
effect the duplication carries.

The control, Solyc03g114920, ends 1.6 kb before the duplication starts and is
the best expressed gene beside it, so a carrier's extra SlKLUH shows against
a gene its copies leave alone. Counts are stranded (the depth build's
expression step), so the reads of Solyc03g114915, on the other strand where
the control's 3' reach overlaps it, stay out.

Usage: python3 tomato_fw32_expression_chart.py <build_tomato_fw32_depth.sh outdir> <out.png>
Requires: matplotlib
"""

import statistics
import sys

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

outdir, png = sys.argv[1], sys.argv[2]
genes = [
    ("Solyc03g114940", "SlKLUH (in the duplication)"),
    ("Solyc03g114920", "Solyc03g114920 (control)"),
]
pool_color = {"carrier": "#257de0", "non-carrier": "#9e9e9e"}


def table(path):
    head, *body = open(path).read().splitlines()
    return {r[head.split("\t")[0]]: r for r in (dict(zip(head.split("\t"), l.split("\t"))) for l in body)}


calls = table(f"{outdir}/calls.tsv")
m9 = table(f"{outdir}/m9.tsv")
names = [l.split()[0] for l in open(f"{outdir}/expression.genes.tsv")]
replicates = {}
for line in open(f"{outdir}/expression.runs.tsv"):
    run, accession, mapped, *counts = line.split()
    # a replicate under a million reads is a failed library
    if int(mapped) >= 1_000_000 and accession in calls:
        replicates.setdefault(accession, []).append(
            {g: int(c) * 1e6 / int(mapped) for g, c in zip(names, counts)}
        )
pool = {a: "carrier" if int(calls[a]["copies"]) >= 2 else "non-carrier" for a in replicates}
median = {a: {g: statistics.median(r[g] for r in replicates[a]) for g, _ in genes} for a in replicates}
rows = sorted(replicates, key=lambda a: (pool[a] == "non-carrier", -median[a][genes[0][0]]))
callouts = {a for a in rows if pool[a] == "non-carrier" and m9[a]["m9"] == "derived"}
y = {a: i + (pool[a] == "non-carrier") for i, a in enumerate(rows)}

fig, axes = plt.subplots(
    1, len(genes), figsize=(10, 0.3 * len(rows) + 2.2), sharey=True,
    gridspec_kw={"width_ratios": [2.2, 1]},
)
for ax, (gene, title) in zip(axes, genes):
    for a in rows:
        values = [r[gene] for r in replicates[a]]
        ax.barh(y[a], median[a][gene], height=0.7, color=pool_color[pool[a]])
        ax.scatter(values, [y[a]] * len(values), s=10, color="#222222", zorder=3, linewidths=0)
    for name in pool_color:
        members = [y[a] for a in rows if pool[a] == name]
        m = statistics.median(median[a][gene] for a in rows if pool[a] == name)
        ax.plot([m, m], [members[0] - 0.45, members[-1] + 0.45], color="#191919", linewidth=1.5, zorder=4)
        ax.annotate(f"median {m:.0f}", (m, members[0] - 0.45), xytext=(3, 2), textcoords="offset points",
                    fontsize=8, color="#191919", va="bottom")
    ax.set_title(title, fontsize=10, loc="left")
    ax.set_xlabel("reads per million", fontsize=9)
    ax.tick_params(labelsize=9)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    ax.grid(axis="x", color="#e6e6e6", linewidth=0.6)
    ax.set_axisbelow(True)
    ax.margins(y=0.02)
axes[0].set_yticks([y[a] for a in rows])
axes[0].set_yticklabels(
    [f"{a}  M9 {m9[a]['m9']}" + ("  (one copy)" if a in callouts else "") for a in rows], fontsize=9,
)
for label, a in zip(axes[0].get_yticklabels(), rows):
    if a in callouts:
        label.set_fontweight("bold")
axes[0].invert_yaxis()
for name in pool_color:
    members = [y[a] for a in rows if pool[a] == name]
    axes[1].annotate(
        f"{name}s (n={len(members)})", (1.0, (members[0] + members[-1]) / 2), xycoords=("axes fraction", "data"),
        xytext=(6, 0), textcoords="offset points", fontsize=9, color="#191919", va="center", rotation=-90,
    )


def summary(gene):
    by_pool = {name: [median[a][gene] for a in rows if pool[a] == name] for name in pool_color}
    c, n = (statistics.median(v) for v in by_pool.values())
    return (
        f"carriers {c:.0f} (n={len(by_pool['carrier'])}), non-carriers {n:.0f} (n={len(by_pool['non-carrier'])}), {c / n:.2f}x"
    )


lines = [f"{title.split(' (')[0]}: median {summary(gene)}" for gene, title in genes]
lines.append(
    "Bold: non-carriers with the derived M9, "
    + ", ".join(f"{a} {median[a][genes[0][0]]:.0f}" for a in sorted(callouts))
    + " cpm SlKLUH"
)
fig.suptitle(
    "SlKLUH apex expression, carriers of the fw3.2 duplication against non-carriers\n"
    "(Alonge et al. 2020 Fig. 5C, from its apex 3' RNA-seq; copies called from read depth;\n"
    "bars, the median of an accession's replicates; dots, each replicate)\n" + "\n".join(lines),
    fontsize=9.5, x=0.01, ha="left",
)
fig.tight_layout()
fig.savefig(png, dpi=200)
print("\n".join(lines))
