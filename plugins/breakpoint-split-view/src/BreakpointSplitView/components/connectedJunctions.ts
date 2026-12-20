import { findFeatureViewLevel, isLevelPairMinimized } from '../util.ts'

import type { OverlayContext } from './overlayUtils.tsx'
import type { JunctionEnd, JunctionRecord } from '@jbrowse/core/util/svAlt'

// A record whose own glyph reaches its mate end, a symbolic DEL, DUP or INV,
// already draws the junction in its row.
function spansMate(record: JunctionRecord, mate: JunctionEnd) {
  return (
    record.refName === mate.refName &&
    record.start <= mate.pos &&
    mate.pos <= record.end
  )
}

// The junctions of a variant track that get a connector: both ends land in a
// row, the record's glyph does not already span them, and neither row has the
// track minimized.
export function connectedVariantJunctions({
  match,
  views,
  tracks,
  assemblies,
}: Pick<OverlayContext, 'match' | 'views' | 'tracks' | 'assemblies'>) {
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
          ? [{ near, far, mateEnd, farLevel }]
          : []
      })
    : []
}
