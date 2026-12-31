import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import RpcMethodTypeWithRenameRegions from '@jbrowse/core/pluggableElementTypes/RpcMethodTypeWithRenameRegions'
import { SimpleFeature } from '@jbrowse/core/util'
import { rpcResult, unwrapRpcResult } from '@jbrowse/core/util/librpc'
import {
  clipSyntenyFeature,
  splitSyntenyFeatureAtGaps,
} from '@jbrowse/synteny-core'
import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import { getMate } from '../syntenyMate.ts'
import { SPLIT_AT_GAP_BP } from './layoutMultiWay.ts'

import type {
  AlignmentOpsById,
  GapsBeside,
  GapsBesideById,
  IndelChange,
} from './alignmentOps.ts'
import type { AssemblyGap } from './laneGaps.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { RegionLike, RpcExecuteArgs } from '@jbrowse/core/rpc/RpcRegistry'
import type { Feature, SimpleFeatureSerialized } from '@jbrowse/core/util'
import type { RpcResult } from '@jbrowse/core/util/librpc'
import type { ComparativeOptions } from '@jbrowse/synteny-core'

export interface MultiWayFeatures {
  features: Feature[]
  ops: AlignmentOpsById
  /** the lanes that pass over the whole fetched window with no step in it */
  skippers: string[]
  assemblyGaps: AssemblyGap[]
  gapsBeside: GapsBesideById
}

interface MultiWayFeaturesWire {
  features: SimpleFeatureSerialized[]
  ops: [string, Uint32Array][]
  gapsBeside: [string, GapsBeside][]
}

declare module '@jbrowse/core/rpc/RpcRegistry' {
  interface RpcRegistry {
    MultiWayGetFeatures: {
      args: {
        regions: RegionLike[]
        adapterConfig: Record<string, unknown>
        // outside `opts`, so the rename pass reads these lanes' refNames alone
        haplotypes?: string[]
        opts?: Pick<
          ComparativeOptions,
          | 'lodTier'
          | 'mateShape'
          | 'targetAssemblyName'
          | 'queryAssemblyName'
          | 'lanePairs'
          | 'readsLanesAgainstAnchor'
        >
      }
      return: MultiWayFeatures
      wire: RpcResult<MultiWayFeaturesWire>
    }
  }
}

/** Carries alignment ops beside the features, which stay plain data. */
export default class MultiWayGetFeatures extends RpcMethodTypeWithRenameRegions<'MultiWayGetFeatures'> {
  name = 'MultiWayGetFeatures' as const

  async deserializeReturn(wire: RpcResult<MultiWayFeaturesWire>) {
    return multiWayFeaturesOf(unwrapRpcResult(wire))
  }

  async execute(args: RpcExecuteArgs<'MultiWayGetFeatures'>) {
    const wire = liftAlignmentOps(
      await executeMultiWayFeatures({
        ...args,
        pluginManager: this.pluginManager,
      }),
    )
    return rpcResult(
      wire,
      wire.ops.map(([, packed]) => packed.buffer),
    )
  }
}

/**
 * The features a multi-way fetch reads, each alignment carrying its
 * `alignmentOps`, clipped to the regions and split at the gaps a lane opens.
 */
export async function executeMultiWayFeatures(
  args: RpcExecuteArgs<'MultiWayGetFeatures'> & {
    pluginManager: PluginManager
  },
) {
  const { regions, haplotypes, opts, statusCallback, signal } = args
  const dataAdapter = await getFeatureAdapterOrThrow(args)
  const withOps: ComparativeOptions = {
    ...opts,
    haplotypes,
    keepAlignment: true,
    clipToRegion: true,
    splitAtGapBp: SPLIT_AT_GAP_BP,
    statusCallback,
    signal,
  }
  return firstValueFrom(
    dataAdapter.getFeaturesInMultipleRegions(regions, withOps).pipe(toArray()),
  )
}

/**
 * The features as a display holds them, the ops lifted off beside them, and
 * each record passing over the whole window lifted off too, since it places
 * nothing and nothing may group, frame or draw it. One stating
 * `assemblyGapBp`, how many N the lane's assembly has between the record's
 * ends, is a gap in it, spanning the window or not; two windows can each state
 * the same one
 */
export function multiWayFeaturesOf({
  features,
  ops,
  gapsBeside,
}: MultiWayFeaturesWire): MultiWayFeatures {
  const placed: Feature[] = []
  const skippers: string[] = []
  const assemblyGaps = new Map<string, AssemblyGap>()
  for (const feat of features) {
    const feature = new SimpleFeature(feat)
    const mate = getMate(feature)
    if (feature.get('spansWindow') && mate?.assemblyName !== undefined) {
      const { assemblyName, refName } = mate
      const n: unknown = feature.get('assemblyGapBp')
      if (typeof n === 'number') {
        assemblyGaps.set(feature.id(), {
          assemblyName,
          refName,
          start: mate.start,
          end: mate.end,
          n,
          anchor: {
            refName: feature.get('refName'),
            start: feature.get('start'),
            end: feature.get('end'),
          },
        })
      } else {
        skippers.push(assemblyName)
      }
    } else {
      placed.push(feature)
    }
  }
  return {
    features: placed,
    ops: new Map(ops),
    skippers,
    assemblyGaps: [...assemblyGaps.values()],
    gapsBeside: gapsById(gapsBeside),
  }
}

/** the indels between two matched bases of an alignment, at `from` and `to` */
function indelsOver(
  ops: Uint32Array,
  { start, mate, strand }: SimpleFeatureSerialized,
  from: number,
  to: number,
): IndelChange | undefined {
  const cut =
    mate &&
    clipSyntenyFeature(
      ops,
      start,
      mate.start,
      mate.end,
      strand === -1 ? -1 : 1,
      from,
      to,
    )
  return (
    cut && {
      own: cut.start,
      mate: strand === -1 ? cut.mateEnd : cut.mateStart,
      ops: [...cut.cigar],
    }
  )
}

/**
 * A piece cut again by this build's splitter, since a source bundling an
 * older one leaves an indel beside a cut on the run next to it: `13I 13267D`
 * arrived as a run ending in 13I and read as a 13 kb deletion. One run keeps
 * the piece's id; several are numbered as a record's runs are. A run ends at its
 * matched bases, which place its lane, and the indels either side of it go with
 * it as `gaps`, stated by the alignment and not read off where the runs lie.
 */
function recutAtGaps(
  id: string,
  data: SimpleFeatureSerialized,
  ops: Uint32Array,
) {
  const { mate } = data
  return mate === undefined
    ? [{ id, ops: ops.slice(), data, gaps: {} as GapsBeside }]
    : splitSyntenyFeatureAtGaps(
        ops,
        data.start,
        mate.start,
        mate.end,
        data.strand === -1 ? -1 : 1,
        SPLIT_AT_GAP_BP,
      ).map(({ start, end, mateStart, mateEnd, cigar }, i, runs) => {
        const suffix = runs.length > 1 ? `/${i}` : ''
        return {
          id: `${id}${suffix}`,
          ops: cigar,
          gaps: {
            before: indelsOver(
              ops,
              data,
              runs[i - 1]?.end ?? data.start,
              start,
            ),
            after: indelsOver(ops, data, end, runs[i + 1]?.start ?? data.end),
          },
          data: {
            ...data,
            uniqueId: `${id}${suffix}`,
            start,
            end,
            mate: { ...mate, start: mateStart, end: mateEnd },
            ...(data.syntenyId === undefined
              ? {}
              : { syntenyId: `${String(data.syntenyId)}${suffix}` }),
          },
        }
      })
}

export function liftAlignmentOps(found: Feature[]): MultiWayFeaturesWire {
  const ops: [string, Uint32Array][] = []
  const gapsBeside: [string, GapsBeside][] = []
  const features = found.flatMap(feature => {
    const { alignmentOps, ...data } = feature.toJSON()
    return alignmentOps instanceof Uint32Array
      ? recutAtGaps(feature.id(), data, alignmentOps).map(run => {
          ops.push([run.id, run.ops])
          if (run.gaps.before ?? run.gaps.after) {
            gapsBeside.push([run.id, run.gaps])
          }
          return run.data
        })
      : [data]
  })
  return { features, ops, gapsBeside }
}

const changeBp = (change: IndelChange | undefined) =>
  change?.ops.reduce((bp, packed) => bp + (packed >>> 4), 0) ?? 0

/**
 * The gaps by run. A run whole in two windows that overlap comes twice under one
 * id, each stating as much of its gaps as its window holds: the most is kept
 */
function gapsById(wire: readonly [string, GapsBeside][]): GapsBesideById {
  const out = new Map<string, GapsBeside>()
  for (const [id, gaps] of wire) {
    const held = out.get(id)
    const longer = (side: 'before' | 'after') =>
      changeBp(held?.[side]) > changeBp(gaps[side]) ? held![side] : gaps[side]
    out.set(id, { before: longer('before'), after: longer('after') })
  }
  return out
}
