import { MIN_INDEL_PX } from '@jbrowse/cigar-utils'
import { syntenyPanBufferPx } from '@jbrowse/synteny-core'

import {
  sBlendDeriv,
  yCurveDeriv,
} from '../LinearSyntenyDisplay/shaders/syntenyTypes.js.generated.ts'

import type { CumBpSpan } from '@jbrowse/synteny-core'

// The band a fetch draws into, as far as the merge needs it. `heightPx` is an
// upper bound on the band's height until the next fetch: the display keys its
// fetch on a power-of-two bucket and sends the bucket's top. The curve stays
// out, since a gap merges only where it draws under a pixel with either edge
// shape, so toggling the curve keeps the held geometry.
export interface SyntenyBandShape {
  heightPx: number
}

export function bandHeightBucket(height: number) {
  return 2 ** Math.ceil(Math.log2(Math.max(height, 1)))
}

// How far, in px, a row can pan each way before its fetch key rolls over.
export interface PanRoom {
  left: number
  right: number
}

export interface TileMerge extends SyntenyBandShape {
  room0: PanRoom
  room1: PanRoom
}

// `syntenyFetchRegions` snaps each window edge to a pan-buffer grid, so an
// edge the snap placed moves once the view comes within a buffer of it. An
// edge clamped to a displayed region's boundary does not move however far the
// view pans toward it, so that side has no bound here.
export function panRoomPx({
  window,
  displayedRegions,
  viewOff,
  viewWidth,
  bpPerPx,
}: {
  window: CumBpSpan
  displayedRegions: { start: number; end: number }[]
  viewOff: number
  viewWidth: number
  bpPerPx: number
}): PanRoom {
  const boundaries = new Set([0])
  let cumBp = 0
  for (const r of displayedRegions) {
    cumBp += r.end - r.start
    boundaries.add(cumBp)
  }
  const bufferPx = syntenyPanBufferPx(viewWidth)
  return {
    left: boundaries.has(window.lo)
      ? Infinity
      : Math.max(0, viewOff - window.lo / bpPerPx - bufferPx),
    right: boundaries.has(window.hi)
      ? Infinity
      : Math.max(0, window.hi / bpPerPx - viewOff - viewWidth - bufferPx),
  }
}

// dx/dy of a curved edge, per unit of travel over height, where its X-blend is
// `u` of the way along: zero at either end, where a curve leaves its row
// upright, and 2 at the middle.
function curveSlopeAt(u: number) {
  const t = 0.5 - Math.sin(Math.asin(1 - 2 * Math.min(u, 0.5)) / 3)
  return sBlendDeriv(t) / yCurveDeriv(t)
}

// The least |dx/dy| an edge from top-row X `x0` to bottom-row X `x1` (screen px
// at fetch time) can have anywhere the frame can show it, at any pan the fetch
// key allows, drawn straight or curved. A straight edge has one slope, its
// travel over the band height. A curved one stands upright where it leaves a
// row, so it is bounded only while both ends stay off screen, on opposite
// sides, at every such pan.
function edgeSlopeFloor(
  x0: number,
  x1: number,
  { room0, room1, heightPx }: TileMerge,
  viewWidth: number,
) {
  const topLeads = x0 - room0.right - (x1 + room1.left)
  const bottomLeads = x1 - room1.right - (x0 + room0.left)
  const travel = Math.max(0, topLeads, bottomLeads)
  const offScreen =
    topLeads > 0
      ? Math.min(x0 - room0.right - viewWidth, -(x1 + room1.left))
      : Math.min(x1 - room1.right - viewWidth, -(x0 + room0.left))
  const straight = travel / heightPx
  return offScreen > 0
    ? straight * Math.min(1, curveSlopeAt(offScreen / travel))
    : 0
}

// Whether the gap between one match tile's far edge (a0 on the top row, a1 on
// the bottom) and the next tile's near edge (b0, b1) draws thinner than MIN_INDEL_PX wherever it can be seen. Its
// horizontal width at any height lies between its widths on the two rows, and
// an edge sloping at s foreshortens that by sqrt(1 + s²). The walk already
// drops an indel under MIN_INDEL_PX on its own axis; this applies the same
// floor to the gap as the band draws it, which shear can make far thinner.
export function subPixelGapTest(m: TileMerge, viewWidth: number) {
  return (a0: number, a1: number, b0: number, b1: number) => {
    const width = Math.max(Math.abs(b0 - a0), Math.abs(b1 - a1))
    const slope = Math.min(
      edgeSlopeFloor(a0, a1, m, viewWidth),
      edgeSlopeFloor(b0, b1, m, viewWidth),
    )
    return width / Math.sqrt(1 + slope * slope) < MIN_INDEL_PX
  }
}
