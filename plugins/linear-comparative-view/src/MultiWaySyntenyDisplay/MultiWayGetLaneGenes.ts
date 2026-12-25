import RpcMethodTypeWithRenameRegions from '@jbrowse/core/pluggableElementTypes/RpcMethodTypeWithRenameRegions'

import type { LaneGene, LaneGeneSettings } from './geneGlyph.ts'
import type { LaneGenesWire } from './laneGenesWire.ts'
import type {
  RegionLike,
  RpcArgs,
  RpcExecuteArgs,
} from '@jbrowse/core/rpc/RpcRegistry'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'

declare module '@jbrowse/core/rpc/RpcRegistry' {
  interface RpcRegistry {
    MultiWayGetLaneGenes: {
      args: {
        regions: RegionLike[]
        adapterConfig: Record<string, unknown>
        filter: FieldPredicate[]
        settings: LaneGeneSettings
        withParts?: boolean
      }
      return: LaneGene[]
      wire: LaneGenesWire
    }
  }
}

/**
 * The genes a multi-way lane draws, each by its drawn transcript and the boxes
 * that draws, or, with `withParts`, every transcript and exon of it.
 */
export default class MultiWayGetLaneGenes extends RpcMethodTypeWithRenameRegions<'MultiWayGetLaneGenes'> {
  name = 'MultiWayGetLaneGenes' as const

  override preload() {
    return import('./laneGenesWire.ts')
  }

  async deserializeReturn(
    wire: LaneGenesWire,
    { settings }: RpcArgs<'MultiWayGetLaneGenes'>,
  ) {
    const { laneGenesOf } = await this.preload()
    return laneGenesOf(wire, settings)
  }

  async execute(args: RpcExecuteArgs<'MultiWayGetLaneGenes'>) {
    const { executeLaneGenes } = await this.preload()
    return executeLaneGenes({ pluginManager: this.pluginManager, args })
  }
}
