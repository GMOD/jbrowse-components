import { statedBlock } from '../statedBlock.ts'
import { getMate } from '../syntenyMate.ts'
import { collinearRun } from './collinearRun.ts'

import type { Feature } from '@jbrowse/core/util'

/** A clicked alignment, by what every tier of its file agrees on. */
export interface BlockSeed {
  featureId: string
  start: number
  end: number
  strand: number
  mateStart: number
  mateEnd: number
}

export interface ResolvedBlock {
  start: number
  end: number
  mateStart: number
  mateEnd: number
  strand: number
  count: number
  /** the file states the block, rather than `gap` joining it */
  stated: boolean
}

/**
 * The block the source states for the clicked alignment, or the collinear run
 * it is part of. Undefined for a gene pair whose source states none, since its
 * strand is a product of two gene strands and says nothing of a run.
 */
export function resolveBlock(
  features: readonly Feature[],
  seed: BlockSeed,
  gap: number,
): ResolvedBlock | undefined {
  const rows = features.flatMap(feature => {
    const mate = getMate(feature)
    return mate
      ? [
          {
            feature,
            named: !!mate.name,
            start: feature.get('start'),
            end: feature.get('end'),
            strand: feature.get('strand') ?? 1,
            mateRefName: mate.refName,
            mateStart: mate.start,
            mateEnd: mate.end,
          },
        ]
      : []
  })
  const matches = rows.filter(
    r =>
      r.start === seed.start &&
      r.end === seed.end &&
      r.strand === seed.strand &&
      r.mateStart === seed.mateStart &&
      r.mateEnd === seed.mateEnd,
  )
  // by id first: one stretch can align at the same coordinates of two contigs
  const clicked =
    matches.find(r => r.feature.id() === seed.featureId) ?? matches[0]
  if (!clicked) {
    return undefined
  }
  const stated = statedBlock(clicked.feature)
  if (stated) {
    const { name, ...extent } = stated
    // a self-comparison answers each pair from both of its sides
    const pairs = new Set(
      features
        .filter(f => f.get('block') === name)
        .map(f => f.get('syntenyId') ?? f.id()),
    )
    return { ...extent, count: pairs.size, stated: true }
  }
  if (clicked.named) {
    return undefined
  }
  const run = collinearRun(rows, clicked, gap)
  const extent = { ...clicked }
  for (const m of run) {
    extent.start = Math.min(extent.start, m.start)
    extent.end = Math.max(extent.end, m.end)
    extent.mateStart = Math.min(extent.mateStart, m.mateStart)
    extent.mateEnd = Math.max(extent.mateEnd, m.mateEnd)
  }
  const { start, end, mateStart, mateEnd, strand } = extent
  return {
    start,
    end,
    mateStart,
    mateEnd,
    strand,
    count: run.length,
    stated: false,
  }
}
