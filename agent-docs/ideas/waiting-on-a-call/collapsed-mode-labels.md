---
name: collapsed-mode-labels
description: Making `collapsed: true` keep its feature names, which is what would let a labelled lane take one row — the solver-not-a-row constraint, the stability-under-pan constraint, and the four consumers that have to agree on the answer.
---

# Collapsed mode with labels

`collapsed: true` packs one row and hides every name
(`showLabelsMode.ts`), so a lane whose content is its labels cannot take it
(the der(3) segment-label lane, `der3_segments`, took `compact` in the since-cut `cancer_sv/derivative_synteny`).

- **Placement needs a solver, not a row.** Every name competes for one strip:
  offsets, leader lines or a gutter, over the visible set.
- **It must be stable under pan**: a label's position is a function of the
  feature and its genomic neighbours, not of what is on screen, or labels jump.
- **Four consumers share one answer** (layout, hit testing, DOM overlay, SVG
  export), so the solver output is layout data, in the main thread's ref pack
  (`packRef.ts`).

Tried: a greedy one-row pack in the old multi-sample lane kept a name where its
strip was clear and dropped the rest. The density collapse keeps a
leader's name for sub-pixel piles (ADR-037). Not to re-propose: names drawn
anyway, overlapping.
