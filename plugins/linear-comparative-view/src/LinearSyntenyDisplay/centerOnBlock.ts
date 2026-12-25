import { getBpDisplayStr, getSession, toLocale } from '@jbrowse/core/util'
import { getRpcSessionId } from '@jbrowse/core/util/tracks'
import { isAlive } from '@jbrowse/mobx-state-tree'

import { centerStackOnFeature } from '../SyntenyFeatureDetail/centerOnFeature.ts'

import type { CollinearRun } from '../LinearSyntenyRPC/collinearRun.ts'
import type { FeatPos, LinearSyntenyDisplayModel } from './model.ts'

export type BlockPart = 'whole' | 'left' | 'right'

export const BLOCK_PARTS: { part: BlockPart; label: string }[] = [
  { part: 'whole', label: 'Whole block' },
  { part: 'left', label: 'Left end' },
  { part: 'right', label: 'Right end' },
]

const MAX_BLOCK_GAP = 100_000
// either side of a block's end, room for the genes and repeats beside it
const END_FLANK = 25_000

/**
 * The most bp two alignments of one block may lie apart: 100 kb, less on a
 * contig short enough that 100 kb would join unrelated hits, as on a bacterium.
 */
export function blockGap(...contigLengths: number[]) {
  return Math.min(MAX_BLOCK_GAP, ...contigLengths.map(l => Math.round(l / 100)))
}

/**
 * Gene pairs carry the product of two gene strands, which says nothing of the
 * way a block runs, so they have a block only where the file states one.
 */
export function canResolveBlock(feat: FeatPos) {
  return !feat.mate.name || 'block' in feat.attributes
}

function around(bp: number, length: number) {
  return {
    start: Math.max(0, bp - END_FLANK),
    end: Math.min(length, bp + END_FLANK),
  }
}

/** The windows on the two genomes that show `part` of a block. */
export function blockPartSpans(
  { start, end, mateStart, mateEnd }: CollinearRun,
  part: BlockPart,
  strand: number,
  lengths: { own: number; mate: number },
) {
  // the mate end facing a reversed block's left end is its right one
  const mateBp = (part === 'left') === strand >= 0 ? mateStart : mateEnd
  return part === 'whole'
    ? { own: { start, end }, mate: { start: mateStart, end: mateEnd } }
    : {
        own: around(part === 'left' ? start : end, lengths.own),
        mate: around(mateBp, lengths.mate),
      }
}

/**
 * Both rows onto the block a ribbon belongs to, or one end of it. The worker
 * reads the ribbon's whole contig, so the block does not depend on what is in
 * view, and the notice names the rule that made it.
 */
export async function centerOnBlock({
  model,
  feat,
  part,
}: {
  model: LinearSyntenyDisplayModel
  feat: FeatPos
  part: BlockPart
}) {
  const session = getSession(model)
  const { assemblyManager, rpcManager } = session
  const contig = (assemblyName: string, refName: string) =>
    assemblyManager
      .get(assemblyName)
      ?.regions?.find(region => region.refName === refName)
  const own = contig(feat.assemblyName, feat.refName)
  const mate = contig(feat.mate.assemblyName, feat.mate.refName)
  if (!own || !mate) {
    session.notify('Could not find the length of both sequences', 'warning')
    return
  }
  const gap = blockGap(own.end, mate.end)
  const { adapterConfig, view, level } = model
  const block = await rpcManager.call(
    getRpcSessionId(model),
    'SyntenyResolveBlock',
    // eslint-disable-next-line no-restricted-syntax -- a click owns no signal or status field, as in resolveMatchingSpan
    {
      adapterConfig,
      regions: [
        {
          refName: feat.refName,
          start: 0,
          end: own.end,
          assemblyName: feat.assemblyName,
        },
      ],
      seed: {
        start: feat.start,
        end: feat.end,
        strand: feat.strand,
        mateStart: feat.mate.start,
        mateEnd: feat.mate.end,
      },
      targetAssemblyName: feat.mate.assemblyName,
      gap,
    },
  )
  if (!isAlive(model)) {
    return
  }
  if (!block) {
    session.notify('Could not find the block of this alignment', 'warning')
    return
  }
  const spans = blockPartSpans(block, part, feat.strand, {
    own: own.end,
    mate: mate.end,
  })
  const problems = centerStackOnFeature({
    view,
    level,
    feat: {
      uniqueId: feat.id,
      refName: feat.refName,
      assemblyName: feat.assemblyName,
      ...spans.own,
      mate: {
        refName: feat.mate.refName,
        assemblyName: feat.mate.assemblyName,
        ...spans.mate,
      },
    },
    assemblyManager,
  })
  if (problems.length > 0) {
    session.notify(problems.join(' ... '), 'warning')
  } else {
    const rule =
      'block' in feat.attributes
        ? 'as the file states it'
        : `gaps up to ${getBpDisplayStr(gap)}`
    session.notify(
      `Block of ${toLocale(block.count)} alignment${block.count === 1 ? '' : 's'}, ${getBpDisplayStr(block.end - block.start)} and ${getBpDisplayStr(block.mateEnd - block.mateStart)}, ${rule}`,
      'info',
    )
  }
}
