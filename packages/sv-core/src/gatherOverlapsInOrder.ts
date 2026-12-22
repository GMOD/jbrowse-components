import { gatherOverlaps } from '@jbrowse/core/util'

import type { BasicFeature } from '@jbrowse/core/util'

/**
 * `gatherOverlaps` with no padding and in the order given: each merged region
 * sits where the first of its members does and is that member, widened, so a
 * list that visits a contig, leaves it and comes back keeps its route, and a
 * window keeps the turn it was first visited with.
 */
export function gatherOverlapsInOrder<T extends BasicFeature>(regions: T[]) {
  return gatherOverlaps(regions, 0)
    .map(({ refName, start, end }) => ({
      start,
      end,
      firstVisit: regions.findIndex(
        r => r.refName === refName && r.start >= start && r.end <= end,
      ),
    }))
    .sort((a, b) => a.firstVisit - b.firstVisit)
    .map(({ start, end, firstVisit }) => ({
      ...regions[firstVisit]!,
      start,
      end,
    }))
}
