import type { Lane } from './laneStack.ts'

/** `spansOf` of each piece of an interval inside a lane's read stretches */
export function readSpansOf(
  { read, spansOf }: Pick<Lane, 'read' | 'spansOf'>,
  refName: string,
  start: number,
  end: number,
) {
  return (read ?? [{ start, end }]).flatMap(stretch =>
    stretch.start < end && stretch.end > start
      ? spansOf(
          refName,
          Math.max(start, stretch.start),
          Math.min(end, stretch.end),
        )
      : [],
  )
}

/** the part of an interval inside a lane's read stretches, end to end */
export function withinRead(
  { read }: Pick<Lane, 'read'>,
  start: number,
  end: number,
) {
  const inside = (read ?? [{ start, end }]).filter(
    stretch => stretch.start < end && stretch.end > start,
  )
  return inside.length > 0
    ? {
        start: Math.max(start, inside[0]!.start),
        end: Math.min(end, inside.at(-1)!.end),
      }
    : undefined
}
