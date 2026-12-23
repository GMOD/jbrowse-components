import { junctionEnds } from '@jbrowse/sv-core'

import { MIN_RIBBON_END_PX } from './shaders/chordStage.generated.ts'
import {
  chordControlPoint,
  chordTurn,
  neckHalfRadians,
  turnControlPoint,
  turnNearest,
} from './shaders/chordStage.js.generated.ts'

import type { ChordEnds, RibbonAngles } from './chordStage.ts'
import type { PathSink } from './pathSink.ts'
import type { Feature } from '@jbrowse/core/util'

// what rounding leaves on an end the floor widened
const ROUNDING_PX = 1e-6

/** One closed outline of a ribbon, and the turn its curve from `a2` to `m1` takes. */
export interface RibbonOutline extends RibbonAngles {
  outTurn: number
}

/**
 * The control points of an outline's two curves: out from `a2` to `m1`, and
 * home from `m2` to `a1` the way nearest the reverse of that, so the two bow to
 * one side of the centre.
 */
export function ribbonControlPoints(
  { a1, a2, m2, outTurn }: RibbonOutline,
  radius: number,
  bezierRadius: number,
) {
  return {
    out: turnControlPoint(a2, outTurn, radius, bezierRadius),
    back: turnControlPoint(
      m2,
      turnNearest(-outTurn, m2, a1),
      radius,
      bezierRadius,
    ),
  }
}

/**
 * The outlines a ribbon fills: its band, and for a twisted one its neck, the
 * untwisted sliver down its middle that keeps it drawn where its two curves
 * cross. The neck turns the way its band does: taken the short way, a
 * near-antipodal one's can bow round the other side of the centre. With both
 * ends at the floor the neck covers its band, so it is the one outline.
 */
export function ribbonOutlines(
  angles: RibbonAngles,
  radius: number,
): [RibbonOutline, RibbonOutline?] {
  const { a1, a2, m1, m2 } = angles
  const band = { ...angles, outTurn: chordTurn(a2, m1) }
  const ownTurn = a2 - a1
  const mateTurn = m2 - m1
  if (ownTurn < 0 === mateTurn < 0) {
    return [band]
  }
  const own = (a1 + a2) / 2
  const mate = (m1 + m2) / 2
  const half = Math.sign(ownTurn) * neckHalfRadians(ownTurn, mateTurn, radius)
  const neck = {
    a1: own - half,
    a2: own + half,
    m1: mate - half,
    m2: mate + half,
    outTurn: turnNearest(band.outTurn, own + half, mate - half),
  }
  const widerEndPx = Math.max(Math.abs(ownTurn), Math.abs(mateTurn)) * radius
  return widerEndPx < MIN_RIBBON_END_PX + ROUNDING_PX ? [neck] : [band, neck]
}

/**
 * Where a chord's two ends land: the record's own junction, and its mate's
 * where it names one, else the feature's own start and end, where a chord of
 * anything but a paired record degenerates to a point. A paired adapter's end
 * is the edge of its block that it keeps, as `junctionEnds` reads it.
 */
export function getEndpoint(feature: Feature): {
  ownPosition: number
  refName: string
  position: number
} {
  const ends = junctionEnds(feature)
  return ends
    ? {
        ownPosition: ends.own.pos,
        refName: ends.mate.refName,
        position: ends.mate.pos,
      }
    : {
        ownPosition: feature.get('start'),
        refName: feature.get('refName'),
        position: feature.get('end'),
      }
}

/**
 * The two ends unordered, so the two records of one pair, each naming the
 * other as its mate, key one chord.
 */
export function chordJunctionKey(
  ownRefName: string,
  ownPosition: number,
  farRefName: string,
  farPosition: number,
) {
  const own = `${ownRefName}:${ownPosition}`
  const far = `${farRefName}:${farPosition}`
  return own < far ? `${own}|${far}` : `${far}|${own}`
}

/** A chord's outline: from one end, bowing through the control point, to the other. */
export function traceChord(
  sink: PathSink,
  { startRadians, endRadians }: ChordEnds,
  radius: number,
  bezierRadius: number,
) {
  const [cx, cy] = chordControlPoint(
    startRadians,
    endRadians,
    radius,
    bezierRadius,
  )
  sink.moveTo(radius, startRadians)
  sink.quadTo(cx, cy, radius, endRadians)
}
