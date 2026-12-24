import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import RpcMethodTypeWithRenameRegion from '@jbrowse/core/pluggableElementTypes/RpcMethodTypeWithRenameRegion'
import { updateStatus } from '@jbrowse/core/util'

import type { DrawnPlot } from './LinearMarkDisplay/drawnFeatureRows.ts'
import type { RpcExecuteArgs } from '@jbrowse/core/rpc/RpcRegistry'
import type { Region } from '@jbrowse/core/util/types/data'

declare module '@jbrowse/core/rpc/RpcRegistry' {
  interface RpcRegistry {
    MarkGetDrawnFeatureIds: {
      args: {
        adapterConfig: Record<string, unknown>
        region: Region
        opts?: object
        plot: DrawnPlot
      }
      return: string[]
    }
  }
}

/**
 * The ids of a region's features a mark display draws, for "Save track data":
 * the plot run over the adapter's own table, as `CoreGetEncodedLayers` runs
 * it, so a filter's cut falls where it does on screen. It names no zoom, and
 * so reads a file's records and none of its summaries.
 */
export default class MarkGetDrawnFeatureIds extends RpcMethodTypeWithRenameRegion<'MarkGetDrawnFeatureIds'> {
  name = 'MarkGetDrawnFeatureIds' as const

  async execute(args: RpcExecuteArgs<'MarkGetDrawnFeatureIds'>) {
    const { region, opts, plot, signal, statusCallback } = args
    const { drawnFeatureRows } =
      await import('./LinearMarkDisplay/drawnFeatureRows.ts')
    const dataAdapter = await getFeatureAdapterOrThrow({
      ...args,
      pluginManager: this.pluginManager,
    })
    const table = await updateStatus(
      'Downloading features',
      statusCallback,
      () =>
        dataAdapter.getFeatureTable(region, {
          ...opts,
          signal,
          statusCallback,
        }),
      signal,
    )
    return drawnFeatureRows(table, plot, this.pluginManager.jexl).map(i =>
      table.row(i).id(),
    )
  }
}
