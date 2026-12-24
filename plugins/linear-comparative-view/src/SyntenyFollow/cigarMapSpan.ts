import { lowerBound } from '@jbrowse/core/util/binarySearch'

import type { FeatPos } from '../LinearSyntenyDisplay/model.ts'
import type { SyntenyCigarMapResult } from '../LinearSyntenyRPC/SyntenyGetCigarMap.ts'
import type { ResolvedSpan } from '../LinearSyntenyRPC/resolveAlignmentSpan.ts'
import type { FollowWindow } from './followAnchorWindow.ts'

/**
 * One axis's offset at a point on the other, interpolated. Where `from` first
 * reaches `x`, the half-open rule `findPosInCigar` uses: an insertion exactly at
 * `x` is not consumed.
 */
function readAt(from: Uint32Array, into: Uint32Array, x: number) {
  const n = from.length
  const lo = lowerBound(from, x)
  if (lo === 0) {
    return into[0]!
  }
  if (lo === n) {
    return into[n - 1]!
  }
  const a = from[lo - 1]!
  const b = from[lo]!
  // equal only across a run the other axis crossed alone, where every point
  // between them is the same answer
  return b > a
    ? into[lo - 1]! + ((x - a) / (b - a)) * (into[lo]! - into[lo - 1]!)
    : into[lo]!
}

/**
 * The CIGAR map where it was built off this block, which a map answered under
 * another tier or orientation was not.
 */
export function mapOfBlock(
  feat: FeatPos,
  map: SyntenyCigarMapResult | undefined,
) {
  const { mate } = feat
  return map?.start === feat.start &&
    map.end === feat.end &&
    map.mateStart === mate.start &&
    map.mateEnd === mate.end &&
    map.strand === feat.strand &&
    map.featOffsets.length > 1
    ? map
    : undefined
}

/**
 * The window mapped through its block's own CIGAR map (`mapOfBlock`), within
 * `toleranceBp` of the walk the settle would do. It keeps
 * `resolveAlignmentSpan`'s conventions, checked against it in
 * `cigarMapSpan.test.ts`. `undefined` when the window lies inside a gap, which
 * aligns to one base: that is the block's answer, and nothing coarser has a
 * better one. Fractional bp, like the rest of the frame pass.
 */
export function cigarMapSpan({
  feat,
  map,
  window,
  toMate,
}: {
  feat: FeatPos
  map: SyntenyCigarMapResult
  window: FollowWindow
  toMate: boolean
}): ResolvedSpan | undefined {
  const { mate } = feat
  const { featOffsets, mateOffsets } = map
  const clamp = (x: number, lo: number, hi: number) =>
    Math.min(Math.max(x, lo), hi)
  const flipped = feat.strand === -1

  let refName: string
  let a: number
  let b: number
  if (toMate) {
    const lo = clamp(window.start, feat.start, feat.end)
    const hi = clamp(window.end, feat.start, feat.end)
    const mLo = readAt(featOffsets, mateOffsets, lo - feat.start)
    const mHi = readAt(featOffsets, mateOffsets, hi - feat.start)
    refName = mate.refName
    a = flipped ? mate.end - mLo : mate.start + mLo
    b = flipped ? mate.end - mHi : mate.start + mHi
  } else {
    const lo = clamp(window.start, mate.start, mate.end)
    const hi = clamp(window.end, mate.start, mate.end)
    // the mate axis is stored genomically and walked from whichever end the
    // alignment starts at, so a reverse block's window arrives swapped
    const offset = (x: number) => (flipped ? mate.end - x : x - mate.start)
    const oLo = Math.min(offset(lo), offset(hi))
    const oHi = Math.max(offset(lo), offset(hi))
    refName = feat.refName
    a = feat.start + readAt(mateOffsets, featOffsets, oLo)
    b = feat.start + readAt(mateOffsets, featOffsets, oHi)
  }

  const start = Math.min(a, b)
  const end = Math.max(a, b)
  return end > start ? { refName, start, end } : undefined
}
