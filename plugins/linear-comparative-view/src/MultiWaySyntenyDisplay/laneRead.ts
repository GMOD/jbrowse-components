import type { Lane } from './laneStack.ts'

/** what of a lane says which stretches of its contigs were read */
export type LaneRead = Pick<Lane, 'read'> &
  Partial<Pick<Lane, 'beside' | 'canon'>>

/** the stretches read of one of a lane's contigs, where its records state them */
function readOf(
  { read, beside, canon = name => name }: LaneRead,
  refName: string,
) {
  const name = canon(refName)
  const other = beside?.find(b => canon(b.frame.refName) === name)
  return other ? other.read : read
}

/** `spansOf` of each piece of an interval inside a lane's read stretches */
export function readSpansOf(
  lane: LaneRead & Pick<Lane, 'spansOf'>,
  refName: string,
  start: number,
  end: number,
) {
  return (readOf(lane, refName) ?? [{ start, end }]).flatMap(stretch =>
    stretch.start < end && stretch.end > start
      ? lane.spansOf(
          refName,
          Math.max(start, stretch.start),
          Math.min(end, stretch.end),
        )
      : [],
  )
}

/** the part of an interval inside a lane's read stretches, end to end */
export function withinRead(
  lane: LaneRead,
  refName: string,
  start: number,
  end: number,
) {
  const inside = (readOf(lane, refName) ?? [{ start, end }]).filter(
    stretch => stretch.start < end && stretch.end > start,
  )
  return inside.length > 0
    ? {
        start: Math.max(start, inside[0]!.start),
        end: Math.min(end, inside.at(-1)!.end),
      }
    : undefined
}
