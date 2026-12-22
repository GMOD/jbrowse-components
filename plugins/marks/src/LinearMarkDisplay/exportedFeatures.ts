import { getSession } from '@jbrowse/core/util'
import { layerRootRows } from '@jbrowse/core/util/featureTransforms'
import { getRpcSessionId } from '@jbrowse/core/util/tracks'
import { isBlockCovered } from '@jbrowse/display-kit/planRegionFetch'

import { hiddenEntriesOf, shownByKey } from './keyHides.ts'

import type { ColorSource } from './markColor.ts'
import type { ExportReadOptions } from '@jbrowse/core/pluggableElementTypes/models'
import type { Feature, Region } from '@jbrowse/core/util'
import type { JexlInstance } from '@jbrowse/core/util/jexlStrings'
import type {
  FacetSpec,
  LayerRequest,
  TransformStep,
} from '@jbrowse/core/util/markEncoding'
import type { VisibleBlock } from '@jbrowse/display-kit/regionHost'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

/**
 * The features a mark display draws out of a fetch: each one a mark drawing
 * at this zoom reaches through the steps the worker runs (`layerRootRows`),
 * in a section or row `sectionShown` keeps, outside the categories its color's
 * key hides. Each keeps its place in `features`.
 */
export function exportedMarkFeatures({
  features,
  request,
  drawing,
  colors,
  sectionShown,
  jexl,
}: {
  features: Feature[]
  request: {
    layers: readonly LayerRequest[]
    transform: readonly TransformStep[]
    facet?: FacetSpec
  }
  drawing: readonly number[]
  colors: readonly ColorSource[]
  sectionShown: (key: string) => boolean
  jexl: JexlInstance
}) {
  const layers = layerRootRows(
    features,
    {
      ...request,
      layers: request.layers.map(l => ({
        transform: l.transform,
        row: l.encoding.row,
      })),
    },
    jexl,
  )
  const drawn = new Uint8Array(features.length)
  for (const l of drawing) {
    const { table, inputRow, section } = layers[l]!
    const shown = shownByKey(
      table,
      request.layers[l]!.encoding.color,
      hiddenEntriesOf(colors[l]),
      jexl,
    )
    for (let i = 0; i < table.length; i++) {
      if ((!section || sectionShown(section(i))) && (shown?.(i) ?? true)) {
        const row = inputRow(i)
        if (row !== undefined) {
          drawn[row] = 1
        }
      }
    }
  }
  return features.filter((_, i) => drawn[i])
}

export interface MarkExportSelf extends IStateTreeNode {
  adapterConfig: Record<string, unknown>
  adapterOptions: object | undefined
  resolveAdapterOptions: (
    options: object,
    region: Region,
    signal?: AbortSignal,
  ) => Promise<object | undefined>
  trackVisibleRegions: readonly VisibleBlock[]
  loadedRegions: { get: (index: number) => Region | undefined }
}

/**
 * The `fetched` features `drawnOf` keeps when run over each panel's own loaded
 * span, read again with the display's adapter options: what a step over the
 * whole span, or a filter on a joined field, needs to answer as on screen.
 */
export async function drawnInPanels(
  self: MarkExportSelf,
  fetched: readonly Feature[],
  drawnOf: (features: Feature[]) => Feature[],
  { wholeAcrossOrigin, signal, statusCallback }: ExportReadOptions,
) {
  const { rpcManager } = getSession(self)
  const sessionId = getRpcSessionId(self)
  const { adapterConfig, adapterOptions } = self
  const panels = await Promise.all(
    self.trackVisibleRegions.map(async block => {
      const loaded = self.loadedRegions.get(block.displayedRegionIndex)
      const { assemblyName, refName, start, end } =
        loaded && isBlockCovered(loaded, block) ? loaded : block
      const region = {
        assemblyName,
        refName,
        start: Math.floor(start),
        end: Math.ceil(end),
      }
      const resolved =
        adapterOptions &&
        (await self.resolveAdapterOptions(adapterOptions, region, signal))
      return drawnOf(
        await rpcManager.call(sessionId, 'CoreGetFeatures', {
          adapterConfig,
          regions: [region],
          opts: { ...resolved, wholeAcrossOrigin },
          signal,
          statusCallback,
        }),
      )
    }),
  )
  const drawn = new Set(panels.flat().map(f => f.id()))
  return fetched.filter(f => drawn.has(f.id()))
}
