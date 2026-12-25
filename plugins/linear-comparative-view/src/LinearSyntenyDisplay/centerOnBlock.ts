import { getBpDisplayStr, getSession, toLocale } from '@jbrowse/core/util'
import { adapterSpelling, getRpcSessionId } from '@jbrowse/core/util/tracks'
import { isAlive } from '@jbrowse/mobx-state-tree'

import { centerStackOnFeature } from '../SyntenyFeatureDetail/centerOnFeature.ts'

import type { ResolvedBlock } from '../LinearSyntenyRPC/resolveBlock.ts'
import type { FeatPos, LinearSyntenyDisplayModel } from './model.ts'
import type { Region } from '@jbrowse/core/util'

export type BlockPart = 'whole' | 'left' | 'right'

export const BLOCK_PARTS: {
  part: BlockPart
  label: string
  helpText?: string
}[] = [
  {
    part: 'whole',
    label: 'Whole synteny block',
    helpText:
      'The run of alignments in the same order on both genomes that this one belongs to, such as a whole inversion.',
  },
  { part: 'left', label: 'Left end of synteny block' },
  { part: 'right', label: 'Right end of synteny block' },
]

const MIRRORED = { whole: 'whole', left: 'right', right: 'left' } as const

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

/**
 * `span` cut to the displayed region it is in, as a row showing part of a
 * contig cannot be sent past it; uncut where the row shows none of it.
 */
export function withinShown(
  span: { start: number; end: number },
  refName: string,
  shown: readonly Region[],
) {
  const region = shown.find(
    r => r.refName === refName && r.start < span.end && r.end > span.start,
  )
  return region
    ? {
        start: Math.max(span.start, region.start),
        end: Math.min(span.end, region.end),
      }
    : span
}

/** The windows on the two genomes that show `part` of a block. */
export function blockPartSpans(
  {
    start,
    end,
    mateStart,
    mateEnd,
    strand,
  }: Pick<ResolvedBlock, 'start' | 'end' | 'mateStart' | 'mateEnd' | 'strand'>,
  part: BlockPart,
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
  const mateAssembly = assemblyManager.get(feat.mate.assemblyName)!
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
        featureId: feat.id,
        start: feat.start,
        end: feat.end,
        strand: feat.strand,
        mateStart: feat.mate.start,
        mateEnd: feat.mate.end,
      },
      targetAssemblyName: adapterSpelling(mateAssembly, adapterConfig),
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
  const upper = view.views[level]?.displayedRegions ?? []
  const lower = view.views[level + 1]?.displayedRegions ?? []
  // left and right as the upper row draws them
  const flipped = upper.find(r => r.refName === feat.refName)?.reversed
  const spans = blockPartSpans(block, flipped ? MIRRORED[part] : part, {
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
      ...withinShown(spans.own, feat.refName, upper),
      mate: {
        refName: feat.mate.refName,
        assemblyName: feat.mate.assemblyName,
        ...withinShown(spans.mate, feat.mate.refName, lower),
      },
    },
    assemblyManager,
  })
  if (problems.length > 0) {
    session.notify(problems.join(' ... '), 'warning')
  } else {
    const noun = block.stated ? 'gene pair' : 'alignment'
    const rule = block.stated
      ? 'as the file states it'
      : `gaps up to ${getBpDisplayStr(gap)}`
    session.notify(
      `Block of ${toLocale(block.count)} ${noun}${block.count === 1 ? '' : 's'}, ${getBpDisplayStr(block.end - block.start)} and ${getBpDisplayStr(block.mateEnd - block.mateStart)}, ${rule}`,
      'info',
    )
  }
}
