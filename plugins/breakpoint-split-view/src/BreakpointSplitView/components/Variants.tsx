import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { assembleLocString } from '@jbrowse/core/util'
import { breakendTickPx } from '@jbrowse/sv-core'
import { observer } from 'mobx-react'

import { placeJunctionEnd } from './connectedJunctions.ts'
import {
  OverlayPaths,
  buildJunctionPath,
  buildPairTooltip,
  variantWidgetOpener,
} from './overlayUtils.tsx'

import type { LayoutRecord } from '../types.ts'
import type { VariantJunction } from './connectedJunctions.ts'
import type {
  JunctionPoint,
  OverlayContext,
  OverlayProps,
  PathSpec,
} from './overlayUtils.tsx'
import type { JunctionEnd } from '@jbrowse/core/util/svAlt'

// One connector per junction, for every kind of variant record: a VCF breakend, a
// symbolic SV with INFO.CHR2/END, or a paired adapter's row. They used to be
// three overlays behind a per-track classification, which drew a mixed callset
// as whichever kind it saw first and gave a symbolic DEL/DUP/INV no curve at
// all. junctionEnds answers for all of them, so what is left is geometry.
const Variants = observer(function Variants(props: OverlayProps) {
  const { model, trackId } = props
  const palette = usePalette()
  return (
    <OverlayPaths
      {...props}
      pathTestId="r2"
      stroke={palette.variantCall}
      strokeWidth={5}
      hoverStrokeWidth={10}
      render={ctx =>
        variantPaths(model.drawnVariantJunctionsByTrack.get(trackId) ?? [], ctx)
      }
    />
  )
})

export default Variants

export function variantPaths(
  junctions: readonly VariantJunction[],
  ctx: OverlayContext,
) {
  const { tracks, getY } = ctx
  const place = (
    end: JunctionEnd,
    level: number,
    layout: LayoutRecord,
    y: number,
  ): JunctionPoint | undefined => {
    const placed = placeJunctionEnd(ctx, level, end, layout)
    if (!placed) {
      return undefined
    }
    const { x, reversed } = placed
    return {
      x,
      y,
      tick: breakendTickPx(x, end.keeps, reversed),
      keeps: end.keeps,
      reversed,
    }
  }
  return junctions.flatMap<PathSpec>(junction => {
    const { near, far, mateEnd, farLevel, farLayout } = junction
    // Each end meets its feature on the side facing the other end, so the
    // connector stays clear of the labels a feature draws under its glyph; a
    // pair at one height bows over the top of both.
    const mid1 = getY(near.level, near.layout)
    const mid2 = getY(farLevel, farLayout)
    const p1 = place(
      near.record.own,
      near.level,
      near.layout,
      getY(near.level, near.layout, mid1 < mid2 ? 1 : 0),
    )
    const p2 = place(
      mateEnd,
      farLevel,
      farLayout,
      getY(farLevel, farLayout, mid2 < mid1 ? 1 : 0),
    )
    if (!p1 || !p2) {
      return []
    }
    return [
      {
        id: near.record.id,
        path: buildJunctionPath(p1, p2),
        tooltip: () =>
          buildPairTooltip(
            near.record,
            far?.record ??
              assembleLocString({
                refName: mateEnd.refName,
                start: mateEnd.pos,
                end: mateEnd.pos + 1,
              }),
          ),
        openWidget: variantWidgetOpener(
          tracks[near.level]?.displays[0],
          near.record,
        ),
      },
    ]
  })
}
