import RpcMethodTypeWithRenameRegions from '@jbrowse/core/pluggableElementTypes/RpcMethodTypeWithRenameRegions'

import type { ClusterGenotypeMatrixArgs } from './types.ts'
import type { RpcExecuteArgs } from '@jbrowse/core/rpc/RpcRegistry'

export type { ClusterGenotypeMatrixArgs } from './types.ts'

declare module '@jbrowse/core/rpc/RpcRegistry' {
  interface RpcRegistry {
    MultiSampleVariantClusterGenotypeMatrix: {
      args: ClusterGenotypeMatrixArgs
      return: { order: number[]; tree: string }
    }
  }
}

export class MultiSampleVariantClusterGenotypeMatrix extends RpcMethodTypeWithRenameRegions<'MultiSampleVariantClusterGenotypeMatrix'> {
  name = 'MultiSampleVariantClusterGenotypeMatrix' as const

  async execute(
    args: RpcExecuteArgs<'MultiSampleVariantClusterGenotypeMatrix'>,
  ) {
    const { executeClusterGenotypeMatrix } =
      await import('./executeClusterGenotypeMatrix.ts')
    return executeClusterGenotypeMatrix({
      pluginManager: this.pluginManager,
      args,
    })
  }
}
