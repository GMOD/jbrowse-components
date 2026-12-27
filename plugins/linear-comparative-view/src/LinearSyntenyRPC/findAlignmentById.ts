import { getFeatureAdapter } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import { getMate } from '@jbrowse/synteny-core'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { LodTier } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { RpcCallContext } from '@jbrowse/core/rpc/RpcRegistry'
import type { Feature, Region } from '@jbrowse/core/util'
import type { ComparativeOptions } from '@jbrowse/synteny-core'

/** One drawn alignment, by its id and by what every reading of its file agrees on. */
export interface AlignmentSeed {
  featureId: string
  start: number
  end: number
  strand: number
  mateStart: number
  mateEnd: number
}

export function alignmentSeed(feat: {
  id: string
  start: number
  end: number
  strand: number
  mate: { start: number; end: number }
}): AlignmentSeed {
  const { id, start, end, strand, mate } = feat
  return {
    featureId: id,
    start,
    end,
    strand,
    mateStart: mate.start,
    mateEnd: mate.end,
  }
}

/**
 * The alignment `seed` names among `features`. By coordinates, since a file
 * numbers its rows apart per tier and per side, and a ribbon the lower row's
 * fetch found carries that side's id. The id then tells apart two contigs
 * aligned at the same coordinates.
 */
export function seededAlignment(
  features: readonly Feature[],
  seed: AlignmentSeed,
) {
  const matches = features.filter(f => {
    const mate = getMate(f)
    return (
      f.get('start') === seed.start &&
      f.get('end') === seed.end &&
      (f.get('strand') ?? 1) === seed.strand &&
      mate?.start === seed.mateStart &&
      mate.end === seed.mateEnd
    )
  })
  return matches.find(f => f.id() === seed.featureId) ?? matches[0]
}

/**
 * What it takes to find one alignment again after the bulk fetch dropped it.
 *
 * The facts stated ONCE, where both methods that ask this question extend
 * them rather than re-documenting them:
 *
 * - `regions` is the block's own extent on the QUERY axis, which is the axis a
 *   band's fetch queries (`executeSyntenyFeaturesAndPositions` is single-axis).
 *   So both directions of a resolve look the feature up the same way; only what
 *   is done with it differs.
 * - `lodTier` is the tier the block was fetched at. Another tier's row has the
 *   same coordinates but not the same CIGAR, and its id does not compare.
 * - `targetAssemblyName` is the band's other genome as the adapter config
 *   spells it, or an all-vs-all file can answer with a third genome's alignment.
 */
export interface AlignmentLookupArgs {
  adapterConfig: Record<string, unknown>
  regions: Region[]
  seed: AlignmentSeed
  targetAssemblyName?: string
  lodTier?: LodTier
}

/**
 * The alignment `seed` names, or `undefined`.
 *
 * IT ANSWERS WITH THE FEATURE, not with a miss value, so one helper serves two
 * methods whose misses differ:
 * `SyntenyGetCigarMap` declares `transferables: true`, so every return of its —
 * misses included — has to be wrapped by `rpcResult`, while
 * `SyntenyResolveMatchingRegion` returns a bare `undefined`. Neither fact
 * belongs to the lookup, so neither reaches it.
 *
 * BOTH HANDLES FORWARDED rather than a fresh opts object: locating one
 * alignment by id re-reads the whole region out of the PAF/chain file, so a
 * method that rebuilt them here could not be cancelled and would report no
 * progress.
 */
export async function findAlignmentById(
  pluginManager: PluginManager,
  args: AlignmentLookupArgs & RpcCallContext,
) {
  const {
    sessionId,
    adapterConfig,
    regions,
    seed,
    targetAssemblyName,
    lodTier,
    signal,
    statusCallback,
  } = args
  const region = regions[0]
  if (!region) {
    return undefined
  }
  const dataAdapter = await getFeatureAdapter({
    pluginManager,
    sessionId,
    adapterConfig,
  })
  const opts: ComparativeOptions = {
    lodTier,
    targetAssemblyName,
    signal,
    statusCallback,
  }
  const features = (await dataAdapter?.getFeaturesArray(region, opts)) ?? []
  return seededAlignment(features, seed)
}
