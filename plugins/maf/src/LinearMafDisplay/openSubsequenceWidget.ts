import { isSessionModelWithWidgets } from '@jbrowse/core/util'
import { basePaintedAt } from '@jbrowse/core/util/Base1DUtils'

import type { WidgetRegion } from '../MafSequenceWidget/stateModelFactory.ts'
import type { MafRow } from '../types.ts'
import type { PxToBpResult } from '@jbrowse/core/util/Base1DUtils'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

/**
 * The genomic span a drag selection covers, always ordered and inside the
 * region its left edge landed in. A reversed region runs bp leftward, and a
 * drag across a region boundary reads the right edge in another region's
 * coordinates; either inverts the span, and `processFeaturesToFasta` throws a
 * `RangeError` on a negative length.
 *
 * Uses `basePaintedAt`, not `coord0`: `coord0` names the base to the right of
 * the pixel on a reversed region, and this indexes per-base data.
 */
export function selectionRegion(left: PxToBpResult, right: PxToBpResult) {
  // Clamped into the left edge's region, which also covers an out-of-bounds
  // pixel.
  const clamp = (bp: number) =>
    Math.min(Math.max(bp, left.start), Math.max(left.start, left.end - 1))
  const a = clamp(basePaintedAt(left, left.offset))
  const b = clamp(
    right.index === left.index
      ? basePaintedAt(right, right.offset)
      : // Another region: clip to this one's far edge rather than mixing two
        // chromosomes' coordinates. Reversed, "far" is the region start.
        left.reversed
        ? left.start
        : left.end - 1,
  )
  return {
    refName: left.refName,
    start: Math.min(a, b),
    end: Math.max(a, b) + 1,
    assemblyName: left.assemblyName,
  }
}

/**
 * `regions` with a run of abutting ones as one region, so an insertion on a
 * seam is read once rather than at the edge of each.
 */
export function joinAbutting(regions: readonly WidgetRegion[]) {
  const joined: WidgetRegion[] = []
  for (const region of regions) {
    const last = joined.at(-1)
    if (
      last?.end === region.start &&
      last.refName === region.refName &&
      last.assemblyName === region.assemblyName
    ) {
      joined[joined.length - 1] = { ...last, end: region.end }
    } else {
      joined.push(region)
    }
  }
  return joined
}

export interface SubsequenceHost {
  adapterConfig: Record<string, unknown>
  resolvedByteLimit: () => number | undefined
}

/**
 * Open the MAF sequence widget over `regions`: the one a drag selection covers
 * (`selectionRegion`), or every region in the window.
 */
export function openSubsequenceWidget(
  session: IStateTreeNode,
  // The two things the widget takes off the display, so the track menu's
  // visible-region entry can pass its own model.
  model: SubsequenceHost,
  connectedViewId: string,
  regions: WidgetRegion[],
  samples: MafRow[],
) {
  if (!isSessionModelWithWidgets(session) || samples.length === 0) {
    return
  }
  session.openWidget('MafSequenceWidget', 'mafSequence', {
    adapterConfig: model.adapterConfig,
    // The display's own budget, captured because the widget has no display to
    // ask. Undefined means "measure nothing" to the worker, so a force-loaded
    // track's widget loads too.
    byteLimit: model.resolvedByteLimit(),
    samples,
    regions,
    connectedViewId,
  })
}
