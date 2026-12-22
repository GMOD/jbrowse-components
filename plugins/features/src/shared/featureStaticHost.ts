import { fullConfSnapshot } from '@jbrowse/core/configuration'
import { ungatedResult } from '@jbrowse/core/rpc/byteBudget'
import {
  fitTargetHeightViews,
  heightModeViews,
} from '@jbrowse/display-kit/HeightModeMixin'
import { hiddenGroupsViews } from '@jbrowse/display-kit/HiddenGroupsMixin'
import TrackHeightMixin from '@jbrowse/display-kit/TrackHeightMixin'
import { types } from '@jbrowse/mobx-state-tree'
import { runInAction } from 'mobx'

import {
  basicDisplayGlyphViews,
  basicDisplayLayoutViews,
  featureDisplayConfigViews,
  hiddenSectionViews,
} from '../LinearBasicDisplay/basicDisplayLayoutViews.ts'
import configSchemaFactory from '../LinearBasicDisplay/configSchema.ts'
import { featureColorScaleViews } from '../LinearBasicDisplay/derivedColorKey.ts'
import { featureBandViews } from '../LinearBasicDisplay/featureBandViews.ts'
import {
  featureRpcPropsViews,
  featureZoomFetchArgsViews,
} from '../LinearBasicDisplay/featureFetchArgsViews.ts'
import {
  featureRequestViews,
  geneGlyphRequestViews,
} from '../LinearBasicDisplay/featureRequestViews.ts'
import { layoutRegionFields } from '../LinearBasicDisplay/layoutInputs.ts'
import { featureIdsTouchingBlocks } from '../LinearBasicDisplay/layoutQueries.ts'
import { executeRenderFeatureData } from '../RenderFeatureDataRPC/executeRenderFeatureData.ts'
import { createPeptideCache } from '../RenderFeatureDataRPC/peptides/peptideCache.ts'
import { featureColorViews } from './featureColorViews.ts'

import type { LayoutRegionData } from '../LinearBasicDisplay/layoutInputs.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { RpcExecuteArgs } from '@jbrowse/core/rpc/RpcRegistry'
import type { Region } from '@jbrowse/core/util/types'
import type { Instance } from '@jbrowse/mobx-state-tree'

/**
 * What a static feature host reads off the view it stands in for: the zoom
 * it lays out at, the blocks on screen and the view's coloring toggles.
 */
interface FeatureStaticFrame {
  bpPerPx: number
  coarseBpPerPx: number
  colorByFrame: boolean
  showAminoAcids: boolean
  settledDynamicBlocks: readonly {
    assemblyName: string
    refName: string
    start: number
    end: number
    widthPx: number
  }[]
}

const NO_FRAME: FeatureStaticFrame = {
  bpPerPx: 1,
  coarseBpPerPx: 1,
  colorByFrame: false,
  showAminoAcids: true,
  settledDynamicBlocks: [],
}

const NO_FEATURE_IDS: ReadonlySet<string> = new Set()

const NO_IDS: string[] = []

/**
 * A `LinearBasicDisplay` reduced to its config node, and as volatiles the
 * frame it lays out in and what was fetched over it, under the views layers
 * the display installs, in the display's order. No session, no view, no
 * autoruns: nothing is pinned or expanded, no density gate measured, and the
 * track is unscrolled. The tables run it.
 */
const FeatureStaticHostModel = types
  .compose(
    'FeatureStaticHost',
    TrackHeightMixin(),
    types.model({ id: types.string, configuration: configSchemaFactory() }),
  )
  .volatile(() => ({
    host: NO_FRAME,
    rpcDataMap: new Map<number, LayoutRegionData>(),
    layoutPinnedFeatureIdSet: NO_FEATURE_IDS,
    expandedGeneIdSet: NO_FEATURE_IDS,
    expandedGeneIds: NO_IDS,
    soloApplied: false,
    soloFeatureIds: NO_IDS,
    hiddenFeatureIds: NO_IDS,
    visibleFeatureDensityPerPx: 0,
  }))
  .actions(self => ({
    setFrame(host: FeatureStaticFrame) {
      self.host = host
    },
    setRpcDataMap(rpcDataMap: Map<number, LayoutRegionData>) {
      self.rpcDataMap = rpcDataMap
    },
  }))
  .views(self => ({
    get conf() {
      return self.configuration
    },
    get layoutReady() {
      return self.rpcDataMap.size > 0
    },
    get onScreenWidthPx() {
      return self.host.settledDynamicBlocks.reduce(
        (sum, b) => sum + b.widthPx,
        0,
      )
    },
    get hidesOverflow() {
      return false
    },
    get viewportWithinLoadedData() {
      return true
    },
    get colorByFrame() {
      return self.host.colorByFrame
    },
    get showAminoAcids() {
      return self.host.showAminoAcids
    },
  }))
  .views(self => heightModeViews(self))
  .views(self => fitTargetHeightViews(self))
  .views(self => featureDisplayConfigViews(self))
  .views(self => hiddenGroupsViews(self))
  .views(self => hiddenSectionViews(self))
  .views(featureColorViews)
  .views(self => ({
    get onScreenFeatureIds() {
      return featureIdsTouchingBlocks(
        self.rpcDataMap.values(),
        self.host.settledDynamicBlocks,
        self.hiddenGroupFeatureIds,
      )
    },
  }))
  .views(self => basicDisplayGlyphViews(self))
  .views(geneGlyphRequestViews)
  .views(featureRequestViews)
  .views(featureRpcPropsViews)
  .views(featureZoomFetchArgsViews)
  .views(self => basicDisplayLayoutViews(self))
  .views(featureBandViews)
  .views(self => featureColorScaleViews(self))

export interface FeatureStaticHost extends Instance<
  typeof FeatureStaticHostModel
> {}

/**
 * The static host for a feature display, `display` its config as a track's
 * `displays` entry writes it for a `LinearBasicDisplay`.
 */
export function createFeatureStaticHost({
  id,
  display,
  pluginManager,
}: {
  id: string
  display: Record<string, unknown>
  pluginManager: PluginManager
}) {
  return FeatureStaticHostModel.create(
    {
      id,
      configuration: { ...display, type: 'LinearBasicDisplay', displayId: id },
    },
    { pluginManager },
  )
}

export interface FeatureFetchArgs {
  adapterConfig: Record<string, unknown>
  /** The assembly's sequence adapter, for a CDS painted by reading frame. */
  sequenceAdapter?: Record<string, unknown>
  /**
   * The genetic code for a CDS whose feature names no `transl_table`, over
   * the assembly's code for its contig.
   */
  geneticCodeId?: number
  assemblyGeneticCodeId?: (refName: string) => number
  /** The displayed region each of the regions is a slice of (`windowFrames`). */
  frames: readonly Region[]
}

/**
 * The display's fetch over `regions` at the frame's zoom, run in-process, its
 * results set on `host` keyed by each region's `index`: the inputs the worker
 * reads off the display in one batch, then one `RenderFeatureData` per
 * region, ungated: the caller measures the regions first. Returns the config
 * the fetch read.
 */
export async function fetchFeatureRegions(
  pluginManager: PluginManager,
  host: FeatureStaticHost,
  regions: readonly { region: Region; index: number }[],
  {
    adapterConfig,
    sequenceAdapter,
    geneticCodeId,
    assemblyGeneticCodeId,
    frames,
  }: FeatureFetchArgs,
) {
  const { config, settings, zoomArgs, bpPerPx } = runInAction(() => ({
    config: fullConfSnapshot(host.configuration),
    settings: host.rpcProps(),
    zoomArgs: host.zoomFetchArgs(),
    bpPerPx: host.host.bpPerPx,
  }))
  const peptideCache = createPeptideCache()
  const fetched = await Promise.all(
    regions.map(
      async ({ region, index }, i): Promise<[number, LayoutRegionData]> => {
        const { value } = ungatedResult(
          await executeRenderFeatureData({
            pluginManager,
            peptideCache,
            args: {
              sessionId: host.id,
              adapterConfig,
              sequenceAdapter,
              ...settings,
              ...zoomArgs,
              region,
              bpPerPx,
              geneticCodeId:
                geneticCodeId ?? assemblyGeneticCodeId?.(region.refName),
              statusCallback: () => {},
            } satisfies RpcExecuteArgs<'RenderFeatureData'>,
          }),
          'RenderFeatureData',
        )
        return [
          index,
          {
            ...value,
            ...layoutRegionFields(region, frames, i),
            // the export draws the slices themselves side by side
            drawnFromBp: regions
              .slice(0, i)
              .reduce((sum, r) => sum + r.region.end - r.region.start, 0),
          },
        ]
      },
    ),
  )
  host.setRpcDataMap(new Map(fetched))
  return config
}
