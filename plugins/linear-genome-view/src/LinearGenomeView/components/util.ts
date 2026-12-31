import { clamp } from '@jbrowse/core/util'
import { basePaintedAt, pxToBp } from '@jbrowse/core/util/Base1DUtils'

import type { Assembly, Cytoband } from '@jbrowse/core/assemblyManager/assembly'
import type { ViewLayout } from '@jbrowse/core/util/Base1DUtils'

export { getHighlightColor, highlightKey } from '@jbrowse/core/util/highlights'

export const scalebarRefLabelProps = { 'data-scalebar-ref-label': '' }

export function isOnScalebarRefLabel(target: EventTarget | null) {
  return (
    target instanceof Element && !!target.closest('[data-scalebar-ref-label]')
  )
}

export const elidedBlockStyles = {
  backgroundColor: '#999',
  backgroundImage:
    'repeating-linear-gradient(90deg, transparent, transparent 1px, rgba(255,255,255,.5) 1px, rgba(255,255,255,.5) 3px)',
} as const

export function cytobandsFor(assembly: Assembly | undefined, refName: string) {
  return assembly?.cytobandsByRefName.get(refName) ?? []
}

export function cytobandAt(bands: readonly Cytoband[], coord0: number) {
  return bands.find(b => coord0 >= b.start && coord0 < b.end)
}

/**
 * clamped: a press on the chromosome-name gutter would extrapolate before the
 * genome. `offset` reaches the last region's end, so a drag can select it, while
 * `coord` and `coord0` stay on a base that exists
 */
export function overviewPxToBp(
  overview: ViewLayout,
  px: number,
  cytobandOffset: number,
) {
  const at = pxToBp(overview, clamp(px - cytobandOffset, 0, overview.width))
  const coord0 = clamp(basePaintedAt(at, at.offset), at.start, at.end - 1)
  return { ...at, coord0, coord: coord0 + 1, oob: false }
}

export function overviewHoverAt(
  overview: ViewLayout,
  px: number,
  cytobandOffset: number,
  bandsFor: (assemblyName: string, refName: string) => readonly Cytoband[],
) {
  const bp = overviewPxToBp(overview, px, cytobandOffset)
  return {
    bp,
    cytoband: cytobandAt(bandsFor(bp.assemblyName, bp.refName), bp.coord0),
  }
}

const MIN_DRAG_DISTANCE = 30

export function shouldSwapTracks(
  lastSwapY: number | undefined,
  currentY: number,
  movingDown: boolean,
) {
  return (
    lastSwapY === undefined ||
    (movingDown && currentY > lastSwapY + MIN_DRAG_DISTANCE) ||
    (!movingDown && currentY < lastSwapY - MIN_DRAG_DISTANCE)
  )
}
