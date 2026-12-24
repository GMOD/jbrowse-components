---
name: gpu
description: How a display's data reaches the GPU — the region key, upload cells, context loss, Canvas2D as the floor and backend parity, the HAL's traps, shader compiling and the JS codegen, bp precision, antialiasing ramps, and scoring a pass's pixels.
kind: spec
---

# GPU rendering and shaders

Read [DISPLAY_PIPELINE.md](DISPLAY_PIPELINE.md) §"Display stacks" and §"Data
fetching pipeline" first. The WebGL2 context budget, memory ceilings and canvas
caps are in [ARCHITECTURAL_LIMITS.md](ARCHITECTURAL_LIMITS.md). A display that
paints JSX SVG on both the on-screen and export paths composes none of this.
The plugin-author guide is
[Creating a GPU display](https://jbrowse.org/jb2/docs/developer_guides/creating_gpu_display/).

## `displayedRegionIndex`

Zero-based index into `view.displayedRegions`, **not** into
`dynamicBlocks.contentBlocks`: one displayed region can yield several render
blocks that share one GPU buffer and draw with different scissor clips. A
comparative display keys on `sharedBackendKey(self.id)` instead, so the field is
the key a block was uploaded under, not always an index.

## The core contract

- `renderState` is a plain resolved getter, never `undefined`. "The view isn't
  measured yet" is the mixin's `canRender` gate.
- **Forward `renderBlocks`' answer; don't re-derive it** (`rpcDataMap.size === 0`
  and friends). The backend holds the regions map and owns "did real content
  reach the canvas" (ADR-009). Add a guard only for something the backend cannot
  see (alignments' zero-group fetch, MAF's first-paint gate).
- **A backend subclass implements `draw`, never `render`/`renderBlocks`.**
  Overriding `Canvas2DPerRegionRenderingBackend.renderBlocks` drops the hi-DPI
  `prepareCanvas` sizing and the `painted` answer.

## Context-loss recovery

- **A WebGL loss is silent and unfixable in place.** Calls on a lost context are
  no-ops that never throw, `getContext('webgl2')` keeps returning the lost
  context, and `getContext('2d')` returns `null` on any element that once had
  WebGL. Every re-init needs a canvas element that never held a context.
- **The recovery budget is windowed** (`RecoveryBudget` in
  `useRenderingBackend`), and a successful re-init does not reset it, since every
  flap contains one; `reset` runs only on a genuine `webglcontextrestored` or a
  manual Retry.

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

- **`inputs` is the whole contract, and it is narrow, never `renderState`.**
  `encode`'s own reads wake the autorun but invalidate nothing, so a wide read
  there re-runs the diff and encodes nothing. Anything a settings change must
  reach the buffer through goes in `inputs`. Too narrow fails visibly; too wide
  rebuilds identical buffers every frame of a height drag.
- **Absence is absence.** A whole-view display with nothing fetched leaves the key
  out (`oneCell(0, self.rpcData)` does), so the key is released and the frame
  clears. A fetch that came back *empty* must stay in the map, so `renderBlocks`
  answers true and `canvasDrawn` flips; otherwise the scrim never lifts.
- **An empty upload IS the release**, so upload an empty pack unguarded.
  Skipping the call leaves the previous frame's bytes on the GPU.
- **Release is per key, never an active-set prune.** A prune computed from one
  display's map would wipe its siblings' buffers on a shared canvas.
- **Alignments keeps its own per-region skip memo**
  (`GpuAlignmentsRenderer.syncRegion`). Delete the HAL buffers and the memo entry
  together, or a returning region with an identical payload skips an upload onto
  destroyed buffers. An unchanged `readYs` identity means "same layout run", so
  color must be baked in the model's own computed downstream of layout
  (`laidOutByGroupUncolored` → `laidOutByGroup`). Its keys follow the lane's
  group key, not its stacking position, so hiding or moving a lane leaves the
  others' memo whole.

## Renderers stay stateless

A GPU renderer owns the `GpuHal`, uniform scratch and nothing region-lifecycle:
`installUpload` releases departed keys, `drawPass` skips a missing buffer, and
per-region scalars reach uniforms through a mark's `params(state, region)`. The one
legal renderer-held region map is written only by the upload callback and never
mutated in place (`GpuAlignmentsRenderer`).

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
  variant-matrix `f2`). The mark shapes add it only where the next cell in the
  row abuts and is opaque, so covers it (`seamedInstances`): beside a
  translucent fill it doubles a sub-pixel mark's ink. Canvas2D also swaps a thin
  fill for a 1px centerline stroke (synteny sub-pixel ribbons); the shader
  scales coverage alpha instead. Porting a Canvas2D fudge factor into a shader
  over-widens GPU glyphs. Min-width floors, by contrast, are mirrored and must
  stay in step.
- A `band` on `defineMark` differs at the sub-device-pixel edge: the GPU scissor
  rounds each edge to a device row independently and skips the mark when both
  land on one, where Canvas2D's clip paints an antialiased sliver
  (`{top: 10.6, height: 0.3}` at dpr 1). Every other band edge agrees.
- Dotplot: `drawDotplotInstances` strokes a run of same-colored alignments as
  one path, so a crossing within the run draws at one alignment's opacity on
  Canvas2D and in the export. The GPU blends each alignment, so it darkens there.
- Synteny: `perpCoverage` measures a per-fragment width from the two edges'
  foreshortenings where `ribbonPerpWidth` measures the whole ribbon from its
  corners, each right for its own decision. So a ribbon thin only part way,
  sheared in curve mode or at an inversion's crossing, keeps its fade floor there
  on the GPU and fills at its true width on Canvas2D. Above dpr 1 the shader draws
  a thin match tile down to one output pixel wide (`minWidthPx`) where Canvas2D
  strokes 1 CSS px at every ratio, which keeps an SVG export the same from any
  screen. The clicked outline is **GPU-only as a mark**: `drawSyntenyTrack`
  strokes it inside its own loop, so the `edgeStraight`/`edgeCurve` marks paint
  nothing on Canvas2D.

## The HAL

`packages/render-core/src/hal/`; `hal/types.ts` is the interface.

- **A `union` pass draws into a layer of its own** (ADR-273). On WebGPU the
  layer's render pass is submitted ahead of the frame's, so it holds every draw
  of the pass before any composite reads it: the pass's draws must scissor apart,
  and where a later scissor overlaps an earlier one's end column only the
  uncomposited columns go (`uncomposited`). WebGL2 draws in order, so its shared
  column shows the first block's ink alone.
- **`?renderer=webgpu` pins that rung and does not fall past it.** Prove which
  backend ran by asserting on the HAL, not the URL.
- **Replacing a buffer mid-frame is legal because WebGPU defers the release**
  (`pendingDestroy`); `MockHal.replacedWhileDrawn()` is where a renderer test
  says which shape it has.
- **A WebGPU canvas's configuration belongs to the element, not to the HAL.** Two
  HALs can share one element (a `model` prop swap, an init overlapping a
  cancelled one), and an unguarded `unconfigure()` releases the live HAL's.
  Firefox then answers every later frame with `Canvas not configured` and fires
  no context-lost event. `canvasConfiguredBy` (`canvasContext.ts`) guards it;
  reproduce with `products/jbrowse-web/browser-tests/swapchain-steal-probe.ts`.

## Canvas scaling & hi-DPI

Uniforms are in CSS pixels and the HAL sizes the backing store, so don't scale a
GPU canvas by `devicePixelRatio`. At one sample a 1 CSS px mark inks one or two
columns at a fractional ratio, depending on where it lands, so the pileup floors
its marks at `hairlinePx`, a whole number of device px, on every backend. A 2D
overlay canvas goes through `prepareCanvas`. The CSS box is the store over the
dpr (`canvasAxis`), and a box past its extent counts as scrollable overflow, so a
canvas ending at a scroll container's content edge needs an ancestor that clips.
The backing-store caps and the reported scale are in
[ARCHITECTURAL_LIMITS.md](ARCHITECTURAL_LIMITS.md).

## No depth buffer

Every pass blends, and blending composes only in draw order. Buffer pooling was
declined at `GpuHalBase.uploadBuffer`.

## Compiling shaders

Edit the `.slang` and run `pnpm gen:shaders`, never the `*.generated.ts`; the
header of `packages/shader-tools/src/build-shaders.ts` documents the directives.
Decisions: ADRs 005, 051, 061, 098.

- **WGSL validates what GLSL waves through.** `gen:shaders` runs Tint.
  Derivatives must sit in uniform control flow: pick only the SDF per branch and
  run the derivative and ramp once after it (`pointMark.slang`), or branch only on
  a uniform.
- **A `.slang` that fails to compile leaves its old artifacts in place**, and tsc
  and jest pass against them; `gen:shaders --check` names the shader. The likeliest
  cause: a pass naming a packed color uniform must `import colorPack;` itself,
  since a plain `import` does not re-export.
- **Declare a palette uniform `float4[N]`, never a scalar array.** slangc
  v2026.5.2 segfaults (signal 11, no diagnostic) on a scalar array element passed
  to a cross-module function, for WGSL only, so everything is green until the
  WebGPU backend.
- **Import a constant from `<base>.consts.generated.ts`**, or from the package a
  `consts-out`/`js-export-out` names, never through a module that passes it along
  ([EAGER_BUNDLE.md](EAGER_BUNDLE.md) §"A namespace import is the unit").

## The JS codegen

**What has to agree:** a number the user reads, and a semantic decision (chevrons
per line, glyph kind, that a degenerate span is a *point*). Where a mark lands, to
the pixel, is best effort per backend, so don't add an export or a test to close a
sub-pixel gap.

Adding to `//! js-export`:

- **The bar:** the formula has a branch, a magic constant, a pixel snap, or a
  constant only the shader's uniforms give meaning to. A signature taking
  `Uniforms`, returning clip space or a color splits into a pure scalar core and a
  thin wrapper. A liftable function that stays out gets a `//! js-skip` with its
  reason; a full `gen:shaders` prints the undecided.
- A cross-package consumer adds `//! js-export-out: <path>`, and an entry in that
  package's hand-maintained `exports` map.
- Sweep the generated twin against the retired hand-written one over the inputs
  where it historically broke (copy `alphaShaderParity.test.ts`), then delete the
  fixture. If the sweep fails, decide which side is right first.

Bumping `SLANG_VERSION`: `pnpm gen:shaders` and read the generated diff, then
**`pnpm check-shader-oracle`**, the real gate, which sweeps each function against
slangc's C++. A disagreement is a bug in `wgslToJs.ts`, except:

- A float32 of magnitude M carries up to `M * 2^-24` of rounding the float64 twin
  does not, so `agrees()` takes slack from the widest FLOAT argument.
- **A function the emitter refuses leaves the sweep silently.** After making
  something liftable, check the comparison count moved; the usual cause is a
  missing builtin in `MATH_BUILTINS` or `HELPER_BUILTINS` (`wgslToJs.ts`).
- `lerp` and `step` cannot be refereed: slangc lowers them differently for cpp.
- A `float2` parameter keeps a function out of the sweep. To probe one function in
  real float32, compile the `.slang` the way `check-oracle.ts` does, not a
  `Math.fround` model.

## The shape library

Two real consumers first; never add a mode flag to serve the second, since two
named functions compose. **The quad the vertex stage emits and the ramp the
fragment stage shades are sized from one number.** Pad one without the other and
the ramp is clipped at the quad edge: a hard 50%-alpha edge and a thin line.

## BP precision

Float32 loses ~256 bp at 3 Gbp, and a uint32 converted in one step loses precision
past ~16 Mbp. Reversal is the drawing layer's job.

- An LGV pass calls its plugin's `bpToClipX(uint, Uniforms)`, never `hpToClipX` /
  `hpSplitUint` directly: the wrapper cannot be handed an already-converted float.
- **Pass each end of an axis-aligned span through `guardBandClipX` before building
  anything from it.** A quad corner `lerp`ed off an end 1e8 px away carries that
  end's rounding onto the visible edge (`far-corner-*` in `scripts/gpu-pixels`). A
  sloped segment keeps its far end (ADR-067).
- `bpAtPx` (render-core) is the pixel-to-base direction; `basePaintedAt` is already
  exact and must not be "fixed" to match. They differ only where x is whole, so a
  parity test has to sample there.

### Synteny + dotplot

A corner is cumulative bp, past uint32 on large assemblies, so each is one Float32
`bpRel = cumBp − base` against a per-axis fetch-time base; `computeTransform` folds
the pan in float64. Subtract in Float64 and narrow the result. Build visible
geometry from the near corner, never as a difference of two far ones.

`FeatPos` (`starts`/`ends`/`mateStarts`/`mateEnds`) is chromosome-local, holds the
original block extent, and is not what the ribbon is drawn from. Don't
interpolate a mate position across it: use `SyntenyResolveMatchingRegion`, gated
on `featureData.hasCigar`.

### The same hazard on the CSS side

CSS cannot carry `view.offsetPx` (past 1e10 on hg38 chr1), so overlay chrome lays
out in the staticBlocks frame and shifts by
`LinearGenomeView.staticBlocksTranslateX`. `paddingSpans`, `gridlineTicks` and
`scalebarLabels` publish `x` in that frame; `scalebarRefNameLabels` publishes
screen x.

### Genome-size limits

A single reference sequence must be under 2³² = 4.29 Gbp. Accepted.

## Antialiasing ramps

The recurring bug is a ramp measured with `fwidth`, which overshoots a true
gradient by up to √2, or geometry with no room for it. A too-wide linear ramp
dilutes a mark rather than fattening it.

- **Distance already in pixels** (`|∇d| = 1`): `edgeCoverage(signedInkCssPx, dpr)`.
  A shader reaching it without a `devicePixelRatio` uniform fails `gen:shaders`. A
  varying set from the same screen y the vertex converts to clip is in this case.
- **A distance in no known unit** (`pointGlyph`): `aaGradient`, as the full width.
- **Tiled cells and marks that stack**: no per-quad AA, deliberately. Hi-C bins
  and a step `line` mark's quads share exact edges and antialiasing each makes
  seams; the coverage band's segments stack.

### What the coverage band cannot antialias

Every coverage mark shares a horizontal edge with another. `coverageSnp` /
`coverageMod` segments stack, so per-fragment alpha on both sides composites to
less than full ink; the topmost segment's top coincides with the depth bar's, so a
ramp there puts a grey fringe above the column; `coverageInterbase` snaps both y
edges with `floor(… + 0.5)`.

## Scoring a pass's pixels on a real GPU

`node --experimental-transform-types scripts/gpu-pixels/run.ts [fixture…]` draws a
pass's WGSL at 4 samples and at 1 and scores both against an ideal scene, the
question `//! coverage: analytic` turns on. Judge one sample against the fixture's
supersampled reference, not the 4-sample render. A fixture with a `budget` is a
gate in CI and one without is a measurement. Pass `--supersample=32` for a pass
that measures its own coverage: the default 8x8 reference rounds a straight edge
as 4x MSAA does.
