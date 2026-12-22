import { findRegionEntries, localSpanInEntry } from './bpRegionIndex.ts'
import { clampBlockToRegions } from './clampBlockToRegions.ts'
import { clipSyntenyFeature } from './clipSyntenyFeature.ts'

import type {
  BpRegionIndex,
  CumBpSpan,
  RegionIndexEntry,
} from './bpRegionIndex.ts'
import type { Region } from '@jbrowse/core/util'

const NO_OPS = new Uint32Array(0)

// Cut a block to the fetch window only when it is at least this many times
// wider. A whole liftOver chain is 100-1000x and a normal alignment at most 1x,
// so an ordinary block keeps its CIGAR unread.
const CLIP_SPAN_RATIO = 4

interface Span {
  start: number
  end: number
}

interface BlockSpans extends Span {
  mateStart: number
  mateEnd: number
}

type WalkedBlock = BlockSpans & { ops: Uint32Array }

export interface PlacedBlock extends BlockSpans {
  /** the displayed region each axis draws this part in, absent where the part
   * one region of the own axis shows reaches no region of the other */
  entries?: { own: RegionIndexEntry; mate: RegionIndexEntry }
  /** the one region showing a part with no `entries`, where the block was cut */
  unpairedIn?: RegionIndexEntry
  /** the ops the trimmed spans walk, empty where the trim had none to follow;
   * absent when nothing was trimmed, so the block's own ops still fit */
  ops?: Uint32Array
}

// inward, so a block trimmed to it stays inside the region: see
// `clipSyntenyFeature` on why the bounds are integers
function wholeBp({ start, end }: Span) {
  return { start: Math.ceil(start), end: Math.floor(end) }
}

function holds(region: Region, start: number, end: number) {
  return (
    Math.min(start, end) >= region.start && Math.max(start, end) <= region.end
  )
}

function overlaps(span: Span, start: number, end: number) {
  return Math.min(start, end) < span.end && Math.max(start, end) > span.start
}

function cutTo(
  { start, mateStart, mateEnd, ops }: WalkedBlock,
  strand: number,
  own: Span,
  mate?: Span,
): WalkedBlock | undefined {
  const cut = clipSyntenyFeature(
    ops,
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

interface ShownSpan {
  own: RegionIndexEntry
  span: Span
}

/** What the window shows of the block in each region, widened to whole bp, or
 * undefined where it shows none of it */
function spansInWindow(
  owns: readonly RegionIndexEntry[],
  window: CumBpSpan,
  { start, end }: Span,
): ShownSpan[] | undefined {
  const spans = owns
    .map(own => {
      const region = wholeBp(own.region)
      const shown = localSpanInEntry(own, window)
      return {
        own,
        span: {
          start: Math.max(region.start, Math.floor(shown.start)),
          end: Math.min(region.end, Math.ceil(shown.end)),
        },
      }
    })
    .filter(({ span }) => span.end > span.start && overlaps(span, start, end))
  return spans.length > 0 ? spans : undefined
}

// One part per pair of regions the alignment string connects, and one with no
// `entries` for a stretch of the own axis whose mate reaches no region
function placeByOps(
  block: WalkedBlock,
  strand: number,
  shownSpans: ShownSpan[],
  mateEntriesOf: (shown: BlockSpans) => readonly RegionIndexEntry[],
) {
  // one walk over a chain's millions of ops, however many slices show it
  const walked =
    shownSpans.length > 1
      ? cutTo(block, strand, {
          start: Math.min(...shownSpans.map(s => s.span.start)),
          end: Math.max(...shownSpans.map(s => s.span.end)),
        })
      : block
  const placed: PlacedBlock[] = []
  if (!walked) {
    return placed
  }
  for (const { own, span } of shownSpans) {
    const shown = cutTo(walked, strand, span)
    if (shown) {
      const before = placed.length
      for (const mate of mateEntriesOf(shown)) {
        const both = cutTo(shown, strand, shown, wholeBp(mate.region))
        if (both) {
          placed.push({ ...both, entries: { own, mate } })
        }
      }
      if (placed.length === before) {
        placed.push({ ...shown, unpairedIn: own })
      }
    }
  }
  return placed
}

function placeInProportion(
  { start, end, mateStart, mateEnd }: BlockSpans,
  strand: number,
  owns: readonly RegionIndexEntry[],
  mates: readonly RegionIndexEntry[],
) {
  const placed: PlacedBlock[] = []
  for (const own of owns) {
    for (const mate of mates) {
      const trim = clampBlockToRegions({
        a1: strand === -1 ? end : start,
        b1: strand === -1 ? start : end,
        r1Start: own.region.start,
        r1End: own.region.end,
        a2: mateStart,
        b2: mateEnd,
        r2Start: mate.region.start,
        r2End: mate.region.end,
      })
      // a line leaving one region where it enters the next meets both, and is
      // drawn by the pair it crosses rather than as a point in this one
      const touches = trim && trim.a1 === trim.b1 && trim.a2 === trim.b2
      if (trim && !(touches && owns.length * mates.length > 1)) {
        placed.push({
          start: Math.min(trim.a1, trim.b1),
          end: Math.max(trim.a1, trim.b1),
          mateStart: Math.min(trim.a2, trim.b2),
          mateEnd: Math.max(trim.a2, trim.b2),
          ops: NO_OPS,
          entries: { own, mate },
        })
      }
    }
  }
  return placed
}

/**
 * Every place an alignment block draws: one part per pair of displayed regions
 * it connects, each the part of the block both regions can show. A chain
 * crosses every exon slice a collapsed view leaves of its contig, and draws in
 * all of them.
 *
 * A block running past a region is cut where its alignment string says the two
 * genomes correspond. A straight line between its corners does not say: on a
 * chromosome-long liftOver chain it is off by a median of 100 to 250 kb, so a
 * view narrowed to a locus drew the block in the wrong place or, more often
 * than not at 100 kb, not at all. The mate regions are looked up from the cut
 * block, since the whole mate span reaches regions the shown part does not.
 *
 * Only a block with no alignment string, or one merely touching a region at its
 * corner, where the straight line is exact, is trimmed in proportion.
 *
 * A block many times wider than `window`, the stretch of the own axis that was
 * fetched, is cut to it as well, so a chain ships and draws the ops a pan can
 * reach rather than all of them. One that reaches the window in none of its
 * regions was fetched from the mate axis, and keeps its whole regions.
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
  start,
  end,
  mateStart,
  mateEnd,
  window,
  getOps,
}: BlockSpans & {
  ownIndex: BpRegionIndex
  mateIndex: BpRegionIndex
  refName: string
  mateRefName: string
  strand: number
  window: CumBpSpan
  getOps: () => Uint32Array | undefined
}): PlacedBlock[] {
  const owns = findRegionEntries(
    ownIndex,
    refName,
    Math.min(start, end),
    Math.max(start, end),
  )
  const mates = findRegionEntries(
    mateIndex,
    mateRefName,
    Math.min(mateStart, mateEnd),
    Math.max(mateStart, mateEnd),
  )
  const block = { start, end, mateStart, mateEnd }
  const large = end - start > CLIP_SPAN_RATIO * (window.hi - window.lo)
  const inWindow = large ? spansInWindow(owns, window, block) : undefined
  const own = owns[0]
  const mate = mates[0]
  if (!own || (!mate && !inWindow && owns.length === 1)) {
    return [block]
  }
  if (
    !inWindow &&
    mate &&
    owns.length === 1 &&
    mates.length === 1 &&
    holds(own.region, start, end) &&
    holds(mate.region, mateStart, mateEnd)
  ) {
    return [{ start, end, mateStart, mateEnd, entries: { own, mate } }]
  }

  const touching =
    !overlaps(own.region, start, end) ||
    (mate !== undefined && !overlaps(mate.region, mateStart, mateEnd))
  const ops = touching ? undefined : getOps()
  if (!ops?.length) {
    const placed = placeInProportion(block, strand, owns, mates)
    return placed.length > 0 ? placed : [block]
  }
  const placed = placeByOps(
    { ...block, ops },
    strand,
    inWindow ?? owns.map(own => ({ own, span: wholeBp(own.region) })),
    shown =>
      findRegionEntries(mateIndex, mateRefName, shown.mateStart, shown.mateEnd),
  )
  return placed.length > 0 ? placed : [block]
}
