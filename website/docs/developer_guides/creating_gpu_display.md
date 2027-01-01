---
title: GPU displays
description:
  Write a shape of your own when no shared one fits, and declare it as a mark
  the WebGPU, WebGL2 and Canvas2D backends all draw
guide_category: Plugins
---

For a plugin author who has built the display in
[](/docs/developer_guides/plotting_features) and needs a drawing that no library
shape makes, over more data than a plain canvas keeps up with. You write a
**shape**: a shader, the uniforms it reads, a Canvas2D painter and the box each
instance paints. The worker, the model and the component stay as that guide left
them.

:::tip Shorter routes first

1. [A `marks` config](/docs/config_guides/mark_display) plots a field of a file
   with no plugin.
2. [A library shape](/docs/developer_guides/plotting_features#library-shapes)
   needs no shader, painter or hit test.
3. [A Canvas2D-only display](/docs/developer_guides/plotting_features#drawing-no-library-shape-fits)
   is one draw function, enough below about 100,000 features a frame.

:::

`@jbrowse/render-core` and `@jbrowse/shader-tools` are `@experimental`: build
against the version your JBrowse release ships, and expect to rebuild on
upgrade. Shaders compile at build time, so this is a
[build-step plugin](/docs/developer_guides/simple_plugin).

## Architecture overview

<Figure caption="The worker sends data to the GPU when the region changes; every later frame redraws what the GPU already holds, so panning and zooming within the loaded region redraw without a fetch." src="/img/gpu_display_tldr.png" />

<Figure caption="The dashed boxes are where a change enters: rpcProps() above the worker, gpuProps() at the upload autorun, everything else at the frame." src="/img/gpu_display_lifecycle.png" />

Two autoruns run for as long as the display is open. The upload autorun sends
each region whose entry changed to the backend, and the render autorun redraws
after every upload and on every scroll, zoom or resize. `installUpload` installs
both.

The backend sits on a HAL (Hardware Abstraction Layer) that picks WebGPU, WebGL2
or Canvas2D at run time. Your shape reaches it through its mark, never by
calling WebGPU or WebGL2.

## Shapes and marks

A **shape** (`MarkShape<TChannels, TParams>`) defines geometry and picking in
four members, all reading the same channel arrays:

- `pass`: the shader, and the packer that fills its instance buffer
- `writeUniforms`: what reaches the GPU per block
- `paintBlock`: the Canvas2D painter, which is also the SVG export
- `ink`: the box each instance paints, which gives the hit test and the hover
  highlight

A **mark** (`defineMark({ shape, channels, params })`) binds a shape to one
display, by picking the payload arrays and the render-state values it reads.

The example's shape is a box from `start` to `end`, grown up from the canvas
bottom to the feature's score. `barMark` in the library draws the same box with
rows, color scales and a movable baseline; this one is small enough to read
whole. Keep a new shape beside the display that uses it.

## Files to create

These are the files of `example-plugins/score-example/`. This guide writes
`scoreMark.ts` and `shaders/score.slang`:

<!-- BEGIN GENERATED EXAMPLE_PLUGIN_TREE -->

```text
src/
  index.ts                       the plugin class; installs the display, the RPC method and the feature panel
  LinearScoreDisplay/
    configSchema.ts              config slots (encoding.color, encoding.y)
    findScoreHit.ts              the display's hit: `nearestMarkHit` asks the mark's `hitNearest` (implied by its `ink`) about every instance under the cursor
    index.ts                     registers the display type; the model and the component both load lazily
    model.ts                     MST model: rpcDataMap, renderState, fetchNeeded, startRenderingBackend, renderSvg
    renderSvg.tsx                SVG export: the mark list painted through renderDisplaySvg
    scoreMark.ts                 the `score` shape: score.slang's pass, its uniform write, and the placement its painter (also the SVG export) and its ink (the hit test and the highlight) both read
    scoreMarks.ts                ScoreRenderState, the mark list (one `score` mark over the RPC payload) and the backend type
    components/
      ScoreDisplayComponent.tsx  React: DisplayChrome wrapping the canvas; builds the backend from the mark list
    shaders/
      score.slang                the `score` shape's shader: one box per feature, compiled by gen:shaders
  ScoreFeaturePanel/
    index.tsx                    adds a panel to the feature details widget
  ScoreRPC/
    GetScoreData.ts              worker: fetch features from the adapter, then encode
    index.ts                     registers the RPC method
    rpcTypes.ts                  ScoreRegionData and the RPC arg types
```

<!-- END GENERATED EXAMPLE_PLUGIN_TREE -->

## Step 1: Define data types

The worker sends one payload per region, the arrays `encodeFeatures` packs:

<!-- include: example-plugins/score-example/src/ScoreRPC/rpcTypes.ts#region-data -->

```ts
// One region's worth of features as the encoder packs them: parallel typed
// arrays, `x`/`x2` absolute genomic uint32 (never region-relative, so they
// cross the worker boundary without precision loss) and `y` the raw score,
// plus the score extremes. The shape reads the arrays under these names.
export type ScoreRegionData = Encoded<'y'>
```

Everything else the drawing reads is in the render state, recomputed every
frame. The model resolves the color to the packed number the shader takes, and
folds the regions' score extremes into one domain:

<!-- include: example-plugins/score-example/src/LinearScoreDisplay/scoreMarks.ts#render-state -->

```ts
// Recomputed cheaply every frame without fetching: the canvas dimensions
// (required, to size the backing store) plus what the drawing reads
export interface ScoreRenderState {
  canvasWidth: number
  canvasHeight: number
  // packed ABGR (`cssColorToABGR`), resolved once in the model so both backends
  // are handed the same number
  color: number
  // the score range the boxes are placed through, from the loaded regions'
  // extremes, so a box's height means the same in every region
  domainY: [number, number]
}
```

## Step 2: Write the shader

JBrowse shaders are written in Slang and compile to WGSL (WebGPU) and GLSL
(WebGL2). A shader imports a module by bare name, such as `import hpmath;`. The
shared ones are in `packages/render-core/src/shaders/`:

- `hpmath` for the high-precision genomic→pixel transform
- `colorPack` for unpacking packed colors
- `valueScale` for placing a value on a `[min, max]` domain
- `capsule`, `rowRect`, `pointGlyph` and `diagonalGrid`, each one mark's
  geometry with its antialiasing

The example declares its uniforms inline. If several passes share a struct, put
it in a sibling module (`scoreUniforms.slang`, starting `module scoreUniforms;`
with a `public struct`).

Write the geometry once, in the shader. `//! js-export` compiles a function to
TypeScript as well, and `//! export-consts` does the same for a constant, so the
painter and the hit test in Step 3 import the shader's own arithmetic:

<!-- include: example-plugins/score-example/src/LinearScoreDisplay/shaders/score.slang -->

```slang
// The score shape: one box per instance, spanning x->x2 and grown up from the
// canvas bottom to its score on the shared value scale, every box in the one
// uniform ABGR color. The box height is written here once and lifted into a
// TypeScript twin, which the painter and the hit test read.
//! targets: wgsl, glsl
//! export-consts: MIN_WIDTH_PX
//! js-export: scoreBarHeightPx

import hpmath;
import colorPack;
import valueScale;

public static const uint VERTS_PER_INSTANCE = 6u;

// Narrowest a box paints, in CSS px, so a 1bp feature still shows at
// chromosome zoom. Both backends floor at this constant.
static const float MIN_WIDTH_PX = 1.0;

struct ScoreInstance {
  uint  x  : ATTR0;
  uint  x2 : ATTR1;
  float y  : ATTR2;
};

struct Uniforms {
  // hpmath genomic->clip transform (hi, lo, +/-clippedLengthBp)
  float3 bpRangeX;
  float  zero;
  // CSS px of the block column clip space spans, not the whole canvas
  float  viewportWidth;
  float  canvasHeight;
  // the [min, max] a score is placed through, set by the display from the
  // loaded regions' extremes so every region's boxes share one scale
  float  domainMin;
  float  domainMax;
  uint   color;
};
[[vk::binding(1, 0)]] ConstantBuffer<Uniforms> u;

float bpToClipX(uint bp, Uniforms u) {
  return hpToClipX(hpSplitUint(bp), u.bpRangeX, u.zero);
}

// valueScale's valueToYPx is the scale the library's own `point` and `bar`
// shapes read; the box's anchor — its foot on the canvas bottom — is this
// shape's own.
float scoreBarHeightPx(float score, float domainMin, float domainMax, float canvasHeight) {
  return canvasHeight - valueToYPx(score, domainMin, domainMax, canvasHeight);
}

struct VsOut {
  float4 position : SV_Position;
  float4 color    : COLOR0;
};

[shader("vertex")]
VsOut vs_main(ScoreInstance inst, uint vid : SV_VertexID) {
  // quadLocal maps the 6 vertices to the corners of a unit box: x/y each 0 or 1.
  float2 local = quadLocal(vid);

  // An end can lie 1e8 px off screen, where a corner interpolated from it rounds
  // onto the visible edge, so both come in to the guard band first.
  float x1 = guardBandClipX(bpToClipX(inst.x, u), u.viewportWidth);
  float x2 = guardBandClipX(bpToClipX(inst.x2, u), u.viewportWidth);
  // reversal-safe: it is baked into bpRangeX's negated length, so x2 < x1 on a
  // reversed block and the widening grows the same way
  x2 = extendToMinWidthX(x1, x2, MIN_WIDTH_PX, u.viewportWidth);
  float x = local.x < 0.5 ? x1 : x2;

  float barHeightPx = scoreBarHeightPx(inst.y, u.domainMin, u.domainMax, u.canvasHeight);
  // local.y: 0 = top of the box, 1 = bottom (canvas bottom edge).
  float yPx = (u.canvasHeight - barHeightPx) + local.y * barHeightPx;

  VsOut o;
  o.position = float4(x, yPxToClipY(yPx, u.canvasHeight), 0.0, 1.0);
  o.color = unpackRGBA(u.color);
  return o;
}

[shader("fragment")]
float4 fs_main(VsOut fragIn) : SV_Target {
  return fragIn.color;
}
```

Compile it, and again after every edit:

```bash
pnpm add -D @jbrowse/shader-tools@next webgpu
npx jbrowse-build-shaders --watch
```

`jbrowse-build-shaders` scans from the project root for `*.slang`, fetches a
pinned `slangc` on first use, and writes each `*.generated.ts` next to its
source. Inside this repo the same tool is `pnpm gen:shaders`.

- **`webgpu`** is optional. With it installed, the build checks the WGSL with
  Tint, the validator inside Chrome, so a shader WebGPU would refuse fails the
  build. Without it, the browser falls back to WebGL2 for that shader.
- **`--watch`** rebuilds on each save, compiling only the files that changed.
- **`--check`** reports which generated files are stale without compiling, for a
  CI step or a pre-commit hook.

You now have a compiled shader as TypeScript modules beside `score.slang`.
Commit them, and never edit one by hand.

### Which generated module to import

A bundler takes a namespace import
(`import * as shader from './score.generated.ts'`) whole, so one value imported
by eager code brings the entire module into the startup bundle. In a state
model, import a constant from `.consts.`:

| Module                      | Holds                                                             | Import it from                                                   |
| --------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------- |
| `score.generated.ts`        | `SOURCE`, and a re-export of the next two                         | the shape, which hands it to `slangPass`                         |
| `score.iface.generated.ts`  | uniform + instance layout, the typed packers, `VERTEX_ATTRIBUTES` | code that packs or reads a buffer                                |
| `score.consts.generated.ts` | the `//! export-consts` values, and nothing else                  | a state model, a hit test, or anything else that wants a number  |
| `score.js.generated.ts`     | the `//! js-export` functions as scalar TypeScript                | the painter and the hit test, which run the shader's own math    |
| `score.wgsl.generated.ts`   | the compiled WGSL                                                 | nothing: `SOURCE.wgsl()` loads it when a WebGPU backend is built |
| `score.glsl.generated.ts`   | the compiled WebGL2 stages                                        | nothing: `SOURCE.glsl()` loads it when a WebGL2 backend is built |

<details>
<summary>Every export of the generated modules</summary>

A shader gets only the exports it needs, so a render-only one has no compute
entry point.

<!-- BEGIN GENERATED SHADER_EXPORTS -->

<!-- prettier-ignore -->
| Export | What it is |
| --- | --- |
| `INSTANCE_STRIDE_BYTES` | bytes per instance in the packed buffer |
| `INSTANCE_STRIDE_WORDS` | the same stride in 4-byte words |
| `INSTANCE_OFFSET_F32 / _U32 / _I32` | per-field word indices, one map per typed-array view; only the views the instance fields actually use are emitted |
| `InstanceArrays` | one input array per instance field, the argument `packInstances` takes |
| `packInstances` | interleaves parallel arrays into one instance buffer |
| `getInstance<Field>` | reads one instance field out of a packed buffer, through that field's own typed view |
| `setInstance<Field>` | writes one instance field into a packed buffer, through that field's own typed view |
| `getInstance<Field> (vector field)` | reads one component of a vector instance field; takes a component index |
| `setInstance<Field> (vector field)` | writes a whole vector instance field; takes one value per component |
| `setUniform<Field>` | writes one element of an array-valued uniform slot, through that field's own typed view; takes every component so an element cannot be half-written |
| `InstanceWriter` | append-at-a-time writer over the packed instance layout, for an encoder whose instance count is not known up front |
| `WGSL_SOURCE` | the compiled WGSL, in `<base>.wgsl.generated.ts`; reach it through `SOURCE.wgsl()` |
| `GLSL_VERTEX` | the compiled WebGL2 vertex stage, in `<base>.glsl.generated.ts`; reach it through `SOURCE.glsl()` |
| `GLSL_FRAGMENT` | the compiled WebGL2 fragment stage, beside the vertex stage |
| `SOURCE` | a loader per target, `wgsl()` and `glsl()`, each an `import()` of the module holding that text alone; `slangPass` puts it on the descriptor and the HAL awaits it when it is built |
| `BINDINGS` | every binding the shader declares and the stages that read it; the WebGPU bind-group layout is built from it |
| `VERTS_PER_INSTANCE` | vertices per instance, from the shader's const of that name; the draw call reads it |
| `TOPOLOGY` | the primitive topology `vs_main` emits for, when the shader declares one |
| `BLEND_STATE` | the blend the fragment stage's output wants, when the shader declares one |
| `COVERAGE` | 'analytic' when the shader declares that its fragments compute coverage themselves, so a display registering only such passes allocates no MSAA target |
| `COMPUTE_ENTRY_POINT` | the compute entry point name, for a compute shader |
| `WORKGROUP_SIZE_X` | the compute workgroup width |
| `WORKGROUP_SIZE_Y` | the compute workgroup height, for a kernel dispatched over a 2D grid |
| `UNIFORMS_SIZE_BYTES` | size of the uniform block; `slangPass` puts it on the descriptor |
| `UNIFORM_OFFSET_F32 / _U32 / _I32` | per-field indices into the uniform scratch buffer, one map per view |
| `UNIFORM_SLOT_ARRAYS` | the word offset of each element of an array-valued uniform slot, which std140 strides 16 bytes apart |
| `Uniforms` | the uniform block as a TS interface, one field per shader uniform; `writeUniforms` takes it |
| `writeUniforms` | typed whole-block writer; the alternative to poking offsets |
| `VERTEX_ATTRIBUTES` | the vertex input layout, used by both HALs — WebGPU builds its GPUVertexBufferLayout from it, WebGL2 its VAO pointers |
| `TEXTURES` | texture bindings the shader declares |
| `(your shader's consts)` | every other `public static const` in the shader, lifted by name |

<!-- END GENERATED SHADER_EXPORTS -->

</details>

### Genomic positions in a shader

Positions are absolute `uint` attributes. Convert them only through the
`bpToClipX` wrapper above, which splits each into a high and a low half, because
float32 cannot represent every base past ~16.7 Mbp. In TypeScript outside a
uniform write, use plain `bp - bpStart`.

## Step 3: The shape

A shape takes its **channels**, parallel typed arrays plus a count, and its
**params**, everything else the drawing needs. Name the channels as the library
does (`x`, `x2`, `y`, `row`, `color`). The file defines one placement function,
then the four members:

<!-- include: example-plugins/score-example/src/LinearScoreDisplay/scoreMark.ts -->

```ts
import { bpRangeXTuple } from '@jbrowse/render-core/blockClipUtils'
import {
  bpProjection,
  projectBp,
  spanLeft,
} from '@jbrowse/render-core/canvas2dUtils'
import { abgrToCssRgba } from '@jbrowse/render-core/marks/colorFill'
import { slangPass } from '@jbrowse/render-core/slangPass'

import * as shader from './shaders/score.generated.ts'
import { scoreBarHeightPx } from './shaders/score.js.generated.ts'

import type { BpProjection } from '@jbrowse/render-core/canvas2dUtils'
import type { MarkFrame, MarkShape } from '@jbrowse/render-core/marks'
import type { RenderBlock } from '@jbrowse/render-core/renderBlock'

// The shape's lanes, in the shape library's vocabulary (`x`, `x2`, `y`):
// parallel typed arrays plus a count. The encoder's payload carries these
// names, so the mark's channel lens is the identity.
export interface ScoreChannels {
  x: Uint32Array
  x2: Uint32Array
  y: Float32Array
  count: number
}

// Everything else the drawing needs, reaching the GPU as uniforms and the
// painter as arguments
export interface ScoreParams {
  // packed ABGR (`cssColorToABGR`), the form the shader's uniform takes; the
  // painter unpacks it
  color: number
  // the [min, max] a score is placed through
  domain: [number, number]
}

// What one block fixes for every instance, beside the box `placeScore` writes
// for one of them
interface ScoreFrame extends BpProjection {
  canvasHeight: number
  domainMin: number
  domainMax: number
  left: number
  top: number
  width: number
  height: number
}

function scoreFrame(
  block: RenderBlock,
  frame: MarkFrame,
  params: ScoreParams,
): ScoreFrame {
  const { originPx, startBp, spanBp, signedSpanPx } = bpProjection(block)
  return {
    originPx,
    startBp,
    spanBp,
    signedSpanPx,
    canvasHeight: frame.canvasHeight,
    domainMin: params.domain[0],
    domainMax: params.domain[1],
    left: 0,
    top: 0,
    width: 0,
    height: 0,
  }
}

// One box per instance: x..x2 wide, grown up from the canvas bottom to its
// score on the value scale. The painter and the ink both place through here,
// and the shader defines the geometry: its generated twin (`scoreBarHeightPx`)
// and constant (`MIN_WIDTH_PX`), so the three stay consistent.
function placeScore(c: ScoreChannels, g: ScoreFrame, i: number) {
  const xa = projectBp(g, c.x[i]!)
  const xb = projectBp(g, c.x2[i]!)
  const width = Math.max(shader.MIN_WIDTH_PX, Math.abs(xb - xa))
  const height = scoreBarHeightPx(
    c.y[i]!,
    g.domainMin,
    g.domainMax,
    g.canvasHeight,
  )
  g.left = spanLeft(xa, xb, width)
  g.top = g.canvasHeight - height
  g.width = width
  g.height = height
}

export const scoreMark: MarkShape<ScoreChannels, ScoreParams> = {
  id: 'score',
  pass: {
    ...slangPass({ id: 'score', mod: shader }),
    // the generated packInstances interleaves the parallel arrays into the
    // shader's instance layout; the instance count comes from `c.count`
    pack: c => shader.packInstances(c, c.count),
  },

  writeUniforms(scratch, clip, block, frame, params) {
    shader.writeUniforms(scratch, {
      // the hp-split genomic->clip transform, negated on a reversed block
      bpRangeX: bpRangeXTuple(clip, block.reversed),
      zero: 0,
      // CSS px, so the min-width floor is a CSS pixel on every DPR
      viewportWidth: clip.scissorW,
      canvasHeight: frame.canvasHeight,
      domainMin: params.domain[0],
      domainMax: params.domain[1],
      color: params.color,
    })
  },

  paintBlock(ctx, channels, block, frame, params) {
    const g = scoreFrame(block, frame, params)
    ctx.fillStyle = abgrToCssRgba(params.color)
    for (let i = 0; i < channels.count; i++) {
      placeScore(channels, g, i)
      ctx.fillRect(g.left, g.top, g.width, g.height)
    }
  },

  // The rect `paintBlock` fills. render-core derives the hit test from it —
  // distance 0 inside the box, the nearest edge outside — and the chrome's
  // highlight lights it for the hovered instance
  ink(channels, block, frame, params, i) {
    const g = scoreFrame(block, frame, params)
    placeScore(channels, g, i)
    return { left: g.left, top: g.top, width: g.width, height: g.height }
  },
}
```

What each part has to do:

- **`pass`** is `slangPass` over the generated module plus a `pack`. The backend
  counts instances from the packed buffer's size, so allocate exactly
  `n * INSTANCE_STRIDE_BYTES`.
- **`writeUniforms`** goes through the generated `shader.writeUniforms`, which
  writes every field. The buffer outlives the frame, so a field missed by hand
  would draw with last frame's value.
  - `bpRangeX` comes from `bpRangeXTuple`, which handles a reversed block.
  - Widths are CSS px (`clip.scissorW`), never scaled by `devicePixelRatio`, so
    a minimum width is one CSS pixel on every screen.
- **`placeScore`** places one instance for both the painter and the ink.
  `bpProjection` and `projectBp` mirror a reversed block as `bpRangeX` does, and
  `spanLeft` widens a narrow box away from its start in either direction.
- **`paintBlock`** draws into a canvas or an SVG context. Its context type,
  `MarkContext2D`, is what both offer.
- **`ink`** returns the rect the painter fills for one instance, or undefined
  for one it skips.

`hitNearest` is derived from `ink`. When two instances are equally near, the
first one asked about wins, so pass candidates back to front to pick the one
painted on top.

Optional members, none needed by a first shape:

- `hitNearest`, for ink that is not a box, such as an arc
- `paintsBlock(block, frame, params)`, which returns false to skip a block, for
  a setting that turns a layer off
- `spansView`, to draw once over the whole canvas, as a link crossing regions
  does
- `verticesPerInstance`, for a pass that sets its vertices per instance at each
  draw
- `textures(params)`, for a color ramp or lookup table the pass samples
- `valueWindow`, the values that can paint near the cursor, for a display that
  searches a spatial index

## Step 4: The mark list

<!-- include: example-plugins/score-example/src/LinearScoreDisplay/scoreMarks.ts#marks -->

```ts
// Which of the payload's arrays feed which of the shape's lanes, and which
// render-state values reach its uniforms: two lenses, run once per block per
// frame. The encoder's payload already uses the shape's lane names, so the
// channel lens is the payload itself. Everything that draws comes from the
// shape.
export const SCORE_MARKS = [
  defineMark({
    shape: scoreMark,
    channels: (d: ScoreRegionData) => d,
    params: (s: ScoreRenderState) => ({ color: s.color, domain: s.domainY }),
  }),
]
```

`channels` may return `undefined` for a region where the mark has nothing to
draw. `defineMark` also takes `enabled` (turn a mark off for a frame),
`textures`, `band` (clip to a strip of the canvas) and `bufferOf` (draw from
another mark's uploaded buffer).

With this list in place of a library shape's, the plotting guide's display draws
yours: its component already hands `SCORE_MARKS` to `createMarkBackend`.

## Step 5: Test the painter against the hit test

The painter and the ink each say where an instance paints, and a change to one
can leave the other behind. `sweepMarkAgainstHit` paints a block into a
recording context, then checks in half-pixel steps that:

- each painted box fills its `ink`, to within a pixel
- the hit test returns the box under every painted point
- no other hit is nearer than its painting

Run it in both orientations:

<!-- include: example-plugins/score-example/src/LinearScoreDisplay/scoreMark.test.ts -->

```ts
import { defineMark } from '@jbrowse/render-core/marks'
import { sweepMarkAgainstHit } from '@jbrowse/render-core/marks/drawAgainstHit'

import { scoreMark } from './scoreMark.ts'

import type { ScoreChannels } from './scoreMark.ts'

// 1000 bp over 200 px, so the 1 bp box is a fifth of a pixel and takes the
// MIN_WIDTH_PX floor; the first two boxes overlap and the tallest is full
// height, which puts its top on the canvas edge.
const block = {
  displayedRegionIndex: 0,
  start: 0,
  end: 1000,
  screenStartPx: 20,
  screenEndPx: 220,
  reversed: false,
}

const frame = { canvasWidth: 240, canvasHeight: 60 }

const channels: ScoreChannels = {
  x: Uint32Array.from([100, 300, 500, 900]),
  x2: Uint32Array.from([400, 450, 501, 1000]),
  y: Float32Array.from([0.5, 0.25, 1, 0.1]),
  count: 4,
}

// The draw-against-hit gate: the hit test returns the box under every point
// the painter inked, a hit's ink lies on its box, and no other hit is nearer. In
// both orientations, at containment and with a grab radius.
describe('score: every drawn box is its own hit', () => {
  for (const reversed of [false, true]) {
    for (const maxDistSq of [Number.MIN_VALUE, 16]) {
      test(`reversed ${reversed}, bound ${maxDistSq}`, () => {
        expect(
          sweepMarkAgainstHit(
            defineMark({
              shape: scoreMark,
              channels: (c: ScoreChannels) => c,
              params: () => ({ color: 0xff0000ff, domain: [0, 1] }),
            }),
            channels,
            { ...block, reversed },
            frame,
            { maxDistSq },
          ),
        ).toEqual([])
      })
    }
  }
})
```

It needs no browser and no GPU. `scoreMarks.test.ts` beside it tests the mark:
which array reaches which channel, the uniforms written through `MockHal`, and
what the painter draws for one feature.

## Uploads and settings

[The model](/docs/developer_guides/plotting_features#step-3-the-config-schema-and-the-mst-model)
connects its data to the backend in one action:

<!-- include: example-plugins/score-example/src/LinearScoreDisplay/model.ts#startRenderingBackend -->

```ts
// called once by DisplayChrome when the backend is created, and again
// after a context loss. One installer streams each region into the
// backend and draws every frame from renderState; it is the only part of
// the model that references a backend, and it is the same whether that
// backend is the GPU or the Canvas2D one.
startRenderingBackend(backend: ScoreRenderingBackend) {
  installUpload(self, backend, {
    cells: () => self.rpcDataMap,
    render: b =>
      b.renderBlocks(
        self.renderBlocks,
        self.rpcDataMap,
        self.renderState,
      ),
  })
},
```

`installUpload` remembers what it last sent for each key and uploads only what
changed. The keys here are `displayedRegionIndex` values. A display with one
payload for the whole view passes `oneCell('data', payload)`, and one that lays
features into rows across regions passes its laid-out map in place of
`rpcDataMap`.

If packing needs more than the region's data, such as a color scheme, pass an
`encode` function and return that value from `inputs`. A change to `inputs`
re-encodes every loaded region. Reading the value inside `encode` does not
trigger that.

Where a setting goes decides what changing it does:

| Return it from | A change                  | For                                       |
| -------------- | ------------------------- | ----------------------------------------- |
| `rpcProps()`   | refetches in the worker   | what the worker computes                  |
| `gpuProps()`   | re-encodes and re-uploads | a color scheme or sort packed per feature |
| `renderState`  | redraws                   | scroll, zoom, a plot-wide color or domain |

`gpuProps()` is the name displays give the value they return from `inputs`.
Never return a fetch result from `rpcProps()`: storing the next result changes
it, and the display
[refetches forever](/docs/developer_guides/data_fetching#rpcprops-the-cache-key).

## Hover highlight

A model defines `hoverInk` by passing the hovered instance through the marks'
`ink`. `DisplayChrome` draws the box in the theme's hover shade:

<!-- include: example-plugins/score-example/src/LinearScoreDisplay/model.ts#hoverInk -->

```ts
// the box the hovered bar painted, which DisplayChrome lights: the
// display names the instance and the shape's `ink` gives its rect
get hoverInk(): HighlightRect[] {
  const hit = self.hoveredFeature
  return hit
    ? inkOfInstances(
        SCORE_MARKS,
        self.renderBlocks,
        index => self.rpcDataMap.get(index),
        self.renderState,
        index =>
          index === hit.regionIndex
            ? [{ mark: 0, index: hit.instance }]
            : undefined,
      )
    : []
},
```

## The WebGL2 context ceiling

Each GPU display owns one canvas, and on WebGL2 each canvas takes a context that
nothing pools. Chrome allows 16 per page. **One linear view with 17 GPU tracks
passes that**: the browser evicts a context, the display that lost it takes
another, which evicts a third, and the main thread blocks.

- Budget one context per open GPU track. A whole-genome view of one track is
  still one canvas.
- A view scrolled off screen releases its contexts, and a display that keeps
  losing its context stops retrying and offers a Retry button. Tracks inside one
  view are not virtualized, so a view can still reach the cap.
- WebGPU has no such cap, because every canvas shares one device. If that device
  is lost, every display goes down with it.

So **one broken track points at WebGL2, and every track breaking at once points
at WebGPU**.

[](/docs/developer_guides/memory#gpu-memory-is-guarded-per-object-not-per-session)
lists what each backend refuses to allocate.

## See also

- [](/docs/config_guides/mark_display)
- [](/docs/developer_guides/plotting_features)
- [](/docs/developer_guides/dataflow)
- [](/docs/developer_guides/memory)
- [](/docs/developer_guides/svg_export)
- [GPU.md](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/GPU.md)
  — uploads, context loss, backend parity, the HAL, shaders and antialiasing
- [DISPLAY_PIPELINE.md, "What NOT to do"](https://github.com/GMOD/jbrowse-components/blob/main/agent-docs/reference/DISPLAY_PIPELINE.md#what-not-to-do)
  — the mistakes that fail with no error, as a list
