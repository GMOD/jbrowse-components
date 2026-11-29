import { junctionEnds } from '@jbrowse/sv-core'

import {
  chordControlPoint,
  chordTurn,
  ribbonReturnTurn,
  turnControlPoint,
} from './shaders/chordStage.js.generated.ts'

import type { ChordEnds, RibbonAngles } from './chordStage.ts'
import type { PathSink } from './pathSink.ts'
import type { Feature } from '@jbrowse/core/util'

/**
 * The control points of a ribbon's two curves: out from `a2` to `m1` the
 * short way, and home from `m2` to `a1` the way nearest the reverse of that,
 * so the two bow to one side of the centre.
 */
export function ribbonControlPoints(
  { a1, a2, m1, m2 }: RibbonAngles,
  radius: number,
  bezierRadius: number,
) {
  const outTurn = chordTurn(a2, m1)
  return {
    out: turnControlPoint(a2, outTurn, radius, bezierRadius),
    back: turnControlPoint(
      m2,
      ribbonReturnTurn(outTurn, m2, a1),
      radius,
      bezierRadius,
    ),
  }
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
