import { upperBound } from '@jbrowse/core/util/binarySearch'

import { laneGenome } from './copyLane.ts'

/** A stretch of one lane contig and the anchor stretch it aligns to */
export interface LanePiece {
  lane: { start: number; end: number; orientation: number }
  anchor: { refName: string; start: number; end: number }
}

/**
 * A gap in a lane's assembly: `n` N somewhere in `start` to `end` of its
 * contig, which leaves the anchor at one end of `anchor` and is on it again at
 * the other. `n` is often a placeholder, so nothing says how much sequence is
 * there or what it is.
 */
export interface AssemblyGap {
  assemblyName: string
  refName: string
  start: number
  end: number
  n: number
  anchor: { refName: string; start: number; end: number }
}

/**
 * For a lane, whether bp `a` to `b` of one of its contigs, either way round,
 * holds or touches a gap in its assembly. Each lane's gaps are sorted once, so
 * an answer is one search
 */
export function assemblyGapTest(gaps: readonly AssemblyGap[]) {
  const byGenome = Map.groupBy(gaps, gap => gap.assemblyName)
  return ({
    assemblyName,
    canon,
  }: {
    assemblyName: string
    canon: (refName: string) => string
  }) => {
    const own = byGenome.get(laneGenome(assemblyName)) ?? []
    const byRef = Map.groupBy(
      own.toSorted((a, b) => a.start - b.start),
      gap => canon(gap.refName),
    )
    const index = new Map(
      [...byRef].map(([refName, sorted]) => {
        let reach = Number.NEGATIVE_INFINITY
        return [
          refName,
          {
            starts: sorted.map(gap => gap.start),
            reach: sorted.map(gap => (reach = Math.max(reach, gap.end))),
          },
        ]
      }),
    )
    return (refName: string, a: number, b: number) => {
      const on = index.size > 0 ? index.get(canon(refName)) : undefined
      const upTo = on ? upperBound(on.starts, Math.max(a, b)) : 0
      return upTo > 0 && on!.reach[upTo - 1]! >= Math.min(a, b)
    }
  }
}

/** whether one of `gaps`, all on one lane contig, lies between two pieces of it */
export function partedBy(gaps: readonly AssemblyGap[]) {
  return (left: { end: number }, right: { start: number }) =>
    gaps.some(gap => gap.start >= left.end && gap.end <= right.start)
}

/**
 * The anchor bp between two pieces of one lane contig, read in the lane's
 * direction; undefined where they turn or change anchor refName, so the
 * anchor says nothing about the lane between them.
 */
function anchorGapBetween(left: LanePiece, right: LanePiece) {
  return left.lane.orientation !== right.lane.orientation ||
    left.anchor.refName !== right.anchor.refName
    ? undefined
    : left.lane.orientation < 0
      ? left.anchor.start - right.anchor.end
      : right.anchor.start - left.anchor.end
}

/**
 * Each gap a lane contig's pieces, sorted by lane start, leave after the
 * furthest-reaching piece so far, so a piece nested inside a longer one opens
 * nothing beyond it. `laneGap` is negative where the pieces overlap.
 */
export function forEachLaneGap<T extends LanePiece>(
  sorted: readonly T[],
  visit: (
    left: T,
    right: T,
    laneGap: number,
    anchorGap: number | undefined,
  ) => void,
) {
  let reach = sorted[0]
  if (!reach) {
    return
  }
  for (let i = 1; i < sorted.length; i++) {
    const right = sorted[i]!
    visit(
      reach,
      right,
      right.lane.start - reach.lane.end,
      anchorGapBetween(reach, right),
    )
    if (right.lane.end > reach.lane.end) {
      reach = right
    }
  }
}
