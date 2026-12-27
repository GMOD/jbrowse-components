import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import RpcMethodTypeWithRenameRegions from '@jbrowse/core/pluggableElementTypes/RpcMethodTypeWithRenameRegions'

import type { AlignmentSeed } from './findAlignmentById.ts'
import type { ResolvedBlock } from './resolveBlock.ts'
import type { RpcExecuteArgs } from '@jbrowse/core/rpc/RpcRegistry'
import type { Region } from '@jbrowse/core/util'
import type { ComparativeOptions } from '@jbrowse/synteny-core'

export interface SyntenyResolveBlockArgs {
  adapterConfig: Record<string, unknown>
  /** the clicked alignment's whole contig, so a pan or zoom changes no answer */
  regions: Region[]
  seed: AlignmentSeed
  /** spelled as the adapter config spells it */
  targetAssemblyName: string
  gap: number
}

declare module '@jbrowse/core/rpc/RpcRegistry' {
  interface RpcRegistry {
    SyntenyResolveBlock: {
      args: SyntenyResolveBlockArgs
      return: ResolvedBlock | undefined
    }
  }
}

/** The block a clicked alignment belongs to (`resolveBlock`). */
export default class SyntenyResolveBlock extends RpcMethodTypeWithRenameRegions<'SyntenyResolveBlock'> {
  name = 'SyntenyResolveBlock' as const

  async execute({
    sessionId,
    adapterConfig,
    regions,
    seed,
    targetAssemblyName,
    gap,
    signal,
    statusCallback,
  }: RpcExecuteArgs<'SyntenyResolveBlock'>) {
    const { resolveBlock } = await import('./resolveBlock.ts')
    const adapter = await getFeatureAdapterOrThrow({
      pluginManager: this.pluginManager,
      sessionId,
      adapterConfig,
    })
    const opts: ComparativeOptions = {
      lodTier: 'coarse',
      targetAssemblyName,
      signal,
      statusCallback,
    }
    return resolveBlock(
      await adapter.getFeaturesInMultipleRegionsArray(regions, opts),
      seed,
      gap,
    )
  }
}
