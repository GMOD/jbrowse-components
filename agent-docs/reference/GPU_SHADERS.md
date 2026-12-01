---
name: gpu-shaders
description: How are GPU shaders kept correct — generated modules, WGSL-only validation, hi-DPI scaling, antialiasing ramp widths, what the coverage band cannot antialias, and how to score a pass's pixels on a real GPU?
kind: spec
---

# GPU shaders and antialiasing

## Shaders (Slang codegen)

Edit the `.slang` and run `pnpm gen:shaders`, never the `*.generated.ts`; the
header of `packages/shader-tools/src/build-shaders.ts` documents the directives.
Conventions and declines:
[ADR-005](../architecture-decision-records/adr-005-shader-codegen-slang.md),
[ADR-061](../architecture-decision-records/adr-061-webgl2-glsl-comes-from-the-regex-adapter.md).

### WGSL validates what GLSL waves through

A shader can compile for WebGL2 and fail `createShaderModule` on WebGPU, so
`gen:shaders` runs Tint, the validator inside Chrome.

- **Derivatives (`ddx`/`ddy`/`fwidth`) must sit in uniform control flow.**
  Branching on a varying and taking a derivative inside the branch fails. Pick
  only the SDF per branch and run the derivative and ramp once after it
  (`pointMark.slang`), or branch only on a uniform (`wiggleScatter.slang`'s
  disc or square).

## Scoring a pass's pixels on a real GPU

`node --experimental-transform-types scripts/gpu-pixels/run.ts [fixture…]`
draws a pass's generated WGSL at 4 samples and at 1 and scores both against an
ideal scene. It answers whether a
pass draws at one sample without a visual trade, the question
`//! coverage: analytic` turns on. The header of `run.ts` lists the flags.

- **Judge one sample against the fixture's supersampled reference**, not against
  the 4-sample render: a pass that ramps its own edges still differs under MSAA.
- **A fixture's `budget`** makes the run exit 1 when its one-sample render
  regresses, and the Shaders job in `push.yml` runs it on every push, so a
  fixture without a `budget` is a measurement and one with a budget is a gate.
- **`--supersample=32`** for a pass that measures its own coverage: the default
  8x8 reference rounds a straight edge as 4x MSAA does, which reads such a pass
  worse than it is.

## Canvas scaling & hi-DPI

- **GPU canvases:** uniforms are in CSS pixels and the HAL sizes the backing
  store. Do not scale by `devicePixelRatio`.
- **2D overlay canvases** go through `prepareCanvas`; skipping it blurs on
  Retina.
- **The CSS box is the store over the dpr** (`canvasAxis` says why), so at the
  far edge Canvas2D half-paints the last device px and the GPU spreads the
  extent over the whole store, under half a device px, which we accept. A box
  past its extent counts as scrollable overflow (seen below dpr 0.9), so a canvas
  ending at a scroll container's content edge needs an ancestor that clips.

## Antialiasing ramps: how wide, and where the width comes from

The recurring bug is an **AA ramp whose width was measured with `fwidth`, and/or
whose geometry had no room for it.** `fwidth` is `|ddx| + |ddy|`, overshooting a
true gradient by up to √2. A too-wide *linear* ramp does not thicken a mark, it
dilutes it (the half-max contour does not move), so look for dilution, not a fat
line. The one `fwidth(` call site is `sequenceCell.slang`'s, over an
axis-aligned px varying, where `fwidth` is the gradient.

The right width depends on what the SDF is measured in:

- **Distance already in pixels** (synteny `perpCoverage`, dotplot capsule, wiggle's
  capsule, the xyplot bar's horizontal cuts, the feature chevrons' arms):
  `|∇d| = 1`, so the full width is `aaPx(dpr)`. Call
  `edgeCoverage(signedInkCssPx, dpr)`; a shader reaching it without a
  `devicePixelRatio` uniform fails `pnpm gen:shaders`
  ([ADR-098](../architecture-decision-records/adr-098-one-ramp-one-unit-and-the-build-checks-it.md)).
  **A varying set from the same screen y the vertex converts to clip is in this
  case** (`vertCoverage`, `barInkPx`).
- **Not a perpendicular distance in known units** (quad-local SDFs whose scale
  differs per shape, as in `pointGlyph`): measure with `aaGradient`, taken as the
  **full** width.
- **Tiled cells** (hi-C bins): no per-quad AA at all, deliberately. Bins share
  exact edges, so antialiasing each produces seams. The same refusal covers marks
  that STACK (wiggle step-line quads, the coverage band's SNP/modification
  segments). See §"What the coverage band cannot antialias".

### What the coverage band cannot antialias

**The same change does not go on the alignments coverage band**, because every
mark there shares a horizontal edge with another:

- `coverageSnp` / `coverageMod` segments **stack** (each accumulates `yOffset`), so
  per-fragment alpha on both sides of the shared edge composites to less than full
  ink and leaks the grey depth bar (Kilgard & Bolz's conflation, which MSAA avoids
  by keeping coverage exclusive per sample).
- The topmost segment's top **coincides** with `coverageBar.slang`'s depth-bar top
  when a position is fully mismatched. Ramping one puts a grey fringe above the
  column; ramping both puts up to 0.25 of one there.
- `coverageInterbase` is already `floor(… + 0.5)` on both y edges, deliberately.
