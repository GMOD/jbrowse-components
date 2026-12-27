import { createStatusFanOut, getSession } from '@jbrowse/core/util'
import { getRpcSessionId } from '@jbrowse/core/util/tracks'
import { isBlockCovered } from '@jbrowse/display-kit/planRegionFetch'

import type { DrawnPlot } from './drawnFeatureRows.ts'
import type { ExportReadOptions } from '@jbrowse/core/pluggableElementTypes/models'
import type { Feature, Region } from '@jbrowse/core/util'
import type { VisibleBlock } from '@jbrowse/display-kit/regionHost'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

export interface MarkExportSelf extends IStateTreeNode {
  adapterConfig: Record<string, unknown>
  adapterOptions: object | undefined
  resolveAdapterOptions: (
    options: object,
    region: Region,
    signal?: AbortSignal,
  ) => Promise<object | undefined>
  trackVisibleRegions: readonly VisibleBlock[]
  featurePayloads: ReadonlyMap<number, { request?: { region: Region } }>
}

/**
 * The `fetched` features the plot draws when the worker runs it over each
 * panel's own read, with the display's adapter options: what a step over the
 * whole read, a filter on a joined field, or a cut on a file's own float32
 * values, which a feature carries here as doubles, needs to answer as on
 * screen.
 */
export async function drawnInPanels(
  self: MarkExportSelf,
  fetched: readonly Feature[],
  plot: DrawnPlot,
  { wholeAcrossOrigin, signal, statusCallback }: ExportReadOptions,
) {
  const { rpcManager } = getSession(self)
  const sessionId = getRpcSessionId(self)
  const { adapterConfig, adapterOptions } = self
  const slot = createStatusFanOut(statusCallback)
  const panels = await Promise.all(
    self.trackVisibleRegions.map(async block => {
      const read = self.featurePayloads.get(block.displayedRegionIndex)?.request
        ?.region
      const { assemblyName, refName, start, end } =
        read && isBlockCovered(read, block) ? read : block
      const region = {
        assemblyName,
        refName,
        start: Math.floor(start),
        end: Math.ceil(end),
      }
      const resolved =
        adapterOptions &&
        (await self.resolveAdapterOptions(adapterOptions, region, signal))
      return rpcManager.call(sessionId, 'MarkGetDrawnFeatureIds', {
        adapterConfig,
        region,
        opts: { ...resolved, wholeAcrossOrigin },
        plot,
        signal,
        statusCallback: slot(),
      })
    }),
  )
  const drawn = new Set(panels.flat())
  return fetched.filter(f => drawn.has(f.id()))
}
