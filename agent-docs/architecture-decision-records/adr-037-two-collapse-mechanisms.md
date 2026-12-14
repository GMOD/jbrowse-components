---
status: Accepted
summary: "Two \"collapse\" mechanisms stay distinct — automatic sub-pixel density-collapse vs. explicit `collapsed: true`; don't auto-select it for dense data"
---

# ADR-037: Two "collapse" mechanisms — automatic density-collapse vs. explicit `collapsed: true`

## Status

Accepted. Amended 2026-12-06: while a fitted track draws names and its
fetched regions hold a gene name, its rungs below `thinned` fold at
`FIT_DENSITY_COLLAPSE_DEPTH` (6), so a pile gives up its rows before the gene
names do. Every other track keeps 25: a VCF's, a BED's or a SNV track's names
are records, not landmarks, and those are the dense variant views the bar of 3
below flipped on. At the BRCA1–NBR2 promoter on hosted RefSeq All (100 kb,
1400 px), 36 sub-pixel `protein_binding_site` and regulatory records at most 12
deep at a point packed 26 rows, since each claims 3 px with the layout's
padding. That column alone needed the squeeze floor, so no gene name fit below
about 150 px. Folded at 6, BRCA1's window keeps 9 names at 120 px against 0,
and CFTR's 13 at 160 px against 0; five RefSeq windows stayed monotone in
names over a 4 px height sweep. 3 named more at CFTR (18), but it is the bar
rejected below; 10 left BRCA1 unnamed at 80 px. A pan or resize that moves the
ladder across `thinned` and `decimated` now restacks or folds such a pile as
well as dropping or restoring names.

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
