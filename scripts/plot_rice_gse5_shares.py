"""The GW5/GSE5 haplotype shares per 3K subpopulation as stacked bars, with
the 3K indica and japonica beside Duan et al. 2017's (Fig. 6A-B), for a
slide beside the browser. Colors are the 3K track's haplotype strip
(scripts/rice_gwas_tracks.json).

Usage: python3 scripts/plot_rice_gse5_shares.py rice_gse5.freq.tsv <out prefix>
writes <out prefix>.svg and <out prefix>.png
"""

import csv
import sys

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

HAPLOTYPES = {
    "GSE5": "#00b894",
    "DEL1+IN1": "#f47230",
    "DEL2": "#6a4ce2",
    "DEL13k": "#ee7fac",
    "GSE5+IN1": "#9fe3d2",
    "DEL1 without IN1": "#f9b896",
    "DEL2+IN1": "#b8abf1",
}
LIGHT = {"GSE5+IN1", "DEL1 without IN1", "DEL2+IN1", "DEL13k"}
DUAN = {
    "indica": (141, {"GSE5": 48.2, "DEL1+IN1": 46.1, "DEL2": 5.7}),
    "japonica": (91, {"GSE5": 11.0, "DEL1+IN1": 7.7, "DEL2": 81.3}),
}
SUBPOPS = ["XI-1A", "XI-1B", "XI-2", "XI-3", "XI-adm", "cA (Aus)", "cB (Bas)",
           "GJ-trp", "GJ-sbtrp", "GJ-tmp", "GJ-adm", "admix"]

freq_path, prefix = sys.argv[1:]
rows = {r["subpopulation"]: r for r in csv.DictReader(open(freq_path), delimiter="\t")}


def shares(r):
    return {h: float(r[f"{h}_pct"]) for h in HAPLOTYPES if f"{h}_pct" in r}


bars = [(f"{s}  ({rows[s]['called']})", shares(rows[s])) for s in SUBPOPS] + [None]
for group in ("indica", "japonica"):
    n, duan = DUAN[group]
    bars += [(f"3K {group}  ({rows[group]['called']})", shares(rows[group])),
             (f"Duan 2017 {group}  ({n})", duan)]
    if group == "indica":
        bars.append(None)

fig, ax = plt.subplots(figsize=(8, 6.4))
ys = []
y = 0
for bar in bars:
    if bar is None:
        y += 0.6
        continue
    label, share = bar
    left = 0
    for h, color in HAPLOTYPES.items():
        w = share.get(h, 0)
        if w:
            ax.barh(y, w, left=left, height=0.78, color=color, edgecolor="white", linewidth=1.5)
            if w >= 6:
                ax.text(left + w / 2, y, f"{w:.0f}", ha="center", va="center", fontsize=8.5,
                        color="#1a1a1a" if h in LIGHT or h in ("GSE5", "DEL1+IN1") else "white")
        left += w
    ys.append((y, label))
    y += 1
ax.set_yticks([p for p, _ in ys], [l for _, l in ys], fontsize=9)
ax.invert_yaxis()
ax.set_xlim(0, 100)
ax.set_xlabel("% of accessions with a called haplotype (n called)", fontsize=9)
ax.tick_params(axis="x", labelsize=8.5)
for side in ("top", "right", "left"):
    ax.spines[side].set_visible(False)
ax.tick_params(axis="y", length=0)
drawn = [h for h in HAPLOTYPES if any(b and b[1].get(h) for b in bars)]
handles = [plt.Rectangle((0, 0), 1, 1, color=HAPLOTYPES[h]) for h in drawn]
ax.legend(handles, drawn, ncol=3, fontsize=8.5, frameon=False,
          loc="lower left", bbox_to_anchor=(0, 1.0))
ax.set_title("GW5/GSE5 promoter haplotypes by 3K Rice Genomes subpopulation", fontsize=11,
             loc="left", pad=44)
fig.text(0.01, 0.01, "3K: reads realigned to each allele (scripts/build_rice_gse5_haplotypes.sh), Wang et al. 2018's K=9 "
         "subpopulations.\nDuan et al. 2017 Fig. 6A-B: GSE5, DEL1+IN1 and DEL2 only. Light shades: pairings not among Duan's three.",
         fontsize=7.5, color="#555555")
fig.tight_layout(rect=(0, 0.05, 1, 1))
fig.savefig(f"{prefix}.svg")
fig.savefig(f"{prefix}.png", dpi=200)
