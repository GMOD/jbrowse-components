---
status: Accepted
summary: "Two \"collapse\" mechanisms stay distinct — automatic sub-pixel density-collapse vs. explicit `displayMode: 'collapsed'`; don't auto-select the preset for dense data"
---

# ADR-037: Two "collapse" mechanisms — automatic density-collapse vs. explicit `displayMode: 'collapsed'`

## Status

Accepted.

## Context

Two things put canvas features on one row, and they share a word.

- **Automatic density-collapse** (`densityCollapse.ts`): a sub-pixel `Box` mark
  with no rendered label shares row 0 where it covers a point
  `DENSITY_COLLAPSE_DEPTH` (25) marks deep. Zoom in, or thin the data, and it
  stacks. `PILEUP_FADE_DEPTH` (3) then fades marks drawn over on their committed
  row.
- **`displayMode: 'collapsed'`**: every feature on row 0, every label
  suppressed, whatever its width. A user's choice.

## Decision

Keep them separate, and **do not auto-promote a dense track to
`displayMode: 'collapsed'`.** The automatic one collapses only what no stack
could show, keeps labels where they fit, and shows density; the preset discards
all three.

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
