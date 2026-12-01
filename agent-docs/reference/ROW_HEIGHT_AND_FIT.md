---
name: row-height-and-fit
description: How does a scrolling row display size its rows? `rows.step` (px or "fit"), the `effectiveRowHeight` getter that is a cross-plugin ABI, and `RowHeightMixin`. Read before adding a row-height or fit-to-height setting.
kind: spec
---

# Row height and fit-to-display-height

Every scrolling row display has a **row height**, `rows.step`: px, or `"fit"` to
fit the rows to the track's height, and a **resolved height** that consumers
divide by and draw with.

## The convention

- `autoRowHeight` is the fit height (rows viewport ÷ `nrow`), supplied by each
  display. `effectiveRowHeight` is the resolved px, never `0` or `undefined`,
  and the cross-plugin ABI: `applyRowResizeWheel.ts` (core) and
  `TreeDrawingModel` (tree-sidebar) read it by that name off a model they were
  handed.
- No multi-row display sizes its height from its row count. The track keeps its
  `height` slot and more rows shrink the rows; a pinned `rows.step` scrolls.
- `RowsWithStep` (display-kit) and `RowHeightMixin()` (tree-sidebar) are two
  halves: a display composes both or neither. `LinearWiggleDisplay` and
  `LinearMafDisplay` are always-fit and compose neither.
- **Fit never floors at 1px** (`resolveRowHeight` says why). Drawing code widens
  a sub-pixel band instead (`drawnRowHeightPx`, `drawnCellHeightPx`), and nothing
  caps or warns about rows past the pixels.
- `LinearAlignmentsDisplay`'s `rowHeight` is a per-read pitch, an unrelated
  concept. The annotation track's fit is the [fit ladder](FIT_LADDER.md).
