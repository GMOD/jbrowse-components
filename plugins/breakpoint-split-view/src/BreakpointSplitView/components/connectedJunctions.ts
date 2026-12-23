import {
  computeOverlayX,
  findFeatureViewLevel,
  isLevelPairMinimized,
} from '../util.ts'

import type { LayoutRecord, OverlayMatch } from '../types.ts'
import type { OverlayTrack, RefNameCanonicalizer, placeOnRow } from '../util.ts'
import type { ViewLayout } from '@jbrowse/core/util/Base1DUtils'
import type { JunctionEnd, JunctionRecord } from '@jbrowse/core/util/svAlt'

interface PlacedRows {
  layouts: ViewLayout[]
  assemblies: (RefNameCanonicalizer | undefined)[]
  getX: (
    level: number,
    refName: string,
    coord: number,
  ) => ReturnType<typeof placeOnRow>
}

interface JunctionRows extends PlacedRows {
  match: OverlayMatch
  views: Parameters<typeof findFeatureViewLevel>[0]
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

// The junctions of a variant track that could get a connector: both ends land
// in a row, the record's glyph does not already span them, and neither row has
// the track minimized.
function connectedVariantJunctions({
  match,
  views,
  tracks,
  assemblies,
}: JunctionRows) {
  return match.kind === 'variant'
    ? match.layoutMatches.flatMap(([near, far]) => {
        // the far record's own end where a panel shows it, so the position
        // and the kept side are both in the spelling that record's row
        // resolves
        const mateEnd = near && (far?.record.own ?? near.record.mate)
        const farLevel =
          mateEnd &&
          (far?.level ??
            findFeatureViewLevel(
              views,
              assemblies,
              mateEnd.refName,
              mateEnd.pos,
            ))
        return near &&
          mateEnd &&
          farLevel !== undefined &&
          !(farLevel === near.level && spansMate(near.record, mateEnd)) &&
          !isLevelPairMinimized(tracks, near.level, farLevel)
          ? [
              {
                near,
                far,
                mateEnd,
                farLevel,
                farLayout: far?.layout ?? NO_LAYOUT,
              },
            ]
          : []
      })
    : []
}

export type VariantJunction = ReturnType<
  typeof connectedVariantJunctions
>[number]

// per ROW: the rows are independently assembly-picked, so one shared
// resolver would drop every contig of the rows it does not answer for
export function placeJunctionEnd(
  { getX, layouts, assemblies }: PlacedRows,
  level: number,
  { refName, pos }: JunctionEnd,
  layout: LayoutRecord,
) {
  const placed = getX(
    level,
    assemblies[level]?.getCanonicalRefName2(refName) ?? refName,
    pos,
  )
  if (!placed) {
    return undefined
  }
  const { width } = layouts[level]!
  const x = computeOverlayX(placed.x, width, layout)
  return { x, reversed: placed.reversed, onRow: x >= 0 && x <= width }
}

// A panel keeps its whole contig as displayed regions, so another call on
// the contig is placed in both rows, kilobases to either side of the
// window. A line between two such ends crosses the view and marks nothing
// the reader is looking at.
export function drawnVariantJunctions(rows: JunctionRows): VariantJunction[] {
  return connectedVariantJunctions(rows).filter(
    ({ near, mateEnd, farLevel, farLayout }) => {
      const p1 = placeJunctionEnd(
        rows,
        near.level,
        near.record.own,
        near.layout,
      )
      const p2 = placeJunctionEnd(rows, farLevel, mateEnd, farLayout)
      return p1 && p2 && (p1.onRow || p2.onRow)
    },
  )
}
