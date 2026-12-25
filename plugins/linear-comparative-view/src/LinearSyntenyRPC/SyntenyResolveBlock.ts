import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import RpcMethodTypeWithRenameRegions from '@jbrowse/core/pluggableElementTypes/RpcMethodTypeWithRenameRegions'

import type { CollinearRun } from './collinearRun.ts'
import type { RpcExecuteArgs } from '@jbrowse/core/rpc/RpcRegistry'
import type { Feature, Region } from '@jbrowse/core/util'
import type { ComparativeOptions } from '@jbrowse/synteny-core'

export interface SyntenyResolveBlockArgs {
  adapterConfig: Record<string, unknown>
  /** the clicked alignment's whole contig, so a pan or zoom changes no answer */
  regions: Region[]
  /**
   * The clicked alignment by its coordinates: an id is only comparable within
   * one tier, and this reads the coarse one.
   */
  seed: {
    start: number
    end: number
    strand: number
    mateStart: number
    mateEnd: number
  }
  targetAssemblyName: string
  gap: number
}

declare module '@jbrowse/core/rpc/RpcRegistry' {
  interface RpcRegistry {
    SyntenyResolveBlock: {
      args: SyntenyResolveBlockArgs
      return: CollinearRun | undefined
    }
  }
}

// an MCScan `.anchors` pair names its block and the block's extent
function statedBlock(
  feature: Feature,
  features: readonly Feature[],
): CollinearRun | undefined {
  const start: unknown = feature.get('blockStart')
  const block: unknown = feature.get('block')
  return typeof start === 'number'
    ? {
        start,
        end: feature.get('blockEnd') as number,
        mateStart: feature.get('blockMateStart') as number,
        mateEnd: feature.get('blockMateEnd') as number,
        count: features.filter(f => f.get('block') === block).length,
      }
    : undefined
}

/**
 * The block a file states for a clicked alignment, or the collinear run it is
 * part of (`collinearRun`).
 */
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
    const { collinearRun, runMember } = await import('./collinearRun.ts')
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
    const features = await adapter.getFeaturesInMultipleRegionsArray(
      regions,
      opts,
    )
    const rows = features.flatMap(feature => {
      const member = runMember(feature)
      return member ? [{ feature, member }] : []
    })
    const clicked = rows.find(
      ({ member: m }) =>
        m.start === seed.start &&
        m.end === seed.end &&
        m.strand === seed.strand &&
        m.mateStart === seed.mateStart &&
        m.mateEnd === seed.mateEnd,
    )
    return clicked
      ? (statedBlock(
          clicked.feature,
          rows.map(row => row.feature),
        ) ??
          collinearRun(
            rows.map(row => row.member),
            clicked.member,
            gap,
          ))
      : undefined
  }
}
