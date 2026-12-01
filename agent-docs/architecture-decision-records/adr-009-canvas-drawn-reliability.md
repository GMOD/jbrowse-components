---
status: Accepted
summary: "`canvasDrawn` reliability — backend-owned return and reset on invalidation"
---

# ADR-009: `canvasDrawn` reliability — backend-owned return and reset on invalidation

## Status

Accepted.

## Problem

`canvasDrawn` is the flag test selectors and loading overlays wait on. Two bugs
could set it spuriously:

**Bug 1 — early flip.** The render callback returned `true` (flipping
`canvasDrawn`) before any region data had arrived. Because `FetchVisibleRegions`
has a 600 ms debounce, the canvas showed as "done" while still blank.

**Bug 2 — stale flip.** `clearAllRpcData` cleared the canvas data and the
loaded-regions map but never reset `canvasDrawn`. After navigation or settings
change the flag stayed `true` from the previous paint, so tests that waited for
`pileup-display-done` got the old empty canvas.

## Decision

### `renderBlocks` returns `boolean`

The `AlignmentsRenderingBackend.renderBlocks` interface returns `boolean`:  
`true` — the backend drew content; `false` — nothing to draw (no regions loaded).

The render callback in `startRenderingBackend` propagates this directly:

```ts
render: b => {
  const state = self.renderState
  if (!state) return false
  return b.renderBlocks(self.renderBlocks, state)
}
```

The backend is the authoritative source of "is there anything to draw" — it owns
the regions map. The model layer must not duplicate that check (e.g. by reading
`loadedRegions.size`) because that leaks fetch-layer knowledge into the GPU layer.

**Extended to the shared per-region bases.** This ADR was written against
alignments' bespoke backend, and for a long time that was the only backend
honoring it: `PerRegionRenderingBackend.renderBlocks` and both its bases returned
`void`, so every per-region display hand-wrote the predicate this ADR forbids.
They now return the boolean too — `GpuPerRegionRenderingBackend` reports whether
a `drawRegion` ran, `Canvas2DPerRegionRenderingBackend` whether any block had
region data (it delegates clipping to the plugin's `drawXxxBlocks`, so it cannot
answer more precisely without re-running the clip purely for a predicate). That
asymmetry is deliberate and pinned by `perRegionRenderingBackend.test.ts`.

### `clearAllRpcData` resets `canvasDrawn`

`MultiRegionDisplayMixin.clearAllRpcData` calls `self.resetCanvasDrawn()`.
`canvasDrawn` is re-earned only after the backend paints real content on the
next render tick.

`invalidateLoadedRegions` does **not** reset `canvasDrawn` — per ADR-006, stale
canvas content stays visible during a background re-fetch.

### `resetCanvasDrawn` lives in the mixin

The mutation is owned by `RenderLifecycleMixin` via an explicit
`resetCanvasDrawn()` action, symmetric with `markCanvasDrawn()`. Direct
assignment to `canvasDrawn` outside the mixin's own actions is not allowed
(MST enforces this).

### Scope: per-region displays, not the shared-canvas views

This decision governs displays that own their canvas and whose loading scrim
reads `canvasDrawn`. (It read it through an `isReady` getter — `canvasDrawn &&
!isLoading` — when this was written; the scrim now reads the flag directly, as
one term of `computeLoadingTerm`, and that getter was deleted in 2026-08 once it
turned out to have no other reader. The scope below is unchanged.) It does
**not** extend to the two views that hang one canvas above several displays —
dotplot and the synteny level (SHARED_CANVAS_VIEWS.md, "The empty frame is
load-bearing"). There, nothing but the container ever repaints the canvas, so a
render that returns early rather than painting is how a hidden track's pixels
survive. That is the half to keep: the repaint is unconditional either way.
Synteny's backend `render` returns `void` with it, so its `canvasDrawn` means
"painted at least once", which is safe because it drives no scrim — `settled`
carries data-readiness separately via `displaysSettled`. Dotplot draws through
`renderBlocks` since the 2026-09 mark port and so does answer the predicate
below; what it does not do is skip the frame, and the case the predicate reads
as "nothing drawn" and the view means as "nothing to draw" is separated by
`paintInert` rather than by a `true` the backend does not believe.

## Invariants

- `renderBlocks` must return `false` when `regions.size === 0`, `true` after
  painting. A backend that always returns `true` will flip `canvasDrawn` on a
  blank canvas.
- Any code path that clears the canvas (clears `rpcDataMap` / display-specific
  data) must call `resetCanvasDrawn()`, either directly via `clearAllRpcData` or
  explicitly.
- The render callback must not add its own "skip" conditions based on fetch-layer
  state; all "nothing to draw" logic belongs in the backend's `renderBlocks`.
