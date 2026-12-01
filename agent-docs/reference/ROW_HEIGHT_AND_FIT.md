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

`autoRowHeight` is the fit height (rows viewport ÷ `nrow`), supplied by each
display, and `effectiveRowHeight` is the resolved px height, never `0`, never
`undefined`. `rowStep` reads the slot as written: no `0` stands for fit below the
config.

No multi-row display sizes its height from its row count. The track keeps its
`height` slot and more rows shrink the rows. A pinned `rows.step` (the variant
display, the mark display under a rows field) scrolls the rows that do not fit
inside that height.

`RowsWithStep` (`packages/display-kit`) and `RowHeightMixin()`
(`packages/tree-sidebar/src/rowHeight/`) are the shared spelling. A display
composes both halves or neither.

`effectiveRowHeight` is the cross-plugin ABI. `applyRowResizeWheel.ts` (core)
and `TreeDrawingModel` (tree-sidebar `types.ts`) read it by that name off a model
they were handed, so the duck types stay though the mixin declares the getter.

- `wiggle/LinearWiggleDisplay` and `maf/LinearMafDisplay` are always-fit: they
  expose `effectiveRowHeight` with no `rows.step`, compose no mixin and offer no
  Row height menu. MAF with its rows hidden fills the track with its bands
  (`filledMafTopBands`): the conservation band at its stated height and the
  coverage taking the rest.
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
