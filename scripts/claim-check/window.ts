import { LEAST_SHARE } from './thresholds.ts'

import type { Feature } from '../../packages/core/src/util/simpleFeature.ts'
import type { ClaimRegion } from './claim.ts'

/**
 * How one feature sits against the window. One that crosses an edge speaks for
 * the window where they overlap by most of the shorter of the two: a run of
 * constant signal spanning the window does, and so does a bin whose last bases
 * run past it, while a 50 kb record touching it by a base does not.
 */
export function windowFit(feature: Feature, region: ClaimRegion) {
  const names = region.refNames?.length ? region.refNames : [region.refName]
  const start = feature.get('start')
  const end = feature.get('end')
  const shared = Math.min(end, region.end) - Math.max(start, region.start)
  // an insertion between two bases is 0 long, and in the window or not
  const touches = shared > 0 || (shared === 0 && start === end)
  const shorter = Math.min(end - start, region.end - region.start)
  return !names.includes(feature.get('refName')) || !touches
    ? 'outside'
    : shared >= LEAST_SHARE * shorter
      ? 'within'
      : 'edge'
}

/** The window's bases a feature covers, half-open, an insertion counting as one. */
function clipped(feature: Feature, region: ClaimRegion): [number, number] {
  const from = Math.max(feature.get('start'), region.start)
  return [from, Math.max(from + 1, Math.min(feature.get('end'), region.end))]
}

export function basesIn(feature: Feature, region: ClaimRegion) {
  const [start, end] = clipped(feature, region)
  return end - start
}

/** Half-open, sorted and apart from each other. */
export type Places = readonly (readonly [number, number])[]

/** The stretches of the window `features` cover, those that touch made one. */
export function placesOf(
  features: readonly Feature[],
  region: ClaimRegion,
): Places {
  const out: [number, number][] = []
  for (const [start, end] of features
    .map(f => clipped(f, region))
    .toSorted((a, b) => a[0] - b[0])) {
    const last = out.at(-1)
    if (last && start <= last[1]) {
      last[1] = Math.max(last[1], end)
    } else {
      out.push([start, end])
    }
  }
  return out
}

export function basesOf(places: Places) {
  return places.reduce((sum, [start, end]) => sum + end - start, 0)
}

/** How many bases both cover. */
export function basesShared(a: Places, b: Places) {
  let shared = 0
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    const [aStart, aEnd] = a[i]!
    const [bStart, bEnd] = b[j]!
    shared += Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart))
    if (aEnd < bEnd) {
      i++
    } else {
      j++
    }
  }
  return shared
}
