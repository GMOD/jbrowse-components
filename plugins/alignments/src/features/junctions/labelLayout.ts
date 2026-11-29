import { measureText } from '@jbrowse/core/util'

import {
  JUNCTION_LABEL_FONT_SIZE,
  JUNCTION_LABEL_HALO_WIDTH,
} from './computeOverlay.ts'

/** A count label where its arc puts it, with that arc's packed ABGR color. */
export interface JunctionCountAnchor {
  key: string
  x: number
  y: number
  count: number
  color: number
}

/** A count label as drawn: `color` is set only on a label sharing its place with another arc's. */
export interface PlacedJunctionCount {
  key: string
  x: number
  y: number
  count: number
  color?: number
}

const LABEL_GAP_PX = JUNCTION_LABEL_FONT_SIZE / 2

function labelWidth(count: number) {
  return measureText(count, JUNCTION_LABEL_FONT_SIZE)
}

function within(
  a: JunctionCountAnchor,
  b: JunctionCountAnchor,
  marginPx: number,
) {
  return (
    Math.abs(a.y - b.y) < JUNCTION_LABEL_FONT_SIZE + marginPx &&
    Math.abs(a.x - b.x) <
      (labelWidth(a.count) + labelWidth(b.count)) / 2 + marginPx
  )
}

function crowds(a: JunctionCountAnchor, b: JunctionCountAnchor) {
  return within(a, b, LABEL_GAP_PX + JUNCTION_LABEL_HALO_WIDTH)
}

function overprints(a: JunctionCountAnchor, b: JunctionCountAnchor) {
  return within(a, b, 0)
}

function sideBySide(group: JunctionCountAnchor[]): PlacedJunctionCount[] {
  const lead = group[0]!
  const ordered = [...group].sort((a, b) => a.x - b.x)
  const widths = ordered.map(m => labelWidth(m.count))
  const total =
    widths.reduce((sum, w) => sum + w, 0) + LABEL_GAP_PX * (widths.length - 1)
  let left = lead.x - total / 2
  return ordered.map(({ key, count, color }, i) => {
    const x = left + widths[i]! / 2
    left += widths[i]! + LABEL_GAP_PX
    return { key, x, y: lead.y, count, color }
  })
}

/**
 * Labels that would overprint or crowd one another, closer than the gap a row
 * leaves between its counts, become one row centred on the
 * heaviest: one count per arc color, each in its arc's color, left to right
 * as their anchors run. A lighter label of a color already in the row is
 * dropped where it overprints a count of the row, as its arc lies under the
 * heavier one of that color, and stands at its own anchor where it only
 * crowds. A label that crowds nothing stands at its anchor in the text color.
 */
export function layOutJunctionCounts(
  anchors: readonly JunctionCountAnchor[],
): PlacedJunctionCount[] {
  const groups: JunctionCountAnchor[][] = []
  for (const anchor of [...anchors].sort((a, b) => b.count - a.count)) {
    const group = groups.find(g => g.some(m => crowds(m, anchor)))
    if (!group) {
      groups.push([anchor])
    } else if (!group.some(m => m.color === anchor.color)) {
      group.push(anchor)
    } else if (!group.some(m => overprints(m, anchor))) {
      groups.push([anchor])
    }
  }
  return groups.flatMap(group =>
    group.length === 1
      ? [
          {
            key: group[0]!.key,
            x: group[0]!.x,
            y: group[0]!.y,
            count: group[0]!.count,
          },
        ]
      : sideBySide(group),
  )
}
