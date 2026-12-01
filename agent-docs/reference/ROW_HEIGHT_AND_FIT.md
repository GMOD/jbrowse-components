---
name: row-height-and-fit
description: How does a scrolling row display size its rows? `rows.step` (px or "fit"), the `effectiveRowHeight` getter that is a cross-plugin ABI, and `RowHeightMixin`. Read before adding a row-height or fit-to-height setting.
kind: spec
---

# Row height and fit-to-display-height

Every scrolling row display has a **row height**, `rows.step`: px, or `"fit"` to
fit the rows to the track's height, and a **resolved height** that consumers
divide by and draw with.

This page covers row fit. The annotation track's fit heuristic (a gene gives up
descriptions, then isoforms, then label room) is the
[fit ladder](FIT_LADDER.md).

## The convention

- `rows.step` is a config slot on `RowsWithStep`: a number or `"fit"`, default
  `"fit"`; `0` is refused.
- `rowStep` reads it as written, px or `"fit"`: no `0` stands for fit below
  the config. The menu and the Custom dialog read it; a dialog opened in fit
  mode starts empty.
- `autoRowHeight` is the fit height (rows viewport ÷ `nrow`), supplied by each
  display.
- `effectiveRowHeight` is the resolved px height, never `0`, never `undefined`.
- `setFitToHeight()` writes `"fit"`; `setRowHeight(px)` pins one, the slot
  refusing a px at or below 0. Both are the mixin's.
- The menu row is `'Fit to track height'`, a radio exclusive with the fixed
  presets. `heightMode: 'fit'` says the same of a display's bands (ADR-257).

No multi-row display sizes its height from its row count. The track keeps its
`height` slot and more rows shrink the rows. A pinned `rows.step` (the variant
display, the mark display under a rows field) scrolls the rows that do not fit
inside that height.

`RowsWithStep` (`packages/display-kit`) and `RowHeightMixin()`
(`packages/tree-sidebar/src/rowHeight/`) are the shared spelling. A display
composes both halves or neither. It owes the mixin `autoRowHeight` and may
override `effectiveRowHeight`. The same directory holds `rowHeightMenuItem(model,
presets)` and the one `SetRowHeightDialog`. A display that exposes
`rowProportion` / `setRowProportion` gets a second dialog field. On the mark
display that proportion is the tallest sized span's `mark.height.band`, and
setting it scales every sized span by one factor (ADR-194).

`effectiveRowHeight` is the cross-plugin ABI. `applyRowResizeWheel.ts` (core)
and `TreeDrawingModel` (tree-sidebar `types.ts`) read it by that name off a model
they were handed, so the duck types stay though the mixin declares the getter.

- `wiggle/LinearWiggleDisplay` and `maf/LinearMafDisplay` are always-fit: they
  expose `effectiveRowHeight` with no `rows.step`, compose no mixin and offer no
  Row height menu. MAF with its rows hidden fills the track with its bands
  (`filledMafTopBands`): the conservation band at its stated height and the
  coverage taking the rest.
- `alignments/LinearAlignmentsDisplay` with the pileup hidden is always-fit in
  every `heightMode`: each lane takes `floor(height / lanes)` px, its strips
  keep their stated heights and the coverage takes the rest, so it never
  scrolls
  ([LINEAR_ALIGNMENTS_DISPLAY](LINEAR_ALIGNMENTS_DISPLAY.md), "Two stacks").
- `RowsPanel` gives `shift`+wheel row resizing only to a model with
  `setRowHeight`; over MAF the wheel stays the view's.
- `marks/LinearMultiRowFeatureDisplay` is a mark display subtype and takes the
  mark display's `rows.step`, pinned only under a rows field.
- `alignments/LinearAlignmentsDisplay`'s `rowHeight` getter is a per-read pitch,
  an unrelated concept.

### Sub-pixel fit heights are legitimate

Fit mode must not floor at 1px. A cohort with more rows than pixels has a
fractional row height; flooring it makes the content taller than the height it
was asked to fit, so the track re-grows and fit mode reports a scroll it never
has. The floor belongs only in `effectiveRowHeight`, guarding a **non-positive**
value (consumers divide by it), and in drawing code widening a sub-pixel band
(`drawnRowHeightPx`, `drawnCellHeightPx`). Nothing caps or warns about rows past the
pixels. `packages/core/src/util/resolveRowHeight.ts` resolves `"fit"` (it is
`FIT_ROWS`'s one home) and applies the floor, called from `RowHeightMixin` and
the mark display's `effectiveRowHeight`; `RowHeightMixin.test.ts` is the one set
of assertions.
