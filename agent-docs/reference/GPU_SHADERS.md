---
name: gpu-shaders
description: How are GPU shaders kept correct — WGSL-only validation, the JS codegen and SLANG_VERSION bumps, the shape library, absolute-bp precision, antialiasing ramps, and scoring a pass's pixels on a real GPU?
kind: spec
---

# GPU shaders

Edit the `.slang` and run `pnpm gen:shaders`, never the `*.generated.ts`; the
header of `packages/shader-tools/src/build-shaders.ts` documents the directives.
Decisions: ADRs 005, 051, 061, 098. The plugin-author guide is
[Creating a GPU display](https://jbrowse.org/jb2/docs/developer_guides/creating_gpu_display/).

## Compiling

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
  missing builtin in `MATH_BUILTINS`.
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
past ~16 Mbp.

- **Every position array that crosses the worker boundary is absolute genomic
  uint32**, never `regionStart`-relative. Reversal is the drawing layer's job.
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
original block extent, and is not what the ribbon is drawn from. Interpolating a
mate position across it shipped once and was reverted: use
`SyntenyResolveMatchingRegion`, gated on `featureData.hasCigar`.

### The same hazard on the CSS side

CSS cannot carry `view.offsetPx` (past 1e10 on hg38 chr1), so overlay chrome lays
out in the staticBlocks frame and shifts by
`LinearGenomeView.staticBlocksTranslateX`. `paddingSpans`, `gridlineTicks` and
`scalebarLabels` publish `x` in that frame; `scalebarRefNameLabels` publishes
screen x.

### Genome-size limits

A single reference sequence must be under 2³² = 4.29 Gbp. Accepted.

## Canvas scaling & hi-DPI

Uniforms are in CSS pixels and the HAL sizes the backing store, so don't scale a
GPU canvas by `devicePixelRatio`. A 2D overlay canvas goes through
`prepareCanvas`. The CSS box is the store over the dpr (`canvasAxis`), and a box
past its extent counts as scrollable overflow, so a canvas ending at a scroll
container's content edge needs an ancestor that clips.

## Antialiasing ramps

The recurring bug is a ramp measured with `fwidth`, which overshoots a true
gradient by up to √2, or geometry with no room for it. A too-wide linear ramp
dilutes a mark rather than fattening it.

- **Distance already in pixels** (`|∇d| = 1`): `edgeCoverage(signedInkCssPx, dpr)`.
  A shader reaching it without a `devicePixelRatio` uniform fails `gen:shaders`. A
  varying set from the same screen y the vertex converts to clip is in this case.
- **A distance in no known unit** (`pointGlyph`): `aaGradient`, as the full width.
- **Tiled cells and marks that stack**: no per-quad AA, deliberately. Hi-C bins
  share exact edges and antialiasing each makes seams; wiggle step-line quads and
  the coverage band's segments stack.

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
