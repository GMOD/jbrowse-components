---
status: Accepted
summary: "Two \"collapse\" mechanisms stay distinct — automatic sub-pixel density-collapse vs. explicit `collapsed: true`; don't auto-select it for dense data"
---

# ADR-037: Two "collapse" mechanisms — automatic density-collapse vs. explicit `collapsed: true`

## Status

Accepted.

## Context

Two things put canvas features on one row, and they share a word.

- **Automatic density-collapse** (`densityCollapse.ts`): a sub-pixel `Box` mark
  with no rendered label shares row 0 where it covers a point
  `DENSITY_COLLAPSE_DEPTH` (25) marks deep. Zoom in, or thin the data, and it
  stacks. `PILEUP_FADE_DEPTH` (3) then fades marks drawn over on their committed
  row.
- **`collapsed: true`**: every feature on row 0, every label suppressed,
  whatever its width, at the body height `compactness` sets. A user's choice.
  It was a fourth `displayMode` preset until 2026-12-14, when the preset split
  into `collapsed` and `compactness`, as alignments' `pileup.collapsed` is.

## Decision

Keep them separate, and **do not auto-promote a dense track to
`collapsed: true`.** The automatic one collapses only what no stack could show,
keeps labels where they fit, and shows density; the setting discards all three.

- **The packer reserves the box the renderer paints**, the minimum width
  included. Reserving the raw bp span let two sub-pixel marks take row 0 and one
  vanish.
- **The depth bar is a track height** (about 500 px in normal mode) and the
  fade's an occlusion count, which is why they differ. 932 SNVs over 33 kb stack
  11 rows, so nothing a variant display admits collapses; 900 marks in 1.3 kb
  pile about 147 deep.
- **`collapsedSpansPx` books the pile out of row 0** before anything is placed,
  so a wide feature stacks below it.
- **A pile of named marks folds at the `decimated` rung** into its leader's name
  (`pileSize`, `foldedName`). 28 insertions at one site stacked 836 px deep and
  cost every name in the view.

- **A fitted track that draws names folds early when its regions hold a gene
name**: its rungs below `thinned` fold at `FIT_DENSITY_COLLAPSE_DEPTH` (6), so a
pile gives up its rows before the gene names do. Every other track keeps 25,
since a VCF's, a BED's or a SNV track's names are records, not landmarks. At the
BRCA1–NBR2 promoter on RefSeq All (100 kb, 1400 px), 36 sub-pixel records packed
26 rows and no gene name fit below about 150 px; folded at 6, 9 names show at
120 px. A pan or resize that moves the ladder across `thinned` and `decimated`
restacks or folds such a pile as well as dropping or restoring names.

## Rejected

- **The bar at the fade's 3.** It fires on ordinary dense variant views, where
  panning flips it.
- **The gate per connected run of boxes.** A run chains through a whole view: one
  25-deep hotspot put 600 SNVs on one row.
- **Excluding a mark that overlaps a wide or labelled feature.** On ClinVar at
  17:43.06 Mb 0 of 1,235 eligible SNVs collapsed, against 1,092 without it.
- **Free names** (re-admitting names over empty strips after `bodies`). One name
  per pair, and it broke the rule that a rung renders what it reserved.
- **Folding sub-pixel gene glyphs at a height-set depth.** It hid 11 snoRNA genes
  behind one mark, where gene names over bodies fit unfolded.

## Revisit if

Dense data that is not sub-pixel wants a single-row overview automatically;
extend the width heuristics first. Also if `MIN_RECT_WIDTH_PX` or the row pitch
moves, since both bars are calibrated on them.
