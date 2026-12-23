import { sum } from '@jbrowse/core/util'
import { scaleBandHeights } from '@jbrowse/core/util/bandHeight'

import { drawnViews } from '../../JbApi/fitReport.ts'

import type { AbstractViewModel } from '@jbrowse/core/util'

/**
 * What a fit can leave a display at: enough to still read a track's name and
 * see that it drew.
 */
export const MIN_FIT_HEIGHT = 40

/** What `TrackHeightMixin` gives a display for the fit to read and write. */
export interface FitDisplay {
  height: number
  heightHeld: boolean
  unfittedHeight: number | undefined
  setFitHeight: (height: number | undefined) => void
}

/**
 * The displays the fit can size in the views on screen. A chord or a plugin
 * display outside `TrackHeightMixin` may have no height, or one that throws
 * before it is measured, so it stays unread and counts as part of the page.
 */
export function shownDisplays(views: readonly AbstractViewModel[]) {
  return views
    .filter(v => (v as { bodyMounted?: boolean }).bodyMounted !== false)
    .flatMap(drawnViews)
    .flatMap(
      v =>
        (v.ownTracks ?? []) as unknown as {
          minimized?: boolean
          activeDisplay?: Partial<FitDisplay>
        }[],
    )
    .flatMap(({ activeDisplay: d, minimized }) =>
      d?.setFitHeight && !minimized ? [d as FitDisplay] : [],
    )
}

/**
 * Hold the displays to `roomPx` in all, each giving in proportion to its height
 * above the floor, or let every one draw at its own height where they fit.
 */
export function fitDisplays(displays: readonly FitDisplay[], roomPx: number) {
  const own = displays.map(d => (d.heightHeld ? undefined : d.unfittedHeight))
  const fixedPx = sum(
    displays.map((d, i) => (own[i] === undefined ? d.height : 0)),
  )
  const heights = own.filter(h => h !== undefined)
  const excess = Math.ceil(sum(heights) + fixedPx - roomPx)
  const next = scaleBandHeights(heights, -Math.max(0, excess), MIN_FIT_HEIGHT)
  let i = 0
  for (const [n, display] of displays.entries()) {
    if (own[n] !== undefined) {
      display.setFitHeight(excess > 0 ? next[i] : undefined)
      i += 1
    }
  }
}
