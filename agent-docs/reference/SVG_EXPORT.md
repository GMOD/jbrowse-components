---
name: svg-export
description: What must be terminal for an SVG export to finish, and what the public renderSvg guide leaves out? Covers the svgReady gate, awaitViewInitialized, resting states that never fetch, PaintLayer's scale rounding, and the export's own layout.
kind: spec
---

# SVG export

The renderSvg shape, `PaintLayer`, the export width, palette twins, fonts, live
figures and clip ids are in the public
[SVG export guide](https://jbrowse.org/jb2/docs/developer_guides/svg_export/).
This page holds what that guide leaves out.

## The `svgReady` gate

Every GPU display exposes `svgReady`, and the off-screen renderer awaits only
that. An inlined `data != null || error || regionTooLarge` resolves on the first
datum (partial multi-region export) and stays true through an in-place refetch
(stale pan/zoom export).

`svgReady` excludes `canvasDrawn`: an off-screen export runs on a display whose
canvas may never have painted (headless jbrowse-img), so gating on the paint flag
hangs forever.

### The view-level wait: `awaitViewInitialized`

Every view's `renderToSvg` opens with `awaitViewInitialized(model)`
(`@jbrowse/core/svg/svgReady`). A bare `when(() => model.initialized)` hangs
silently when an assembly fails to load, and `initialized` can go true
mid-launch while tracks still attach. Every view's `error` must therefore be
**resolved** (assembly and sub-view errors folded in), not the raw
`volatileError`. A view whose `hasSomethingToShow` is false, its import form,
fails there at once: the synteny and dotplot views are never `initialized` on
theirs. A fetch the view owns rather than a display would need its own readiness
gate, awaited through `awaitGateReady` after the rows render; the breakpoint
split view's overlay owns none, since it draws from its panels' records.

### Every resting state that never fetches must be terminal

`dataCurrent` says whether held data is current, not whether data will ever
arrive. A display that can sit with its fetch trigger false (a user toggle, an
unmet prerequisite, a standing cancel, a static "zoom in" mode) must reach
`svgReady` through `error`, `regionTooLarge`, `fetchCanceled` or `fetchInert`.
`awaitSvgReady`'s only bound is the half-hour `SVG_READY_TIMEOUT_MS`, so one such
track hangs the whole view's export with the dialog spinner up. The loading
overlay is terminal on the same set, and `fetchInert` is one `FetchMixin` hook
(default `false`, the strict answer) because a cross-display reader such as
`displaysSettled` can only read a name the mixin declares
([ADR-082](../architecture-decision-records/adr-082-one-hook-for-a-display-that-will-not-fetch.md)).
Read the display's fetch gate, enumerate every way its prerequisite fails (not
just the throw), and ask what leaves it declining forever:

- **A failed prerequisite fetch** (HiC's `CoreGetInfo`): terminal failures go in
  `setError`, not `notifyError`; retriable ones run from an autorun on
  `reloadCounter`. Cover an empty binsize list too.
- **The containing view is empty** (chord display's `extraTerminal`).

## PaintLayer

- **A scale that rounds to zero must not go in the ctx matrix.** `serializeSvg`
  rounds every `transform` to 2 decimals, so a `ctx.scale` below 0.005 exports
  blank (Hi-C's `1 / bpPerPx` at megabase windows). Multiply a uniform scale onto
  the coordinates. Suspect this first for an export blank only in wide views.
- **Text stays vector under `rasterizeLayers`**: a body paints its labels and
  letters in a `PaintLayer` of their own without `opts`, over the layer that
  gets them.
- **Hand-rolled JSX-SVG is for trivial chrome only**, plus Bezier-arc overlays
  sharing a `computeXxxArcs` with the screen ("interactive" is not a reason;
  ADR-163 ended the arc plugin's). A control and a caption cannot share a
  component (`LaneHeaders` / `SvgLaneHeaders`).

## The export's own layout

- `overlays` is false under `plotOnly` (the circular view's ring export), so a
  body drops labels, trees, arcs and other overlays the screen draws over it.
- Never gate a body on data size: it wrongly drops a legitimate empty render.
- **A body draws no key.** The exporting view sets each display's `SvgLegend` in
  a gutter right of the plot, a view's own key beside the first row, and
  `settledPageLayout` solves the page again once the tracks have reloaded at the
  plot width: the root scales whatever document results to the page width, so a
  wrong chrome rescales every text size.
- **A track exports at its box height**, empty band included: the figure is what
  the screen shows, and a reader who wants it tight sets the height.
- A model that lays its cells out past its own width exports them as the screen
  draws them, with only what stops at the canvas edge built again at
  `view.width` (the multi-way display's bands, `exportCells`). Laying the
  stack out again at `view.width` moves every lane whose frame was decided at
  the canvas's.
- Several palette inputs off one theme share one twin (the alignments display's
  `themedIn`). A view whose layout is sized off its text lays out in the export's
  font family (the dotplot's `axisFontFamily`). A label that would cross its
  axis's far edge is dropped, not clipped.
- The one pick that exports is the SV inspector's row: `ShapePaths` dims every
  chord outside `dimmedFeatureIds`, since choosing a row is how a reader asks
  for a figure of one variant. The synteny and multi-way exports zero
  `hoveredFeatureId` and `clickedFeatureId`; the chord export draws every shape
  resting.
- `exportAndVerifySvg` asserts no duplicate ids.
