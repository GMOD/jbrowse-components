---
name: gpu-rendering
description: How does a display's data reach the GPU and the screen — the region key, the upload cells, context loss, Canvas2D as the floor and backend parity, stateless renderers, the HAL's traps, and the techniques the GPU path deliberately omits?
kind: spec
---

# GPU rendering

How a canvas display gets bytes onto the GPU and pixels onto the screen. Read
[DISPLAY_PIPELINE.md](DISPLAY_PIPELINE.md) §"Display stacks" and §"Data fetching
pipeline" first. Shaders and antialiasing are in
[GPU_SHADERS.md](GPU_SHADERS.md), the WebGL2 context budget and what a GPU
guarantees in [GPU_PORTABILITY.md](GPU_PORTABILITY.md). A display that paints JSX
SVG on both the on-screen and export paths composes none of this.

## `displayedRegionIndex`

Zero-based index into `view.displayedRegions`, stable unless regions are added,
removed or reordered. **Not** an index into `dynamicBlocks.contentBlocks`: one
displayed region can yield several render blocks that share one GPU buffer and
draw with different scissor clips. It joins `model.rpcDataMap`,
`hal.uploadBuffer(regionKey, ...)` and `RenderBlock.displayedRegionIndex`. A
comparative display keys on `sharedBackendKey(self.id)` instead, and dotplot
carries that hash in the block's field, so the field is the key a block was
uploaded under, not always an index.

## The core contract

- `renderState` is a plain resolved getter, never `undefined`. "The view isn't
  measured yet" is the mixin's `canRender` gate.
- **Forward `renderBlocks`' answer; don't re-derive it** (`rpcDataMap.size === 0`
  and friends). The backend holds the regions map and owns "did real content
  reach the canvas" (ADR-009). Add a guard only for something the backend cannot
  see (alignments' zero-group fetch, MAF's first-paint gate).
- **Overriding `Canvas2DPerRegionRenderingBackend.renderBlocks` silently drops**
  the hi-DPI `prepareCanvas` sizing and the `painted` answer; subclass `draw`
  instead.

## Context-loss recovery

- **A WebGL loss is silent and unfixable in place.** Calls on a lost context are
  no-ops that never throw, `getContext('webgl2')` keeps returning the lost
  context, and `getContext('2d')` returns `null` on any element that once had
  WebGL. Every re-init needs a canvas element that never held a context.
- **The recovery budget is windowed** (`RecoveryBudget`): a lifetime counter would
  spend a second loss an hour later on the first. A successful re-init does not
  reset it, since every flap contains one; a real `webglcontextrestored` or
  manual Retry does. A WebGPU device loss shares the budget, since that path
  re-inits invisibly and uncapped would re-initialize against a dying device for
  the life of the tab.

## Upload patterns

One call, `installUpload(self, backend, { cells, inputs?, encode?, render })`
([ADR-088](../architecture-decision-records/adr-088-one-upload-installer-over-one-cell-contract.md),
[ADR-078](../architecture-decision-records/adr-078-one-upload-autorun-and-a-diff.md)).
`cells` is a map of immutable payloads, diffed by reference on every commit. What
remains per display is what its map is keyed by:

| Key | Use when |
|---|---|
| `displayedRegionIndex` (`PerRegionRenderingBackend`) | each region's data is independent, or a whole-map computed hands back per-region payloads |
| a slot name, via `oneCell` | one payload for the whole view |
| a sibling's `sharedBackendKey`, one canvas-wide block each | one canvas paints several displays |

- **`inputs` is the whole contract.** `encode`'s own reads wake the autorun but
  invalidate nothing, so a wide read there re-runs the diff and encodes nothing.
  Anything a settings change must reach the buffer through goes in `inputs`.
- **Absence is absence.** A whole-view display with nothing fetched leaves the key
  out (`oneCell(0, self.rpcData)` does), so the key is released and the frame
  clears. A fetch that came back *empty* must stay in the map, so `renderBlocks`
  answers true and `canvasDrawn` flips; otherwise the scrim never lifts.
- **Release is per key, never an active-set prune.** A prune computed from one
  display's map would wipe its siblings' buffers on a shared canvas.
- **Alignments keeps its own per-region skip memo**
  (`GpuAlignmentsRenderer.syncRegion`). Delete the HAL buffers and the memo entry
  together, or a returning region with an identical payload skips an upload onto
  destroyed buffers. An unchanged `readYs` identity means "same layout run", so
  color must be baked in the model's own computed downstream of layout
  (`laidOutByGroupUncolored` → `laidOutByGroup`).

## Canvas2D is the floor

Every canvas-drawing display **must** ship a Canvas2D painter, because SVG export
goes through it ([SVG_EXPORT.md](SVG_EXPORT.md)). A shape's `paintBlock` is that
painter. Text dense enough to be per-base (reference sequence letters, alignments
mismatch letters, MAF codon letters) is not a shape: an `OverlayCanvas` over the
backend paints it on every backend, and the export calls the same function after
`paintMarkBlocks`. `createCanvas2DBackend` remains for a third-party display with
no shape at all; no in-tree display uses it.

### Keeping the two backends in parity

SVG export runs the Canvas2D path, so a shader-only tweak silently diverges the
export. Preserve whichever of these the display uses:

- **Constants live in the shader, TS re-exports them** (`//! export-consts:`).
  Never retype a shader constant as a TS literal.
- **One registry, exhaustively keyed.** Multi-layer displays list layers,
  z-order and gating once. Two bands with different draw signatures warrant a
  second mark list, never a second backend registry.
- **A per-instance vertex budget is a cap the other backend lacks.** Where one
  instance draws an unbounded number of marks (the feature display's chevron
  pass), too low a budget silently loses marks past it while Canvas2D keeps
  drawing them, and too high makes every instance pay for every slot. Derive it
  from what the frame can show and test it against the window it feeds
  (`chevronSlotBudget`, `chevronDrawSlots`).

**Intentional divergences — do NOT "fix" these into parity.** GPU rasterization
is watertight while Canvas2D antialiases each primitive independently.

- Canvas2D adds a sub-pixel *overdraw* to close seams (`CANVAS_SEAM_PX`, the
  variant-matrix `f2`) and swaps a thin fill for a 1px centerline stroke
  (synteny sub-pixel ribbons); the shader scales coverage alpha instead.
  Porting a Canvas2D fudge factor into a shader over-widens GPU glyphs.
  Min-width floors, by contrast, are mirrored and must stay in step.
- A `band` on `defineMark` differs at the sub-device-pixel edge: the GPU scissor
  rounds each edge to a device row independently and skips the mark when both
  land on one, where Canvas2D's clip paints an antialiased sliver
  (`{top: 10.6, height: 0.3}` at dpr 1). Every other band edge agrees.
- Synteny: `perpCoverage` measures a per-fragment width from the two edges'
  foreshortenings where `ribbonPerpWidth` measures the whole ribbon from its
  corners, each right for its own decision. The clicked outline is **GPU-only as
  a mark**: `drawSyntenyTrack` strokes it inside its own loop, so the
  `edgeStraight`/`edgeCurve` marks paint nothing on Canvas2D.

## Renderers stay stateless

A GPU renderer owns only the `GpuHal` reference, pre-allocated uniform scratch,
and save/restore UBO scratch where a pass mutates uniforms. It keeps no
region-lifecycle bookkeeping (`installUpload` releases each departed key; the HAL
is the authority on which regions have buffers), no metadata derivable from
`rpcDataMap` (`drawPass` skips a missing buffer; per-region scalars reach
uniforms through a mark's `params(state, region)`), and no mirror of upload data.

**The one legal renderer-held region map** is written **exclusively by the upload
callback** and never mutated in place: `RenderLifecycleMixin` bumps `renderTick`
after every upload, so the cache cannot stale. `GpuAlignmentsRenderer` is the one
display built that way.

## The HAL

`packages/render-core/src/hal/`; `hal/types.ts` is the interface.

- **"Pass" means pipeline.** `PipelineDescriptor` is a pipeline state object, and
  the identifiers around it still say "pass" (`passId`, `drawPass`, `slangPass`,
  `*_PASSES`). WebGPU's render pass is the `beginFrame`/`endFrame` bracket, one
  per frame, plus one per `union` pass drawn in it.
- **A `union` pass draws into a layer of its own** (ADR-273). On WebGPU the
  layer's render pass is submitted ahead of the frame's, so it holds every draw
  of the pass before any composite reads it: the pass's draws must scissor apart,
  and where a later scissor overlaps an earlier one's end column only the
  uncomposited columns go (`uncomposited`). WebGL2 draws in order, so its shared
  column shows the first block's ink alone.
- **`?renderer=webgpu` pins that rung and does not fall past it.** Prove which
  backend ran by asserting on the HAL, not the URL.
- **An empty upload IS the release.** Skipping the call to save an upload leaves
  the previous frame's bytes on the GPU.
- **Replacing a buffer mid-frame is legal because WebGPU defers the release.**
  `destroy()` is validated against `queue.submit`, so freeing a buffer an open
  pass already drew from fails the whole command buffer, blanking every track in
  the frame with only a console validation error. `WebGPUHal` queues releases on
  `pendingDestroy`; `MockHal.replacedWhileDrawn()` is where a renderer test says
  which shape it has.
- **A WebGPU canvas's configuration belongs to the element, not to the HAL.** Two
  HALs can share one element (a `model` prop swap, an init overlapping a
  cancelled one), and an unguarded `unconfigure()` releases the live HAL's.
  Firefox then answers every later frame with `Canvas not configured` and fires
  no context-lost event. `canvasConfiguredBy` (`canvasContext.ts`) guards it;
  reproduce with `products/jbrowse-web/browser-tests/swapchain-steal-probe.ts`.

## What this architecture deliberately does not have

**Depth buffer / early-Z.** Every pass blends, and blending composes correctly
only in draw order. A depth test rejects exactly the fragment a translucent mark
behind it should show through.

**Buffer pooling / sub-allocation.** `uploadBuffer` destroys and recreates one
`GPUBuffer` per `(regionKey, passId)` per upload. Measured and declined: a pan
allocates at the fetch cadence, a pan inside loaded blocks allocates none, and
create time is a negligible share of the gesture. A display whose uploads arrive
per frame would reopen it; none does.

<!-- BEGIN GENERATED MEASUREMENT buffer-churn-pan -->

_Generated by `pnpm autogen` — edit the source, not this block._

| scenario                        | rung   | buffers created |   bytes | buffers freed | time in create | gesture wall | create share | draws/frame | draws/frame max |
| ------------------------------- | ------ | --------------: | ------: | ------------: | -------------: | -----------: | -----------: | ----------: | --------------: |
| two alignments tracks, pan      | WebGPU |          **24** | 1468 KB |            20 |     **0.40ms** |      10784ms |       0.004% |          10 |              48 |
| two alignments tracks, pan back | WebGPU |              24 | 1387 KB |            28 |         0.20ms |       6614ms |       0.003% |          14 |              62 |
| two alignments tracks, 1 px pan | WebGPU |               0 |    0 KB |             0 |         0.00ms |       7930ms |       0.000% |          10 |              20 |
| two alignments tracks, pan      | WebGL2 |          **26** | 1459 KB |            20 |     **0.90ms** |      23991ms |       0.004% |          16 |              50 |
| two alignments tracks, pan back | WebGL2 |              10 |  674 KB |            16 |         0.10ms |       5117ms |       0.002% |          16 |              52 |
| two alignments tracks, 1 px pan | WebGL2 |               0 |    0 KB |             0 |         0.00ms |       4998ms |       0.000% |          10 |              20 |
| one alignments track, pan       | WebGPU |              12 |  733 KB |            10 |         0.10ms |       6126ms |       0.002% |           5 |              24 |
| one alignments track, pan back  | WebGPU |              12 |  632 KB |            14 |         0.00ms |       4018ms |       0.000% |           7 |              28 |
| one wiggle track, pan           | WebGPU |               2 |    5 KB |             2 |         0.00ms |       3457ms |       0.000% |           1 |               3 |


<!-- END GENERATED MEASUREMENT buffer-churn-pan -->
