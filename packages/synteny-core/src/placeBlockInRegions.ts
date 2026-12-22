import { findRegionEntry } from './bpRegionIndex.ts'
import { clampBlockToRegions } from './clampBlockToRegions.ts'
import { clipSyntenyFeature } from './clipSyntenyFeature.ts'

import type { BpRegionIndex, RegionIndexEntry } from './bpRegionIndex.ts'
import type { Region } from '@jbrowse/core/util'

const NO_OPS = new Uint32Array(0)

interface Span {
  start: number
  end: number
}

interface BlockSpans extends Span {
  mateStart: number
  mateEnd: number
}

export interface PlacedBlock extends BlockSpans {
  /** the displayed region each axis draws the block in, absent when neither
   * axis' part of it reaches a region of the other */
  entries?: { own: RegionIndexEntry; mate: RegionIndexEntry }
  /** the ops the trimmed spans walk, empty where the trim had none to follow;
   * absent when nothing was trimmed, so the block's own ops still fit */
  ops?: Uint32Array
}

// inward, so a block trimmed to it stays inside the region: see
// `clipSyntenyFeature` on why the bounds are integers
function wholeBp({ start, end }: Region) {
  return { start: Math.ceil(start), end: Math.floor(end) }
}

function holds(region: Region, start: number, end: number) {
  return (
    Math.min(start, end) >= region.start && Math.max(start, end) <= region.end
  )
}

function overlaps(region: Region, start: number, end: number) {
  return (
    Math.min(start, end) < region.end && Math.max(start, end) > region.start
  )
}

function cutTo(
  { start, mateStart, mateEnd }: BlockSpans,
  walk: Uint32Array,
  strand: number,
  own: Span,
  mate?: Span,
) {
  const cut = clipSyntenyFeature(
    walk,
    start,
    mateStart,
    mateEnd,
    strand,
    own.start,
    own.end,
    mate,
  )
  if (!cut) {
    return undefined
  }
  const { cigar, ...spans } = cut
  return { ...spans, ops: cigar }
}

/**
 * The displayed region each axis shows an alignment block in, and the part of
 * the block both can show.
 *
 * A block running past a region is cut where its alignment string says the two
 * genomes correspond. A straight line between its corners does not say: on a
 * chromosome-long liftOver chain it is off by a median of 100 to 250 kb, so a
 * view narrowed to a locus drew the block in the wrong place or, more often
 * than not at 100 kb, not at all. The mate region is looked up from the cut
 * block, since the whole mate span can overlap a different region most.
 *
 * Only a block with no alignment string, or one merely touching a region at its
 * corner, where the straight line is exact, is trimmed in proportion.
 *
 * `getOps` runs only when the block needs cutting, as it parses a string that
 * can be megabytes long.
 */
export function placeBlockInRegions({
  ownIndex,
  mateIndex,
  refName,
  mateRefName,
  strand,
  getOps,
  ...block
}: BlockSpans & {
  ownIndex: BpRegionIndex
  mateIndex: BpRegionIndex
  refName: string
  mateRefName: string
  strand: number
  getOps: () => Uint32Array | undefined
}): PlacedBlock {
  const { start, end, mateStart, mateEnd } = block
  const mateEntryOf = (b: BlockSpans) =>
    findRegionEntry(
      mateIndex,
      mateRefName,
      Math.min(b.mateStart, b.mateEnd),
      Math.max(b.mateStart, b.mateEnd),
    )
  const own = findRegionEntry(
    ownIndex,
    refName,
    Math.min(start, end),
    Math.max(start, end),
  )
  const wholeMate = mateEntryOf(block)
  if (!own || !wholeMate) {
    return block
  }
  if (
    holds(own.region, start, end) &&
    holds(wholeMate.region, mateStart, mateEnd)
  ) {
    return { ...block, entries: { own, mate: wholeMate } }
  }

  const ops =
    overlaps(own.region, start, end) &&
    overlaps(wholeMate.region, mateStart, mateEnd)
      ? getOps()
      : undefined
  if (ops?.length) {
    const shown = cutTo(block, ops, strand, wholeBp(own.region))
    const mate = shown && mateEntryOf(shown)
    const both =
      mate && cutTo(shown, shown.ops, strand, shown, wholeBp(mate.region))
    return both ? { ...both, entries: { own, mate } } : (shown ?? block)
  }

  const trim = clampBlockToRegions({
    a1: strand === -1 ? end : start,
    b1: strand === -1 ? start : end,
    r1Start: own.region.start,
    r1End: own.region.end,
    a2: mateStart,
    b2: mateEnd,
    r2Start: wholeMate.region.start,
    r2End: wholeMate.region.end,
  })
  return trim
    ? {
        start: Math.min(trim.a1, trim.b1),
        end: Math.max(trim.a1, trim.b1),
        mateStart: Math.min(trim.a2, trim.b2),
        mateEnd: Math.max(trim.a2, trim.b2),
        ops: NO_OPS,
        entries: { own, mate: wholeMate },
      }
    : block
}
