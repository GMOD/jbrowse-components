import {
  computeOverlayX,
  isOffscreenLayout,
  offPanel,
  pickRows,
  rowEnd,
} from '../util.ts'

import type { RowPlacer } from '../readChains.ts'
import type { LayoutMatch, LayoutRecord, OverlayMatch } from '../types.ts'
import type { OverlayTrack, RefNameCanonicalizer } from '../util.ts'
import type { JunctionEnd, JunctionRecord } from '@jbrowse/core/util/svAlt'

interface PlacedRows extends RowPlacer {
  assemblies: (RefNameCanonicalizer | undefined)[]
}

interface JunctionRows extends PlacedRows {
  match: OverlayMatch
  tracks: Pick<OverlayTrack, 'minimized'>[]
}

// The far end of a junction whose own record no panel shows has no row
// in the pileup, so its y snaps to the track top (getY reads slots 1 and 3).
const NO_LAYOUT: LayoutRecord = [0, 0, 0, 0]

// A record whose own glyph reaches its mate end, a symbolic DEL, DUP or INV,
// already draws the junction in its row.
function spansMate(record: JunctionRecord, mate: JunctionEnd) {
  return (
    record.refName === mate.refName &&
    record.start <= mate.pos &&
    mate.pos <= record.end
  )
}

// per ROW: the rows are independently assembly-picked, so one shared
// resolver would drop every contig of the rows it does not answer for
function placeOnLevel(
  { getX, assemblies }: PlacedRows,
  level: number,
  { refName, pos }: JunctionEnd,
) {
  return getX(
    level,
    assemblies[level]?.getCanonicalRefName2(refName) ?? refName,
    pos,
  )
}

// each row that holds `end`, with the rect the end meets there. A row that shows
// the end but whose display lays its record out nowhere yields to one that does.
function rowsHolding(
  rows: JunctionRows,
  end: JunctionEnd,
  layouts: LayoutMatch['layouts'],
) {
  const held = layouts.flatMap((layout, level) => {
    const placed =
      layout && !rows.tracks[level]?.minimized
        ? placeOnLevel(rows, level, end)
        : undefined
    return layout && placed
      ? [{ layout, ...rowEnd(level, placed, rows.layouts[level]!) }]
      : []
  })
  const laidOut = held.filter(
    row => !isOffscreenLayout(row.layout) && offPanel(row) === 0,
  )
  return laidOut.length > 0 ? laidOut : held
}

// The junctions of a variant track that get a connector: both ends land in a
// row whose track is not minimized and at least one inside its window, and the
// record's glyph does not already span them. A panel keeps its whole
// contig as displayed regions, so another call on the contig is placed in both
// rows, kilobases to either side of the window, and a line between two such
// ends would cross the view and mark nothing the reader is looking at.
export function drawnVariantJunctions(rows: JunctionRows) {
  const { match } = rows
  return match.kind === 'variant'
    ? match.layoutMatches.flatMap(([near, far]) => {
        if (!near) {
          return []
        }
        const { record } = near
        // the far record's own end where a panel shows it, so the position
        // and the kept side are both in the spelling that record's row
        // resolves
        const mateEnd = far?.record.own ?? record.mate
        const spans = spansMate(record, mateEnd)
        const pair = pickRows(
          rowsHolding(rows, record.own, near.layouts),
          rowsHolding(
            rows,
            mateEnd,
            (far ?? (spans ? near : undefined))?.layouts ??
              near.layouts.map(() => NO_LAYOUT),
          ),
        )
        if (!pair) {
          return []
        }
        const [ownRow, mateRow] = pair
        return (spans && ownRow.level === mateRow.level) ||
          (offPanel(ownRow) > 0 && offPanel(mateRow) > 0)
          ? []
          : [
              {
                near: { record, level: ownRow.level, layout: ownRow.layout },
                far: far?.record,
                mateEnd,
                farLevel: mateRow.level,
                farLayout: mateRow.layout,
              },
            ]
      })
    : []
}

export type VariantJunction = ReturnType<typeof drawnVariantJunctions>[number]

export function placeJunctionEnd(
  rows: PlacedRows,
  level: number,
  end: JunctionEnd,
  layout: LayoutRecord,
) {
  const placed = placeOnLevel(rows, level, end)
  if (!placed) {
    return undefined
  }
  return {
    x: computeOverlayX(placed.x, rows.layouts[level]!.width, layout),
    reversed: placed.reversed,
  }
}
