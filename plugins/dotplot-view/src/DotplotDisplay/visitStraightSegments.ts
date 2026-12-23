import { CIGAR_M, visitCigarPairedIndelSegments } from '@jbrowse/cigar-utils'

/** How far, in px, a run's joint may sit off the one line the run draws as. */
export const MAX_JOINT_OFF_LINE_PX = 1 / 8

/**
 * How long, in px, a run may be and still take another segment. Zoomed in on
 * the middle of a line whose ends are tens of millions of px away, the float32
 * they draw in rounds the line's own width to nothing.
 */
export const MAX_RUN_PX = 2 ** 16

/**
 * `visitCigarPairedIndelSegments`, with the match segments it closes about
 * every pixel joined into the longest straight lines that pass within
 * `MAX_JOINT_OFF_LINE_PX` of every joint they swallow. Each segment draws as a
 * round-capped stroke, so a chain of short ones overlaps itself all along and
 * a translucent line blends darker than one stroke of its color.
 *
 * Each swallowed joint narrows the directions the run may still end in, so the
 * bound holds for every joint however long the run gets. A rendered indel, an
 * unaligned stretch or `MAX_RUN_PX` ends the run. The joining is judged in px at
 * these bpPerPx, so geometry built from it is good for that zoom.
 */
export function visitStraightSegments(
  cigar: ArrayLike<number>,
  startBp1: number,
  startBp2: number,
  bpPerPx0: number,
  bpPerPx1: number,
  rev1: number,
  rev2: number,
  callback: (
    op: number,
    segBp1Start: number,
    segBp1End: number,
    segBp2Start: number,
    segBp2End: number,
  ) => void,
) {
  let runOpen = false
  let bp1Start = 0
  let bp1End = 0
  let bp2Start = 0
  let bp2End = 0
  // The walk moves one way along each axis, so a direction is an angle in one
  // quadrant whichever way that is.
  let minAngle = 0
  let maxAngle = 0

  const closeRun = () => {
    if (runOpen) {
      callback(CIGAR_M, bp1Start, bp1End, bp2Start, bp2End)
      runOpen = false
    }
  }

  // Whether the run's one line can go on to this point, its current end
  // becoming a joint the line has to pass close to.
  const reaches = (bp1: number, bp2: number) => {
    const dx = Math.abs(bp1End - bp1Start) / bpPerPx0
    const dy = Math.abs(bp2End - bp2Start) / bpPerPx1
    const length = Math.hypot(dx, dy)
    const joint = Math.atan2(dy, dx)
    const slack = Math.asin(Math.min(1, MAX_JOINT_OFF_LINE_PX / length))
    minAngle = Math.max(minAngle, joint - slack)
    maxAngle = Math.min(maxAngle, joint + slack)
    const angle = Math.atan2(
      Math.abs(bp2 - bp2Start) / bpPerPx1,
      Math.abs(bp1 - bp1Start) / bpPerPx0,
    )
    return length < MAX_RUN_PX && angle >= minAngle && angle <= maxAngle
  }

  visitCigarPairedIndelSegments(
    cigar,
    startBp1,
    startBp2,
    bpPerPx0,
    bpPerPx1,
    rev1,
    rev2,
    (op, seg1Start, seg1End, seg2Start, seg2End) => {
      if (op !== CIGAR_M) {
        closeRun()
        callback(op, seg1Start, seg1End, seg2Start, seg2End)
      } else {
        if (!runOpen || !reaches(seg1End, seg2End)) {
          closeRun()
          runOpen = true
          bp1Start = seg1Start
          bp2Start = seg2Start
          minAngle = 0
          maxAngle = Math.PI / 2
        }
        bp1End = seg1End
        bp2End = seg2End
      }
    },
  )
  closeRun()
}
