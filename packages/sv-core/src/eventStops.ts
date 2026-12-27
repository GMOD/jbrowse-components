import { junctionKeys } from './junctionKeys.ts'
import { mergeStopsWithin } from './navToMultiLevelBreak.ts'

import type { Junction } from './walkBreakendChain.ts'

/**
 * A rearrangement event as its caller grouped it: the value of the record's
 * `EVENT`, and every junction carrying that value.
 */
export interface SvEvent {
  label: string
  junctions: Junction[]
}

/**
 * One junction per mate pair. A BND callset writes each junction twice, once
 * from either end, and GRIDSS gives the two records one `EVENT`: counting
 * records would make every breakpoint there a two-member event.
 */
export function distinctJunctions(junctions: Junction[]) {
  const keys = junctionKeys(
    junctions.map(j => ({
      name: j.id,
      mateId: j.mateId,
      own: { refName: j.refName, pos: j.pos },
      mate: { refName: j.mateRefName, pos: j.matePos },
    })),
    ({ own, mate }) =>
      [`${own.refName}:${own.pos}`, `${mate.refName}:${mate.pos}`]
        .sort()
        .join('|'),
  )
  return [...new Map(junctions.map((j, i) => [keys[i], j])).values()]
}

/**
 * The loci an event visits, one per split-view panel, in `refNameOrder`.
 *
 * Ends within `mergeWithinBp` of each other share a panel, centred between
 * them.
 */
export function eventStops(
  junctions: Junction[],
  mergeWithinBp: number,
  refNameOrder: string[],
) {
  const rank = new Map(refNameOrder.map((refName, i) => [refName, i]))
  const ends = distinctJunctions(junctions)
    .flatMap(j => [
      { refName: j.refName, pos: j.pos },
      { refName: j.mateRefName, pos: j.matePos },
    ])
    .sort(
      (a, b) =>
        (rank.get(a.refName) ?? Infinity) - (rank.get(b.refName) ?? Infinity) ||
        a.refName.localeCompare(b.refName) ||
        a.pos - b.pos,
    )
  return mergeStopsWithin(ends, mergeWithinBp)
}
