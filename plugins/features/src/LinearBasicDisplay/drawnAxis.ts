import { lowerBound, partitionPoint } from '@jbrowse/core/util/binarySearch'
import { mergeSpans } from '@jbrowse/core/util/mergeSpans'

import type { LayoutRegionData } from './layoutInputs.ts'

interface RegionBounds {
  regionStart: number
  regionEnd: number
}

// Maps genomic bp onto the drawn axis; `seams` are where the cut stretches
// land on it, ascending.
export interface DrawnAxis {
  (bp: number): number
  readonly seams: readonly number[]
}

/**
 * Genomic bp with the stretches between one run's regions cut out: the axis the
 * packer measures on. The view draws the regions side by side, so a
 * feature ending at one exon and another starting at the next sit together on
 * screen however much intron separates them, and packed on genomic bp they
 * share a row and read as one feature.
 *
 * A position inside a hidden stretch lands on its seam, and one past an end the
 * displayed region `stops` at lands on that end. Everywhere else distances stay
 * genomic, so one region, or regions that touch, pack exactly as on genomic bp.
 */
export function drawnAxis(
  regions: Iterable<RegionBounds>,
  stops: { low: boolean; high: boolean } = { low: false, high: false },
): DrawnAxis {
  const spans = mergeSpans(
    [...regions].map(r => [r.regionStart, r.regionEnd] as const),
  )
  const gaps: { start: number; end: number; hiddenBefore: number }[] = []
  let hidden = 0
  for (let i = 1; i < spans.length; i++) {
    const start = spans[i - 1]![1]
    const end = spans[i]![0]
    gaps.push({ start, end, hiddenBefore: hidden })
    hidden += end - start
  }
  const start = stops.low ? spans[0]![0] : Number.NEGATIVE_INFINITY
  const end = stops.high ? spans.at(-1)![1] : Number.POSITIVE_INFINITY
  const toDrawnBp = (genomicBp: number) => {
    const bp = Math.min(Math.max(genomicBp, start), end)
    if (gaps.length === 0) {
      return bp
    }
    const gap =
      gaps[partitionPoint(0, gaps.length, i => gaps[i]!.start < bp) - 1]
    return gap
      ? bp - gap.hiddenBefore - (Math.min(bp, gap.end) - gap.start)
      : bp
  }
  return Object.assign(toDrawnBp, {
    seams: gaps.map(gap => gap.start - gap.hiddenBefore),
  })
}

// How many seams lie strictly before `drawnBp`.
function seamsBefore(seams: readonly number[], drawnBp: number) {
  return lowerBound(seams, drawnBp)
}

// The last seam at or before `drawnBp`, -Infinity when none is.
export function seamAtOrBefore({ seams }: DrawnAxis, drawnBp: number) {
  const i = seamsBefore(seams, drawnBp)
  return seams[i] === drawnBp
    ? drawnBp
    : (seams[i - 1] ?? Number.NEGATIVE_INFINITY)
}

// The first seam at or after `drawnBp`, Infinity when none is.
export function seamAtOrAfter({ seams }: DrawnAxis, drawnBp: number) {
  return seams[seamsBefore(seams, drawnBp)] ?? Number.POSITIVE_INFINITY
}

/**
 * Displayed regions side by side on one ref, each further along it than the
 * last and drawn where the last ends, which one `drawnAxis` measures.
 */
export interface Run {
  regions: [number, LayoutRegionData][]
  regionKey: string
  reversed: boolean
  toDrawnBp: DrawnAxis
  // Its outer edges on that axis.
  lowBp: number
  highBp: number
  // The bp the view draws left of it.
  drawnFromBp: number
}

// Not across a region that is missing, nor from a slice that stops short: the
// view still draws that stretch.
function continues(prev: LayoutRegionData, next: LayoutRegionData) {
  return (
    prev.regionKey === next.regionKey &&
    prev.reversed === next.reversed &&
    next.drawnFromBp === prev.drawnFromBp + prev.regionEnd - prev.regionStart &&
    (next.reversed
      ? next.regionEnd <= prev.regionStart
      : next.regionStart >= prev.regionEnd)
  )
}

function runOf(regions: [number, LayoutRegionData][]): Run {
  const data = regions.map(([, d]) => d)
  const { regionKey, reversed, drawnFromBp, atLeftEnd } = data[0]!
  const { atRightEnd } = data.at(-1)!
  const toDrawnBp = drawnAxis(
    data,
    reversed
      ? { low: atRightEnd, high: atLeftEnd }
      : { low: atLeftEnd, high: atRightEnd },
  )
  return {
    regions,
    regionKey,
    reversed,
    toDrawnBp,
    lowBp: toDrawnBp(Math.min(...data.map(d => d.regionStart))),
    highBp: toDrawnBp(Math.max(...data.map(d => d.regionEnd))),
    drawnFromBp,
  }
}

/** From `run`'s right-hand edge on screen to the first feature `next` draws. */
export function clearPastEndBp(run: Run, next: Run) {
  let leadBp = Number.POSITIVE_INFINITY
  for (const [, { flatbushItems }] of next.regions) {
    for (const { startBp, endBp } of flatbushItems) {
      leadBp = Math.min(
        leadBp,
        next.reversed
          ? next.highBp - next.toDrawnBp(endBp)
          : next.toDrawnBp(startBp) - next.lowBp,
      )
    }
  }
  return next.drawnFromBp + leadBp - (run.drawnFromBp + run.highBp - run.lowBp)
}

/** The runs of the view that hold a feature, left to right. */
export function drawnRuns(
  rpcDataMap: ReadonlyMap<number, LayoutRegionData>,
): Run[] {
  const groups: [number, LayoutRegionData][][] = []
  for (const entry of [...rpcDataMap].sort(([a], [b]) => a - b)) {
    const group = groups.at(-1)
    if (group && continues(group.at(-1)![1], entry[1])) {
      group.push(entry)
    } else {
      groups.push([entry])
    }
  }
  return groups
    .filter(group => group.some(([, d]) => d.flatbushItems.length > 0))
    .map(runOf)
}
