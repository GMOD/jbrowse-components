import RpcMethodTypeWithRenameRegions from '@jbrowse/core/pluggableElementTypes/RpcMethodTypeWithRenameRegions'

import type { RpcExecuteArgs } from '@jbrowse/core/rpc/RpcRegistry'
import type {
  GatedFetchArgs,
  RegionTooLargeResult,
} from '@jbrowse/core/rpc/byteBudget'
import type { Region } from '@jbrowse/core/util'
import type { SourceInfo, WiggleDataResult } from '@jbrowse/wiggle-core'

export interface RenderMultiWiggleDataArgs extends GatedFetchArgs {
  adapterConfig: Record<string, unknown>
  // All visible regions in one call so each subtrack's adapter can coalesce
  // reads across them (BigWig). Returns one WiggleDataResult per region, in
  // input order.
  regions: Region[]
  sources?: SourceInfo[]
  bpPerPx?: number
  resolution?: number
  yField?: string
}

declare module '@jbrowse/core/rpc/RpcRegistry' {
  interface RpcRegistry {
    RenderMultiWiggleData: {
      args: RenderMultiWiggleDataArgs
      return: (WiggleDataResult | RegionTooLargeResult)[]
      // wrapped in rpcResult so postMessage transfers its buffers
      transferables: true
    }
  }
}

export default class RenderMultiWiggleData extends RpcMethodTypeWithRenameRegions<'RenderMultiWiggleData'> {
  name = 'RenderMultiWiggleData' as const

  override preload() {
    return import('./executeRenderMultiWiggleData.ts')
  }

  async execute(args: RpcExecuteArgs<'RenderMultiWiggleData'>) {
    const { executeRenderMultiWiggleData } = await this.preload()
    return executeRenderMultiWiggleData({
      pluginManager: this.pluginManager,
      args,
    })
  }
}
