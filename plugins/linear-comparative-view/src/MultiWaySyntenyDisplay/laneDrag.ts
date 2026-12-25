import { sameStrings } from '@jbrowse/core/util/sameStrings'
import { mergeDomain, moveSectionTo } from '@jbrowse/display-kit/groupByMenu'

import { laneFieldNaming, laneGenome } from './copyLane.ts'

import type { Lane } from './laneStack.ts'

export const DRAG_SLOP_PX = 3

export function dropRowAt(lanes: Lane[], y: number) {
  const row = lanes.findIndex(lane => y >= lane.bandStart && y < lane.bandEnd)
  return row < 0 ? undefined : row
}

/**
 * The row of the stack `order`, the anchor's included, that `name` dropped on
 * `row` takes. A lane dropped on the anchor's band lands beside it on its own
 * side, so only a drag of the anchor itself moves the anchor.
 */
export function dropTargetRow(
  order: readonly string[],
  name: string,
  row: number | undefined,
  anchor: string,
) {
  const anchorRow = order.indexOf(anchor)
  return row !== anchorRow || name === anchor
    ? row
    : order.indexOf(name) < anchorRow
      ? anchorRow - 1
      : anchorRow + 1
}

/**
 * `order` with `name` dropped on `row`; undefined for a drop that moves
 * nothing, since writing the order would pin every lane.
 */
export function laneOrderAfterDrop(
  order: string[],
  name: string,
  row: number | undefined,
  anchor: string,
) {
  const to = dropTargetRow(order, name, row, anchor)
  const moved = to === undefined ? order : moveSectionTo(order, name, to)
  return sameStrings(moved, order) ? undefined : moved
}

/**
 * The `rows.sort` a drop writes: the moved order, the anchor named only where
 * it stacks below a lane. A name an earlier sort had for it goes, or a lane not
 * drawn could land above it and read as another anchor's sort. A name written
 * under another `rows.field` gives way to the lanes its genome moved as, or it
 * would place them ahead of the drop, and a genome's own entry follows them,
 * for its copies in another window.
 */
export function sortAfterDrop(
  domain: readonly string[],
  moved: readonly string[],
  anchor: string,
  keyOf: (name: string) => string,
) {
  const anchorKey = keyOf(anchor)
  const genomeKey = (name: string) => keyOf(laneGenome(name))
  const lanesOf = Map.groupBy(
    moved.filter(name => name !== anchor),
    genomeKey,
  )
  const respelled = domain
    .filter(name => keyOf(name) !== anchorKey)
    .flatMap(name => {
      const field = laneFieldNaming(name)
      const lanes = lanesOf.get(genomeKey(name)) ?? []
      return lanes.length === 0 ||
        lanes.some(lane => laneFieldNaming(lane) === field)
        ? [name]
        : lanes
    })
  const merged = mergeDomain(
    [...new Set(respelled)],
    moved[0] === anchor ? moved.slice(1) : moved,
  )
  for (const genome of domain) {
    if (
      laneFieldNaming(genome) === 'assembly' &&
      keyOf(genome) !== anchorKey &&
      !merged.some(name => keyOf(name) === keyOf(genome))
    ) {
      const last = merged.findLastIndex(
        lane => genomeKey(lane) === keyOf(genome),
      )
      merged.splice(last + 1, 0, genome)
    }
  }
  return merged
}

export function pastDragSlop(startY: number, y: number) {
  return Math.abs(y - startY) >= DRAG_SLOP_PX
}
