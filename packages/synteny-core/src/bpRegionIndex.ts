import type { Region } from '@jbrowse/core/util'

export interface BpIndexViewSnap {
  bpPerPx: number
  displayedRegions: Region[]
}

export interface RegionIndexEntry {
  index: number
  region: Region
  bpBefore: number
}

export interface BpRegionIndex {
  entries: Map<string, RegionIndexEntry[]>
  bpPerPx: number
}

export function buildBpRegionIndex(self: BpIndexViewSnap): BpRegionIndex {
  const { displayedRegions } = self
  const entries = new Map<string, RegionIndexEntry[]>()
  let bpSoFar = 0

  for (let i = 0, l = displayedRegions.length; i < l; i++) {
    const r = displayedRegions[i]!
    const entry: RegionIndexEntry = { index: i, region: r, bpBefore: bpSoFar }
    let list = entries.get(r.refName)
    if (!list) {
      list = []
      entries.set(r.refName, list)
    }
    list.push(entry)
    bpSoFar += r.end - r.start
  }
  return { entries, bpPerPx: self.bpPerPx }
}

// Cumulative-bp offset (bpBefore + bpOffset) of a coordinate within the region
// index, or undefined when the refName/coord isn't in the displayed regions.
export function bpToCumBp(
  idx: BpRegionIndex,
  refName: string,
  coord: number,
  displayedRegionIndex?: number,
): number | undefined {
  const list = idx.entries.get(refName)
  if (!list) {
    return undefined
  }
  for (const entry of list) {
    const r = entry.region
    if (
      coord >= r.start &&
      coord <= r.end &&
      (displayedRegionIndex === undefined ||
        displayedRegionIndex === entry.index)
    ) {
      const bpOffset = r.reversed ? r.end - coord : coord - r.start
      return entry.bpBefore + bpOffset
    }
  }
  return undefined
}

// The displayed region an alignment block belongs to: of the regions showing
// this refName, the one its genomic span [lo,hi] overlaps most, or undefined
// when it overlaps none of them.
//
// `bpToCumBp` answers a different question — "which region CONTAINS this one
// coordinate" — and returns undefined for a coordinate outside every region.
// That is right for a point lookup and wrong for a block: an alignment that
// straddles a displayed region's edge has one endpoint outside it, and asking
// per-endpoint drops the whole block rather than drawing the part that is in
// view. Resolving the region from the span once, then projecting both endpoints
// into it, is what lets the caller clamp instead of drop.
//
// Overlap is compared rather than containment because a refName can be shown at
// several loci at once (a multi-locus view, a dispersed duplication), and a
// block that straddles one of them is not contained by any.
export function findRegionEntry(
  idx: BpRegionIndex,
  refName: string,
  lo: number,
  hi: number,
  // A span merely ABUTTING a region (zero overlap) matches by default, which
  // is what the clamp callers want — a block at a region's edge still projects
  // onto it. Pass true where the question is "did that fetch return this
  // span", which a span only touching the fetch window's edge did not.
  requireOverlap = false,
): RegionIndexEntry | undefined {
  const list = idx.entries.get(refName)
  if (!list) {
    return undefined
  }
  let best: RegionIndexEntry | undefined
  let bestOverlap = 0
  for (const entry of list) {
    const r = entry.region
    const overlap = Math.min(hi, r.end) - Math.max(lo, r.start)
    if (
      overlap > bestOverlap ||
      (!requireOverlap && best === undefined && overlap >= 0)
    ) {
      bestOverlap = overlap
      best = entry
    }
  }
  return best
}

const NO_ENTRIES: readonly RegionIndexEntry[] = []

/**
 * Every displayed region an alignment block draws in: all those its span
 * overlaps, since a chain crosses each slice of its contig on show, or the one
 * it only touches. A contig shown once answers with the index's own list, so
 * the ordinary view allocates nothing per block.
 */
export function findRegionEntries(
  idx: BpRegionIndex,
  refName: string,
  lo: number,
  hi: number,
): readonly RegionIndexEntry[] {
  const list = idx.entries.get(refName) ?? NO_ENTRIES
  const only = list[0]
  if (only && list.length === 1) {
    const { start, end } = only.region
    return Math.min(hi, end) >= Math.max(lo, start) ? list : NO_ENTRIES
  }
  const over = list.filter(
    ({ region }) => Math.min(hi, region.end) > Math.max(lo, region.start),
  )
  const touched =
    over.length > 0 ? undefined : findRegionEntry(idx, refName, lo, hi)
  return touched ? [touched] : over
}

// Cumulative bp of a coordinate within one already-resolved region, clamped to
// that region's own span. Unlike `bpToCumBp` this cannot fail: the caller has
// already decided which region the block belongs to, so a coordinate past the
// edge projects to the edge — a ribbon that runs off the side of the region
// rather than a ribbon that is not drawn.
export function cumBpInEntry(entry: RegionIndexEntry, coord: number) {
  const r = entry.region
  const clamped = Math.min(Math.max(coord, r.start), r.end)
  return entry.bpBefore + (r.reversed ? r.end - clamped : clamped - r.start)
}

// The cumBp a genomic coordinate of this region's refName maps to, i.e.
// `cumBpInEntry` with the clamp removed, so the answer may be outside the
// region — usually far outside, and negative for a coordinate before a forward
// region's start. That is the point: a consumer laying a round-genomic-
// coordinate grid over cumBp asks for one coordinate ON the grid and reads the
// result as a PHASE, needing only `anchor mod pitch` to know where every tick
// falls.
//
// DIRECTION IS ENCODED, and has to be. A reversed region walks the same grid
// backwards, so for a grid symmetric about the origin the phase comes out the
// same either way and this looks like it could drop the `reversed` arm — it
// held that shape once. But the scalebar's grid is NOT symmetric about the
// origin: it sits one bp below each round coordinate (see the caller in
// buildSyntenyGeometry), and a grid offset from the origin lands on the other
// side of it when the axis is reversed.
export function cumBpAtGenomicCoord(entry: RegionIndexEntry, coord: number) {
  const r = entry.region
  return entry.bpBefore + (r.reversed ? r.end - coord : coord - r.start)
}

export interface CumBpSpan {
  lo: number
  hi: number
}

/** The inverse of `cumBpAtGenomicCoord` over a span: a reversed region maps
 * the span's low end to its high one. */
export function localSpanInEntry(
  { region, bpBefore }: RegionIndexEntry,
  { lo, hi }: CumBpSpan,
) {
  return region.reversed
    ? { start: region.end - (hi - bpBefore), end: region.end - (lo - bpBefore) }
    : {
        start: region.start + (lo - bpBefore),
        end: region.start + (hi - bpBefore),
      }
}

// The cumBp hull of a window's regions on one axis: what the fetch asked the
// adapter for, restated in the coordinate the geometry stage culls in. A
// reversed region maps its start above its end, so both ends feed both bounds.
// Empty regions give an inverted span that every comparison lands outside of.
export function regionsCumBpSpan(
  idx: BpRegionIndex,
  regions: Region[],
): CumBpSpan {
  let lo = Infinity
  let hi = -Infinity
  for (const r of regions) {
    for (const entry of findRegionEntries(idx, r.refName, r.start, r.end)) {
      const a = cumBpInEntry(entry, r.start)
      const b = cumBpInEntry(entry, r.end)
      lo = Math.min(lo, a, b)
      hi = Math.max(hi, a, b)
    }
  }
  return { lo, hi }
}
