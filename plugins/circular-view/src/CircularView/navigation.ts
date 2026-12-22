import { polarToCartesian } from '@jbrowse/core/util'
import { wheelZoomAccum, zoomAccumToLog } from '@jbrowse/core/util/wheelZoom'

import { turnAt } from '../rings/warpRing.ts'

import type { ChordAxis, PolarScale } from './slices.ts'

const BUTTON_TURN_RADIANS = Math.PI / 6

const WHEEL_TURN_RADIANS_PER_PX = 0.003

const WHEEL_ZOOM_LOG_PER_PX = 0.001

/** The circle at one zoom: its radii, and where along it each base sits. */
export interface CircleLayout {
  radiusPx: number
  /** where the chords start, inside the rings */
  chordRadiusPx: number
  chordAxis: ChordAxis
  chordScale: PolarScale
}

/**
 * How far from the centre a zoom takes what is drawn `r` px from it. The ruler
 * stands a fixed number of px off the rim, the rings share out the band between
 * the rim and the chords, and only the chords' interior grows with the circle.
 */
function zoomedRadius(r: number, before: CircleLayout, after: CircleLayout) {
  if (r >= before.radiusPx) {
    return after.radiusPx + r - before.radiusPx
  }
  if (r > before.chordRadiusPx) {
    const depth =
      (before.radiusPx - r) / (before.radiusPx - before.chordRadiusPx)
    return after.radiusPx - depth * (after.radiusPx - after.chordRadiusPx)
  }
  return (r * after.chordRadiusPx) / before.chordRadiusPx
}

function startRadians(
  { cumBp, gaps }: { cumBp: number; gaps: number },
  { radiansPerBp, gapRadians }: PolarScale,
) {
  return cumBp * radiansPerBp + gaps * gapRadians
}

/**
 * How far round the circle a zoom moves the base drawn `turn` radians round it.
 * The gaps between slices keep their px, so they take less of a larger circle
 * and the bases spread into what they leave.
 */
function baseShift(turn: number, before: CircleLayout, after: CircleLayout) {
  const from = before.chordScale
  const to = after.chordScale
  const slice = before.chordAxis.slices.findLast(
    s => startRadians(s, from) <= turn,
  )
  if (!slice) {
    return 0
  }
  const { cumBp, widthBp } = slice
  const past = turn - startRadians(slice, from)
  const bp = Math.min(past / from.radiansPerBp, widthBp)
  const gap = past - bp * from.radiansPerBp
  // half a base short of the slice's end, where the next one's first base is
  const base = cumBp + Math.min(bp, widthBp - 0.5)
  // the zoom may elide other slices, so found again by its bases
  const zoomed = after.chordAxis.slices.findLast(s => s.cumBp <= base) ?? slice
  return (
    startRadians({ cumBp: cumBp + bp, gaps: zoomed.gaps }, to) +
    (from.gapRadians > 0 ? (gap * to.gapRadians) / from.gapRadians : gap) -
    turn
  )
}

/**
 * Where a zoom from `before` to `after` takes what is drawn at a point, both
 * offsets from the circle's centre. A ring or ruler follows its base round the
 * circle; so does a chord's foot, and the middle of the circle stays put.
 */
export function zoomedPoint(
  [x, y]: readonly [number, number],
  offsetRadians: number,
  before: CircleLayout,
  after: CircleLayout,
) {
  const r = Math.hypot(x, y)
  const share = Math.min(1, r / before.chordRadiusPx)
  const shift = baseShift(turnAt(x, y, offsetRadians), before, after)
  return polarToCartesian(
    zoomedRadius(r, before, after),
    Math.atan2(y, x) + shift * share,
  )
}

/**
 * What a zoom with no cursor holds still, as an offset from the circle's
 * centre: the rim, since a rotation then brings any chromosome past it. That is
 * the rim's top, or the part nearest the view's middle once a zoom to the
 * cursor has taken the view well to one side; with neither on screen, the
 * view's middle.
 */
export function zoomAnchor({
  circleCenterXY,
  radiusPx,
  width,
  height,
}: {
  circleCenterXY: readonly [number, number]
  radiusPx: number
  width: number
  height: number
}): readonly [number, number] {
  const [cx, cy] = circleCenterXY
  const middle = [width / 2 - cx, height / 2 - cy] as const
  const [mx, my] = middle
  const toRim = radiusPx / Math.hypot(mx, my)
  const nearest = [mx * toRim, my * toRim] as const
  const top = [0, -radiusPx] as const
  const toOneSide = Math.abs(mx) > radiusPx / 4
  return (
    (toOneSide ? [nearest, top] : [top, nearest]).find(
      ([dx, dy]) =>
        cx + dx >= 0 && cx + dx <= width && cy + dy >= 0 && cy + dy <= height,
    ) ?? middle
  )
}

/**
 * The radians a rotate button turns the circle: a twelfth of a turn, or less
 * where that would carry the rim more than half the view.
 */
export function buttonTurn(radiusPx: number, viewPx: number) {
  return Math.min(BUTTON_TURN_RADIANS, viewPx / 2 / radiusPx)
}

/**
 * The radians a sideways wheel turns the circle: the rim follows the wheel px
 * for px, slower on a circle small enough that it would spin.
 */
export function wheelTurn(deltaPx: number, radiusPx: number) {
  return deltaPx * Math.min(WHEEL_TURN_RADIANS_PER_PX, 1 / radiusPx)
}

/**
 * The change in log(bpPerPx) one wheel event asks for. A trackpad pinch arrives
 * as a ctrl+wheel of a few px an event, and takes the linear views' step.
 */
export function wheelZoomLog(deltaPx: number, pinch: boolean) {
  return pinch
    ? zoomAccumToLog(wheelZoomAccum(deltaPx, true))
    : deltaPx * WHEEL_ZOOM_LOG_PER_PX
}
