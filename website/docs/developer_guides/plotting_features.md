---
title: Plotting features in a custom display
description:
  Build a plugin that fetches features in a worker and declares what it draws as
  a mark list, which every backend and the SVG export draw
guide_category: Plugins
sidebar_label: Plotting features
---

For a plugin author whose data needs a display of its own. The guide builds one
whole: a worker fetches features, and the display declares what it draws as a
list of **marks**, each a shape bound to the fetched arrays. `createMarkBackend`
draws that list with WebGPU, WebGL2 or Canvas2D, and the SVG export runs the
same Canvas2D painter.

:::tip Two shorter routes first

1. **A config, with no plugin.** A `marks` entry on
   [`LinearMarkDisplay`](/docs/config_guides/mark_display) draws a bar, point,
   rule, line, rect, label or link from any field of a feature file.
2. **The mark display with something added**, such as a field computed from a
   second file. `plugins/gwas`'s Manhattan plot is the mark display's point mark
   plus each SNP's r² to an index SNP. The host does not serve
   `@jbrowse/plugin-marks` to plugins, so an external one composes the host's
   model, from
   `await pluginManager.getDisplayType('LinearMarkDisplay').loadStateModel()`.

:::

## Setup

The display needs a [build-step plugin](/docs/developer_guides/simple_plugin).
It imports four packages, all on npm as the v5 release candidate; the
[install command](/docs/developer_guides/simple_plugin#draw-on-a-track-with-v5)
is on that page.

- `@jbrowse/core`, `@jbrowse/display-kit` and `@jbrowse/render-core` are
  [served by the host](/docs/developer_guides/imports_and_reexports) at run
  time. The last two change faster than core, so pin the versions you develop
  against.
- `@jbrowse/plugin-linear-genome-view` is imported for its types only.

## Rendering across two threads

<Figure caption="The worker fetches and packs the features, and the main thread stores one entry per region and draws. The SVG export runs the same Canvas2D painter." src="/img/feature_plotting_threads.png" />

The worker returns compact arrays with absolute genomic positions, never pixels.
The model holds them (`rpcDataMap`) beside a `renderState` that is recomputed
every frame, and mixins supply the fetch and draw lifecycles.

Three terms recur below:

- **region**: one entry of `view.displayedRegions`. Your worker fetches and
  stores data one region at a time.
- **block**: a visible slice of a region with its on-screen pixel span. You draw
  per block.
- **`displayedRegionIndex`**: a region's index in `view.displayedRegions`, the
  join key between `rpcDataMap` and the blocks:
  `rpcDataMap.get(block.displayedRegionIndex)`.

## Files to create

The code in Steps 1 to 6 is `example-plugins/score-example/`, a complete plugin
that CI builds against the packed npm packages and loads. It draws a box per
feature, as tall as the feature's score:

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

`scoreMark.ts` and `shaders/` define the box as a shape, to show a small one
whole. The library's `barMark` already draws that box, and a display over a
[library shape](#library-shapes) has neither file.

## Step 1: Define the data the worker returns

The payload is what `encodeFeatures` from `@jbrowse/core/util/markEncoding`
returns, the arrays a config-declared mark draws from, so a library shape reads
them under the same names. Define your own payload for data those arrays cannot
hold, and keep it to typed arrays and
[other cloneable values](/docs/developer_guides/rpc_workers#what-can-cross-the-worker-boundary).

<!-- include: example-plugins/score-example/src/ScoreRPC/rpcTypes.ts#region-data -->

```ts
// One region's worth of features as the encoder packs them: parallel typed
// arrays, `x`/`x2` absolute genomic uint32 (never region-relative, so they
// cross the worker boundary without precision loss) and `y` the raw score,
// plus the score extremes. The shape reads the arrays under these names.
export type ScoreRegionData = Encoded<'y'>
```

## Step 2: Write the RPC method

The worker fetches from the adapter and hands the features to `encodeFeatures`,
which reads the score column as `y`. [](/docs/developer_guides/rpc_workers)
covers the `RpcMethodType` contract.

`ScoreRPC/GetScoreData.ts`:

<!-- include: example-plugins/score-example/src/ScoreRPC/GetScoreData.ts -->

```ts
import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import RpcMethodTypeWithRenameRegion from '@jbrowse/core/pluggableElementTypes/RpcMethodTypeWithRenameRegion'
import { rpcResult } from '@jbrowse/core/util/librpc'
import {
  encodeFeatures,
  encodedChannelTransferables,
} from '@jbrowse/core/util/markEncoding'

import type { GetScoreDataArgs, ScoreRegionData } from './rpcTypes.ts'
import type { RpcExecuteArgs } from '@jbrowse/core/rpc/RpcRegistry'

// Registering the name here is what types `rpcManager.call(…, 'GetScoreData', …)`
// at every call site: the args are checked and the return type is inferred. A
// name with no entry is a compile error.
declare module '@jbrowse/core/rpc/RpcRegistry' {
  interface RpcRegistry {
    GetScoreData: {
      args: GetScoreDataArgs
      return: ScoreRegionData
      // wrapped in rpcResult so postMessage transfers its buffers
      transferables: true
    }
  }
}

// The base renames `region.refName` from the assembly's spelling (`chr1`) to the
// file's (`1`) before the worker sees it; on plain RpcMethodType a file that
// spells its chromosomes another way would come back empty.
export default class GetScoreData extends RpcMethodTypeWithRenameRegion<'GetScoreData'> {
  name = 'GetScoreData' as const

  async execute(args: RpcExecuteArgs<'GetScoreData'>) {
    const {
      sessionId,
      adapterConfig,
      region,
      scoreColumn,
      signal,
      statusCallback,
    } = args
    const dataAdapter = await getFeatureAdapterOrThrow({
      pluginManager: this.pluginManager,
      sessionId,
      adapterConfig,
    })
    // statusCallback arrives as an ordinary function: the caller's never
    // crossed the boundary, the RPC layer replaced it with a side channel and
    // rebuilt one here. Hand it to whatever does the slow work rather than only
    // bracketing that work, so the message tracks the download.
    statusCallback?.('Fetching features')
    const features = await dataAdapter.getFeaturesArray(region, {
      signal,
      statusCallback,
    })
    // The encoder is the packer: one walk reads `scoreColumn` as `y`, skips a
    // feature with no finite score, and ships the dense arrays with their
    // extremes. The lane list is what the shape reads — `y` here; a display
    // that hovers through a Flatbush adds `index`. A packer of your own is for
    // a payload the encoder's channels cannot say.
    const encoded = encodeFeatures(features, { y: scoreColumn }, ['y'], {
      jexl: this.pluginManager.jexl,
    })
    return rpcResult(encoded, encodedChannelTransferables(encoded))
  }
}
```

## Step 3: The config schema and the MST model

The schema declares the slots a user writes on the display:

<!-- include: example-plugins/score-example/src/LinearScoreDisplay/configSchema.ts -->

```ts
import { ConfigurationSchema } from '@jbrowse/core/configuration'

/**
 * #config LinearScoreDisplay
 * Config for the worked-example score display. Attaches to any `FeatureTrack`.
 */
export const configSchema = ConfigurationSchema(
  'LinearScoreDisplay',
  {
    /**
     * #slot
     */
    height: {
      type: 'number',
      defaultValue: 100,
      description: 'height of the display in pixels',
    },
    /**
     * #slot
     * The channels each box paints through, spelled as the built-in
     * displays spell theirs: `color.value` fills every box, and `y.field`
     * names the feature attribute read as the box height.
     */
    encoding: ConfigurationSchema('LinearScoreEncoding', {
      color: ConfigurationSchema('LinearScoreColor', {
        /**
         * #slot encoding.color.value
         */
        value: {
          type: 'color',
          defaultValue: '#0068d1',
          description: 'fill color for every score box',
        },
      }),
      y: ConfigurationSchema('LinearScoreY', {
        /**
         * #slot encoding.y.field
         */
        field: {
          type: 'string',
          defaultValue: 'score',
          description: 'feature attribute read as the score (box height)',
        },
      }),
    }),
  },
  { explicitIdentifier: 'displayId', explicitlyTyped: true },
)

export type LinearScoreDisplayConfigModel = typeof configSchema
```

The model composes `MultiRegionDisplayMixin`, which brings the fetch autoruns
and the render lifecycle, with `TrackHeightMixin` and `StoredHoverMixin`. It
adds `rpcProps` and `fetchNeeded` for
[the fetch](/docs/developer_guides/data_fetching), the `renderState` each frame
draws from, `startRenderingBackend`, and `renderSvg` for the export:

<!-- include: example-plugins/score-example/src/LinearScoreDisplay/model.ts -->

````ts
import { ConfigurationReference, getConf } from '@jbrowse/core/configuration'
import { BaseDisplay } from '@jbrowse/core/pluggableElementTypes/models'
import { getContainingView } from '@jbrowse/core/util'
import { cssColorToABGR } from '@jbrowse/core/util/colorBits'
import MultiRegionDisplayMixin from '@jbrowse/display-kit/MultiRegionDisplayMixin'
import StoredHoverMixin from '@jbrowse/display-kit/StoredHoverMixin'
import TrackHeightMixin from '@jbrowse/display-kit/TrackHeightMixin'
import { fetchEachRegion } from '@jbrowse/display-kit/fetchEachRegion'
import { types } from '@jbrowse/mobx-state-tree'
import { installUpload } from '@jbrowse/render-core/installUpload'
import { inkOfInstances } from '@jbrowse/render-core/marks'

import { SCORE_MARKS } from './scoreMarks.ts'

import type { ScoreRegionData } from '../ScoreRPC/rpcTypes.ts'
import type { LinearScoreDisplayConfigModel } from './configSchema.ts'
import type { ScoreHit } from './findScoreHit.ts'
import type { ScoreRenderState, ScoreRenderingBackend } from './scoreMarks.ts'
import type { Region } from '@jbrowse/core/util'
import type { HighlightRect } from '@jbrowse/display-kit/highlightHost'
import type { ExportSvgDisplayOptions } from '@jbrowse/display-kit/types'
import type { Instance } from '@jbrowse/mobx-state-tree'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

/**
 * #stateModel LinearScoreDisplay
 * #displayFoundation MultiRegionDisplayMixin
 * The worked-example score display: one value per feature, drawn as a box
 * along the genome. The developer guides walk through this model.
 *
 * #example
 * The display attaches to any `FeatureTrack`, so a track naming it in
 * `displays` gets it in place of the stock linear one:
 * ```js
 * {
 *   type: 'FeatureTrack',
 *   trackId: 'genes_with_scores',
 *   name: 'Genes (scored)',
 *   assemblyNames: ['hg38'],
 *   adapter: {
 *     type: 'BedTabixAdapter',
 *     bedGzLocation: { uri: 'https://example.com/genes.bed.gz' },
 *     index: { location: { uri: 'https://example.com/genes.bed.gz.tbi' } },
 *   },
 *   displays: [
 *     {
 *       type: 'LinearScoreDisplay',
 *       displayId: 'genes_with_scores-LinearScoreDisplay',
 *       encoding: { y: { field: 'score' } },
 *     },
 *   ],
 * }
 * ```
 */
export function modelFactory(configSchema: LinearScoreDisplayConfigModel) {
  return types
    .compose(
      'LinearScoreDisplay',
      BaseDisplay,
      TrackHeightMixin(),
      MultiRegionDisplayMixin(),
      StoredHoverMixin<ScoreHit>((a, b) => a.start === b.start),
      types.model({
        type: types.literal('LinearScoreDisplay'),
        configuration: ConfigurationReference(configSchema),
      }),
    )
    .views(self => ({
      // fetched data keyed by displayedRegionIndex: the foundation's per-region
      // store, narrowed to this display's payload. The render lifecycle
      // uploads/draws one region at a time from it
      get rpcDataMap(): ReadonlyMap<number, ScoreRegionData> {
        return self.regionPayloads as ReadonlyMap<number, ScoreRegionData>
      },
      get view() {
        return getContainingView(self) as LinearGenomeViewModel
      },
      // fetch inputs watched by SettingsInvalidate; any change refetches. Put
      // settings that change what the worker computes here; never scroll/zoom
      // (those change every frame) or the fetch results themselves.
      rpcProps() {
        return { scoreColumn: getConf(self, ['encoding', 'y', 'field']) }
      },
    }))
    .views(self => ({
      // the score range every loaded region's boxes are placed through: zero
      // up to the largest score any region shipped, read off the extremes the
      // encoder packed beside the channels, so a region arriving rescales
      // every box rather than only its own
      get domain(): [number, number] {
        let max = -Infinity
        for (const { yMax } of self.rpcDataMap.values()) {
          max = yMax > max ? yMax : max
        }
        return [0, max > 0 ? max : 1]
      },
    }))
    .views(self => ({
      // recomputed cheaply every frame without fetching; includes the canvas
      // dimensions (required) plus whatever the marks read. The color is
      // resolved to the packed form here, once, so the uniform write and the
      // painter are handed the same number
      get renderState(): ScoreRenderState {
        return {
          canvasWidth: self.canvasWidthPx,
          canvasHeight: self.height,
          color: cssColorToABGR(getConf(self, ['encoding', 'color', 'value'])),
          domainY: self.domain,
        }
      },
    }))
    .views(self => ({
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
    }))
    .actions(self => ({
      // called by the fetch autorun for the regions that need loading;
      // fetchEachRegion handles cancellation and staleness
      fetchNeeded(needed: { region: Region; displayedRegionIndex: number }[]) {
        // no `if (!adapterConfig)` guard: the `adapter` slot is a union of the
        // registered adapter schemas, all of which are creatable from an empty
        // snapshot, so MST always materializes an object there and the guard
        // could never fire
        const { adapterConfig } = self
        return fetchEachRegion(self, needed, {
          // `ctx.callRpc`, never `rpcManager.call`: the context injects this
          // fetch's signal and its status callback, and forgetting either
          // is silent — no cancellation for this display, or no progress. The
          // callback here is this region's own slot in the fan-out, so the N
          // parallel calls aggregate into one bar instead of overwriting each
          // other
          call: (region, ctx) =>
            ctx.callRpc('GetScoreData', {
              adapterConfig,
              region,
              ...self.rpcProps(),
            }),
          // what a region stores; the foundation commits it with the region's
          // span and fetch inputs as one record
          onResult: (_idx, result) => result,
        })
      },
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
    }))
    .actions(self => ({
      /**
       * #action
       * The SVG export, lazily loaded with the mark list it paints through.
       * Its own block: the export reads `self` as the slice `renderSvg.tsx`
       * declares, and MST does not type a block's own members onto its `self`
       */
      async renderSvg(opts?: ExportSvgDisplayOptions) {
        const { renderSvg } = await import('./renderSvg.tsx')
        return renderSvg(self, opts)
      },
    }))
}

export type LinearScoreDisplayStateModel = ReturnType<typeof modelFactory>
export type LinearScoreDisplayModel = Instance<LinearScoreDisplayStateModel>
````

## Step 4: The mark list

A **mark** binds a shape to this display. `channels` names the fetched arrays
the shape reads, and `params` the values it takes from the render state:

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

`params` reads this render state. `canvasWidth` and `canvasHeight` are required,
since the backend sizes the canvas from them, and a shape takes a color as the
packed number the shader uses:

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

### Library shapes

A shape holds the drawing and the hit test, so a display that names one of these
from `@jbrowse/render-core/marks` in place of `scoreMark` writes neither:

| Shape                            | Draws                                                            | Needs beside `x` and `x2` |
| -------------------------------- | ---------------------------------------------------------------- | ------------------------- |
| `barMark`                        | a box from a baseline (`origin`) to a value                      | `y`                       |
| `pointMark`                      | a disc, triangle, diamond or square at the middle of `x` to `x2` | `y`                       |
| `lineStepMark`, `lineCenterMark` | a stepped or straight line through the values                    | `y`                       |
| `ruleMark`                       | a line from `x` to `x2` at a value                               | `y`                       |
| `spanMark`                       | a box on a row: laid-out features, alignment cells               | `row`                     |
| `linkMark`                       | an arc or line between two loci, which may cross regions         | the second locus          |
| `connectorMark`                  | a curve between two rows, such as a split read's two alignments  | both rows                 |

These shapes read the color as a channel, which `encodeFeatures` fills when you
ask it for the `color` lane. Each shape's file in
`packages/render-core/src/marks/` declares its channels and params.
`plugins/marks/src/LinearMarkDisplay/markList.ts` binds all but the last, and is
the place to copy a `params` from.

## Step 5: The React component

`DisplayChrome` wraps your canvas with the loading scrim, the error bar and the
"region too large" banner, and recovers a lost GPU context. You give it a
factory and render the `<canvas>` with the `canvasRef` it hands back.

Import `createMarkBackend` here and nowhere else. It loads the whole GPU stack,
and this component loads only when a track first draws.

<!-- include: example-plugins/score-example/src/LinearScoreDisplay/components/ScoreDisplayComponent.tsx -->

```tsx
import DisplayChrome from '@jbrowse/display-kit/DisplayChrome'
import { createMarkBackend } from '@jbrowse/render-core/marks/backend'
import { observer } from 'mobx-react'

import { findScoreHit } from '../findScoreHit.ts'
import { SCORE_MARKS } from '../scoreMarks.ts'

import type { LinearScoreDisplayModel } from '../model.ts'

// The only import on the mark path that reaches the HAL. It is imported here, on the
// lazily loaded component, and not in the model: a state model is eager, so
// naming the backend there would load the GPU stack at plugin install.
// createMarkBackend tries WebGPU, then WebGL2, then Canvas2D, and every backend
// walks the same mark list.
function createScoreBackend(canvas: HTMLCanvasElement) {
  return createMarkBackend(canvas, SCORE_MARKS)
}

// Its own observer: a hover read in the component that renders DisplayChrome
// would rebuild the whole chrome on every pointer move.
const ScoreLabel = observer(function ScoreLabel({
  model,
}: {
  model: LinearScoreDisplayModel
}) {
  const { hoveredFeature } = model
  return hoveredFeature ? (
    <div
      style={{
        position: 'absolute',
        left: hoveredFeature.x + 6,
        top: hoveredFeature.y - 6,
        pointerEvents: 'none',
        fontSize: 11,
        background: 'rgba(255,255,255,0.85)',
        padding: '0 3px',
      }}
    >
      {hoveredFeature.score.toFixed(2)}
    </div>
  ) : null
})

// DisplayChrome supplies the display's box, its loading scrim, error bar and
// region-too-large banner, and WebGL/WebGPU context-loss recovery. Its render
// prop hands back the canvasRef to attach to the <canvas>.
const ScoreDisplayComponent = observer(function ScoreDisplayComponent({
  model,
}: {
  model: LinearScoreDisplayModel
}) {
  return (
    <DisplayChrome
      model={model}
      factory={createScoreBackend}
      testid="score-display"
      style={{ width: '100%' }}
      // measured against the chrome container, which the canvas fills, so the
      // pointer position is in canvas px with no offset
      onPointerPosition={state => {
        model.setHoveredFeature(
          state
            ? findScoreHit(
                state.x,
                state.y,
                model.renderBlocks,
                model.rpcDataMap,
                model.renderState,
              )
            : undefined,
        )
      }}
    >
      {({ canvasRef }) => (
        <>
          <canvas
            ref={canvasRef}
            style={{ width: '100%', height: '100%', display: 'block' }}
          />
          <ScoreLabel model={model} />
        </>
      )}
    </DisplayChrome>
  )
})

export default ScoreDisplayComponent
```

## Step 6: Register the display

<!-- include: example-plugins/score-example/src/LinearScoreDisplay/index.ts -->

```ts
import { lazy } from 'react'

import { DisplayType } from '@jbrowse/core/pluggableElementTypes'

import { configSchema } from './configSchema.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

const ScoreDisplayComponent = lazy(
  () => import('./components/ScoreDisplayComponent.tsx'),
)

export default function LinearScoreDisplayF(pluginManager: PluginManager) {
  pluginManager.addDisplayType(() => {
    return new DisplayType({
      name: 'LinearScoreDisplay',
      configSchema,
      // a thunk, so the model and everything it names load when a track first
      // shows this display or a session names it, not at plugin install
      stateModel: () =>
        import('./model.ts').then(m => m.modelFactory(configSchema)),
      displayName: 'Score display (example)',
      trackType: 'FeatureTrack',
      viewType: 'LinearGenomeView',
      ReactComponent: ScoreDisplayComponent,
    })
  })
}
```

`lazy` and the `stateModel` function keep the component, the model and their
imports out of the host's startup bundle. A model passed directly would load at
plugin install.

The plugin class registers the display and the RPC method together:

<!-- include: example-plugins/score-example/src/index.ts -->

```ts
import Plugin from '@jbrowse/core/Plugin'

import LinearScoreDisplayF from './LinearScoreDisplay/index.ts'
import ScoreFeaturePanelF from './ScoreFeaturePanel/index.tsx'
import ScoreRPCF from './ScoreRPC/index.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

export default class ScoreExamplePlugin extends Plugin {
  name = 'ScoreExamplePlugin'

  install(pluginManager: PluginManager) {
    LinearScoreDisplayF(pluginManager)
    ScoreRPCF(pluginManager)
    ScoreFeaturePanelF(pluginManager)
  }
}
```

An empty track with no error usually means the features have no finite value in
the field `encoding.y.field` names, since the encoder skips those.

## Hit-testing (clicks and hovers)

The shape measures the cursor against the box it painted. The display chooses
which instances to ask about, and what to do with the hit:

<!-- include: example-plugins/score-example/src/LinearScoreDisplay/findScoreHit.ts#hit -->

```ts
// `nearestMarkHit` walks the blocks under the cursor and asks the mark's
// `hitNearest`, which measures the cursor against the rect its `ink`
// declares. The display chooses the candidates: every instance here,
// back to front so a tie goes to the box painted on top, which is enough at a
// few thousand boxes. A display with hundreds of thousands asks the encoder for
// its `index` lane — a Flatbush over (bp, score) — and returns what that
// finds between the reach's `bpMin`/`valueMin` and `bpMax`/`valueMax` instead
// (`findMarkHit` in plugins/marks is the worked form).
export function findScoreHit(
  xPx: number,
  yPx: number,
  blocks: RenderBlock[],
  regions: ReadonlyMap<number, ScoreRegionData>,
  state: ScoreRenderState,
): ScoreHit | undefined {
  const hit = nearestMarkHit(
    SCORE_MARKS,
    blocks,
    index => regions.get(index),
    state,
    xPx,
    yPx,
    {
      radiusPx: HIT_RADIUS_PX,
      candidates: data => backToFront(0, data.count),
    },
  )
  return hit
    ? {
        start: hit.region.x[hit.index]!,
        end: hit.region.x2[hit.index]!,
        score: hit.region.y[hit.index]!,
        x: hit.x,
        y: hit.y,
        regionIndex: hit.block.displayedRegionIndex,
        instance: hit.index,
      }
    : undefined
}
```

The component calls this from `onPointerPosition` and stores the hit through
`StoredHoverMixin`, whose `hoveredFeature` the label reads back.

A display with many features per block asks for the encoder's `index` lane, a
spatial index over position and value, and returns only the instances within
reach. `plugins/marks/src/LinearMarkDisplay/findMarkHit.ts` does that.

## SVG export

`MarkSvgLayer` runs each mark's painter against the SVG context, and
`renderDisplaySvg` waits for the data and draws the too-large message:

<!-- include: example-plugins/score-example/src/LinearScoreDisplay/renderSvg.tsx#render-svg -->

```tsx
export async function renderSvg(
  model: ScoreSvgModel,
  opts?: ExportSvgDisplayOptions,
) {
  return renderDisplaySvg(model, opts, ScoreSvgBody)
}

// The same painter the Canvas2D backend runs, handed an SVG context, at the
// export's size. The shell clips the body to its box.
function ScoreSvgBody({
  model,
  height,
  canvasWidth,
  renderBlocks,
  opts,
}: LgvSvgBodyProps<ScoreSvgModel>) {
  return (
    <MarkSvgLayer
      marks={SCORE_MARKS}
      regions={model.rpcDataMap}
      blocks={renderBlocks}
      state={model.renderState}
      width={canvasWidth}
      height={height}
      opts={opts}
    />
  )
}
```

The model's `renderSvg` action loads it lazily.
[](/docs/developer_guides/svg_export) has the pipeline.

## Letters over marks

Per-base text is drawn outside the mark layer. The reference sequence display
declares its cells as marks and paints its letters on an `OverlayCanvas` above
the backend, with one Canvas2D function the SVG export also calls:

<!-- include: plugins/sequence/src/LinearReferenceSequenceDisplay/components/SequenceDisplayComponent.tsx#letters -->

```tsx
const SequenceLetters = observer(function SequenceLetters({
  model,
}: {
  model: LinearReferenceSequenceDisplayModel
}) {
  const { sequenceData, renderBlocks, renderState } = model
  return renderState.showBaseLetters || renderState.showCodonLetters ? (
    <OverlayCanvas
      width={renderState.canvasWidth}
      height={renderState.canvasHeight}
      draw={ctx => {
        drawSequenceLetters(ctx, sequenceData, renderBlocks, renderState)
      }}
    />
  ) : null
})
```

## Drawing no library shape fits

The worker method, the fetch chain and the model above stay as they are. There
are two ways to draw:

- **Canvas2D only**, the shorter one: no shader to compile, and no WebGL context
  used. It suits a display drawing fewer than about 100,000 features a frame.
- **A shape of your own**, for more than that.
  [](/docs/developer_guides/creating_gpu_display) writes the one this example
  uses.

For Canvas2D only, write one draw function and give `DisplayChrome` this factory
in place of the mark backend's. The score boxes again, with no shape:

```ts
import {
  forEachClippedBlock,
  makeBpMapper,
} from '@jbrowse/render-core/canvas2dUtils'
import { createCanvas2DBackend } from '@jbrowse/render-core/createRenderingBackend'
import { abgrToCssRgba } from '@jbrowse/render-core/marks/colorFill'
import { Canvas2DPerRegionRenderingBackend } from '@jbrowse/render-core/perRegionRenderingBackend'

import type { ScoreRegionData } from '../ScoreRPC/rpcTypes.ts'
import type { ScoreRenderState } from './scoreMarks.ts'
import type { Ctx2D } from '@jbrowse/core/util/paintLayer'
import type { RenderBlock } from '@jbrowse/render-core/renderBlock'

// Draws every visible block into a canvas or, for the export, an SVG context
export function drawScores(
  ctx: Ctx2D,
  blocks: RenderBlock[],
  regions: ReadonlyMap<number, ScoreRegionData>,
  { canvasWidth, canvasHeight, color, domainY }: ScoreRenderState,
) {
  forEachClippedBlock(
    ctx,
    blocks,
    canvasWidth,
    canvasHeight,
    block => regions.get(block.displayedRegionIndex),
    (data, block) => {
      const bpToPx = makeBpMapper(block)
      ctx.fillStyle = abgrToCssRgba(color)
      for (let i = 0; i < data.count; i++) {
        // the two ends swap on a reversed block
        const a = bpToPx(data.x[i]!)
        const b = bpToPx(data.x2[i]!)
        const height = (data.y[i]! / domainY[1]) * canvasHeight
        ctx.fillRect(
          Math.min(a, b),
          canvasHeight - height,
          Math.max(1, Math.abs(b - a)),
          height,
        )
      }
    },
  )
}

class ScoreCanvas2DBackend extends Canvas2DPerRegionRenderingBackend<
  ScoreRegionData,
  ScoreRenderState
> {
  protected draw(
    blocks: RenderBlock[],
    regions: ReadonlyMap<number, ScoreRegionData>,
    state: ScoreRenderState,
  ) {
    drawScores(this.ctx, blocks, regions, state)
  }
}

// DisplayChrome's `factory`, in place of the mark backend's
export function createScoreBackend(canvas: HTMLCanvasElement) {
  return createCanvas2DBackend(canvas, c => new ScoreCanvas2DBackend(c))
}
```

In `renderSvg.tsx`, call the same draw function from a
[`PaintLayer`](/docs/developer_guides/svg_export#paintlayer). Hit-testing is
yours to write too, over the same arrays.

## In-tree references

- `plugins/marks/src/LinearMarkDisplay/` - the config-declared display: one
  `CoreGetEncodedLayers` call per region, a mark list built from the `marks`
  slot, the legend from the encoder's scale tables
- `plugins/gwas/src/LinearManhattanDisplay/` - a display built on the mark
  display, with a default plot and the LD join
- `plugins/variants/src/LinearVariantDisplay/` - a display with a custom shape
  (`components/cellMark.ts`) beside its shader
- `plugins/features/src/LinearBasicDisplay/` - the generic feature display:
  several marks over one payload
- `plugins/sequence/src/LinearReferenceSequenceDisplay/` - a plugin-local shape
  under two marks, with its letters on an overlay

## See also

- [](/docs/config_guides/mark_display)
- [](/docs/developer_guides/creating_display)
- [](/docs/developer_guides/data_fetching)
- [](/docs/developer_guides/rpc_workers)
- [](/docs/developer_guides/svg_export)
- [](/docs/developer_guides/creating_gpu_display)
