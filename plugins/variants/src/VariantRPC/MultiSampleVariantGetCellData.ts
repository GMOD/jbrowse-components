import RpcMethodTypeWithRenameRegions from '@jbrowse/core/pluggableElementTypes/RpcMethodTypeWithRenameRegions'

import type { CellDataResult } from './executeVariantCellData.ts'
import type { GetCellDataArgs } from './types.ts'
import type { RpcExecuteArgs } from '@jbrowse/core/rpc/RpcRegistry'
import type { RegionTooLargeResult } from '@jbrowse/core/rpc/byteBudget'

export type { GetCellDataArgs } from './types.ts'

declare module '@jbrowse/core/rpc/RpcRegistry' {
  interface RpcRegistry {
    MultiSampleVariantGetCellData: {
      args: GetCellDataArgs
      return: CellDataResult | RegionTooLargeResult
      // only the data half owns buffers to transfer, so only it is wrapped in
      // rpcResult — the refusal marker crosses as itself
      transferables: CellDataResult
    }
  }
}

export class MultiSampleVariantGetCellData extends RpcMethodTypeWithRenameRegions<'MultiSampleVariantGetCellData'> {
  name = 'MultiSampleVariantGetCellData' as const

  override preload() {
    return import('./executeVariantCellData.ts')
  }

  async execute(args: RpcExecuteArgs<'MultiSampleVariantGetCellData'>) {
    const { executeVariantCellData } = await this.preload()
    return executeVariantCellData({
      pluginManager: this.pluginManager,
      args,
    })
  }
}
