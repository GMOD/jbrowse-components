import { bpOffsetInRegion, bpToLinearBp } from '@jbrowse/core/util/Base1DUtils'

import type { AnchorCoord } from './laneDecision.ts'
import type { LaneSegment, Span } from './layoutMultiWay.ts'
import type { ViewLayout } from '@jbrowse/core/util/Base1DUtils'

/**
 * A linear genome view, or a static layout of the anchor's regions. A view
 * places at whole px, as its own `bpToPx` does; `wholePx: false` keeps the
 * fraction, which a table of positions wants
 */
export interface AnchorLayout extends Pick<
  ViewLayout,
  'displayedRegions' | 'bpPerPx' | 'offsetPx'
> {
  wholePx?: boolean
}

function layoutPx(view: AnchorLayout, bp: number) {
  const px = bp / view.bpPerPx
  return view.wholePx === false ? px : Math.round(px)
}

/** px of a coord before the scroll offset; undefined off the displayed regions */
export function anchorPx(
  view: AnchorLayout,
  refName: string,
  coord: number,
  displayedRegionIndex?: number,
) {
  const bp = bpToLinearBp({
    refName,
    coord,
    displayedRegions: view.displayedRegions,
    displayedRegionIndex,
  })
  return bp === undefined ? undefined : layoutPx(view, bp)
}

/** whether the displayed region holding a coord is drawn right to left */
export function anchorReversedAt(
  displayedRegions: AnchorLayout['displayedRegions'],
  { refName, coord }: AnchorCoord,
) {
  return !!displayedRegions.find(
    r => r.refName === refName && coord >= r.start && coord <= r.end,
  )?.reversed
}

interface AxisPlacement {
  /** the clipped interval */
  start: number
  end: number
  /**
   * view px of the clipped ends before the scroll offset, in the interval's
   * own order
   */
  x1: number
  x2: number
  centre: AnchorCoord
  /** the piece holding `centre` is drawn right to left */
  turned: boolean
}

interface AxisPiece extends LaneSegment {
  /** its region is drawn right to left, which px rounded to one cannot say */
  reversed: boolean
}

/**
 * One piece per displayed region the interval meets, so it opens a gap at the
 * seam between two regions of one refName rather than bridging it, each in px
 * relative to `originPx` in the interval's own order. A region the interval
 * only touches takes none, unless the interval has no length itself.
 */
export function axisSegments(
  view: AnchorLayout,
  refName: string,
  start: number,
  end: number,
  originPx = view.offsetPx,
): LaneSegment[] {
  return axisPieces(view, refName, start, end, originPx).map(
    ({ start, end, px }) => ({ start, end, px }),
  )
}

function axisPieces(
  view: AnchorLayout,
  refName: string,
  start: number,
  end: number,
  originPx: number,
): AxisPiece[] {
  const out: AxisPiece[] = []
  let before = 0
  for (const region of view.displayedRegions) {
    const s = Math.max(start, region.start)
    const e = Math.min(end, region.end)
    if (region.refName === refName && (s < e || (start === end && s === e))) {
      const px = (bp: number) =>
        layoutPx(view, before + bpOffsetInRegion(region, bp)) - originPx
      out.push({
        start: s,
        end: e,
        px: [px(s), px(e)],
        reversed: !!region.reversed,
      })
    }
    before += region.end - region.start
  }
  return out
}

/**
 * An ascending interval cut to the displayed regions, from the piece holding
 * its lowest displayed base to the one holding its highest
 */
export function axisPlacement(
  view: AnchorLayout,
  refName: string,
  start: number,
  end: number,
): AxisPlacement | undefined {
  const pieces = axisPieces(view, refName, start, end, 0)
  if (!pieces.length) {
    return undefined
  }
  const from = pieces.reduce((a, b) => (b.start < a.start ? b : a))
  const to = pieces.reduce((a, b) => (b.end > a.end ? b : a))
  const longest = pieces.reduce((a, b) =>
    b.end - b.start > a.end - a.start ? b : a,
  )
  return {
    start: from.start,
    end: to.end,
    x1: from.px[0],
    x2: to.px[1],
    centre: { refName, coord: (longest.start + longest.end) / 2 },
    turned: longest.reversed,
  }
}

/** px relative to `originPx`, as a lane's `spanOf` answers */
export function axisSpan(
  view: AnchorLayout,
  refName: string,
  start: number,
  end: number,
  originPx = view.offsetPx,
): Span | undefined {
  const placement = axisPlacement(view, refName, start, end)
  return placement && [placement.x1 - originPx, placement.x2 - originPx]
}

export function displayedRegionSpans(
  view: AnchorLayout,
  originPx = view.offsetPx,
): Span[] {
  let bp = 0
  return view.displayedRegions.map(({ start, end, reversed }) => {
    const left = layoutPx(view, bp) - originPx
    bp += end - start
    const right = layoutPx(view, bp) - originPx
    return reversed ? [right, left] : [left, right]
  })
}

/**
 * px relative to `originPx` of every `step` bp of the displayed regions that
 * lands in `[lo, hi]`, so a pan, which moves the view and not the origin,
 * keeps the answer
 */
export function axisTickXs(
  view: AnchorLayout,
  step: number,
  [lo, hi]: Span,
  originPx = view.offsetPx,
) {
  const { bpPerPx, displayedRegions } = view
  const xs: number[] = []
  let before = 0
  displayedRegions.forEach(({ refName, start, end, reversed }, index) => {
    const left = before / bpPerPx - originPx
    before += end - start
    const bpAt = (px: number) =>
      reversed ? end - (px - left) * bpPerPx : start + (px - left) * bpPerPx
    const from = Math.max(start, Math.min(bpAt(lo), bpAt(hi)))
    const to = Math.min(end, Math.max(bpAt(lo), bpAt(hi)))
    for (let bp = Math.ceil(from / step) * step; bp < to; bp += step) {
      const px = anchorPx(view, refName, bp, index)
      if (px !== undefined) {
        xs.push(px - originPx)
      }
    }
  })
  return xs
}
