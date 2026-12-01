---
name: svg-export
description: What shape must a display's renderSvg take, and what must be terminal for the export to finish? Covers the svgReady gate, paintLayer dispatch, clip ids and serialization.
kind: spec
---

# SVG export pipeline

SVG export and on-screen rendering share the same pure Canvas2D draw functions.
**The GPU shader path is an accelerator; the Canvas2D draw function is the
source of truth, and SVG export runs it.** See
[GPU_RENDERING.md](GPU_RENDERING.md#keeping-the-two-backends-in-parity).

## The renderSvg.tsx shape (every LGV display)

`renderSvg` is optional. A display without one drops from the export like a
minimized track, and `notifySkippedSvgTracks` names it. It is one call,
`renderDisplaySvg(model, opts, XxxSvgBody)`.

- The body is a **component**, not a callback returning JSX: `SvgChrome` renders
  its terminal box instead of its children, so the body never runs in a terminal
  state and never re-detects one from empty data.
- `overlays` is false under `plotOnly` (the circular view's ring export), so a
  body drops labels, trees, arcs and other overlays the screen draws over it.
- Never re-inline `when(() => ...)` or mount `SvgChrome` by hand. Duck-typed model
  interfaces `extends SvgExportable`, so a missing field fails the build.
- Render empty naturally. Never gate a body on data size: it wrongly drops a
  legitimate empty render.
- A body draws no key. The exporting view sets each display's `SvgLegend` in a
  gutter right of the plot, a view's own key beside the first row, and
  `settledPageLayout` solves the page again once the tracks have reloaded at the
  plot width: the root scales whatever document results to the page width, so a
  wrong chrome rescales every text size.

**A track exports at its box height**, empty band included: the figure is what
the screen shows, and a reader who wants it tight sets the height.

**The export canvas width is `view.width`**, not `renderState.canvasWidth`
(`view.trackWidthPx`, 2px narrower); reusing the on-screen width clips the last
column. A model that lays its cells out at its own width takes the width as a
parameter, and the export asks for its cells at `view.width` (the multi-way
display's `figureAt`). A body paints a mark list through `MarkSvgLayer`
(display-kit), which replaces the state's canvas box with the layer's own
`width` and `height`; its `paint` callback draws the overlays the screen stacks
over its canvas, with the same framed state.

**Colors come from `usePalette()`**, never `getPaletteHost` or the session: the
export dialog picks a theme the session need not be showing. A model input built
from the theme gets a twin taking the palette (`colorPaletteIn`,
`rowsEncodePropsIn`), and the body calls that; patching a palette into the
getter's output re-copies model logic into the export. Several inputs off one
palette share one twin (the alignments display's `themedIn`). The exported key
draws `legendSpecIn(palette)`, so a display whose key takes colors from the theme
overrides `LegendMixin`'s `colorScalesIn`; the default is `colorScales`.

**Text inherits the export's font.** The dialog puts `font-family` on the root,
so a `<text>` that writes the theme's family overrides it; measure in
`opts.fontFamily` and leave the attribute off. Text stays vector under
`rasterizeLayers`: a body paints its labels and letters in a `PaintLayer` of
their own without `opts`, over the layer that gets them. A view whose layout is
sized off its text lays out in that family for the export's length (the
dotplot's `axisFontFamily`). A label that would cross its axis's far edge is
dropped, not clipped.

**A live figure (`useViewSvgFigure`) freezes against one snapshot.** An export
draws plain components that read the model once, never an on-screen observer:
an observer follows the view, so a pan slides its labels across layers drawn
before it. The `observer` lint rule names its exemptions.

**A figure carries the pinned highlight only, never a hover or a selection**:
both say where the reader's pointer was. The one pick that does export is the
SV inspector's row: `ShapePaths` dims every chord outside `dimmedFeatureIds`,
since choosing a row is how a reader asks for a figure of one variant. A body that hands live render params to
a painter zeroes them (`hoveredFeatureId`, `clickedFeatureId` in the synteny and
multi-way exports), and the chord export draws every shape resting.

**A figure says what its box leaves out**: a cut pileup carries a caption line
(`svgPileupCut`), a row display showing fewer rows than it has a
`svgTrackLabelNote`, and a dropped track is named by `notifySkippedSvgTracks`.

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
theirs. A fetch the view owns rather than a display gets its own readiness getter
(`overlaySvgReady`), awaited through `awaitSvgReady` after the rows render.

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

## PaintLayer: raster-vs-vector dispatch

- **A scale that rounds to zero must not go in the ctx matrix.** `serializeSvg`
  rounds every `transform` to 2 decimals, so a `ctx.scale` below 0.005 exports
  blank (Hi-C's `1 / bpPerPx` at megabase windows). Multiply a uniform scale onto
  the coordinates. Suspect this first for an export blank only in wide views.
- **No hand-rolled JSX-SVG for anything draw-shaped** in `renderSvg.tsx`; it
  cannot rasterize and drifts from on-screen output. Exceptions: trivial chrome
  (`SvgClipRect`); Bezier-arc overlays sharing a `computeXxxArcs` with the screen
  ("interactive" is not a reason; ADR-163 ended the arc plugin's). A control
  and a caption cannot share a component (`LaneHeaders` / `SvgLaneHeaders`).

## Clip-path ids must be model-scoped

Every `id` on a `<clipPath>`/`<use>` is scoped by the owning view or display
model's `.id`. SVG ids are document-global and `url(#x)` resolves to the first
match, so the second clipped group renders unclipped, which surfaces only when
two panels share a document. `exportAndVerifySvg` asserts no duplicate ids.
Prefer `SvgClipRect`.
