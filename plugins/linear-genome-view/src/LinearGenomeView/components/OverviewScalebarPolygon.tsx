import { alpha } from '@jbrowse/core/ui/palette'
import { getFillProps, getStrokeProps } from '@jbrowse/core/util'
import {
  regionBlocksPxExtent,
  transformPxSpan,
  trapezoidPoints,
} from '@jbrowse/core/util/Base1DUtils'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { observer } from 'mobx-react'

import { HEADER_BAR_HEIGHT } from '../consts.ts'

import type { LinearGenomeViewModel } from '../index.ts'
import type { ViewLayout } from '@jbrowse/core/util/Base1DUtils'

// SVG export cannot carry a CSS class, so it serializes fill/stroke attributes
const FILL_OPACITY = 0.3
const STROKE_OPACITY = 0.8

const useStyles = makeStyles()(theme => ({
  polygon: {
    fill: alpha(theme.palette.tertiary.light, FILL_OPACITY),
    stroke: alpha(theme.palette.tertiary.light, STROKE_OPACITY),
  },
}))

/**
 * The "you are here" connector between the overview and the main view.
 *
 * @param overviewOffsetPx - pixels the overview is shifted right of the main
 * view's origin. In the interactive view the overview clears the chromosome-
 * name gap (cytobandOffset); in SVG export it is flush (0).
 * @param exportSvg - serialize explicit fill/stroke attributes (the split the
 * `getFill/StrokeProps` helpers exist for) instead of the on-screen CSS class,
 * which wouldn't survive into a standalone exported SVG.
 */
const OverviewScalebarPolygon = observer(function OverviewScalebarPolygon({
  model,
  overview,
  overviewOffsetPx = 0,
  exportSvg = false,
}: {
  model: LinearGenomeViewModel
  overview: ViewLayout
  overviewOffsetPx?: number
  exportSvg?: boolean
}) {
  const { classes, theme } = useStyles()
  const { offsetPx, bpPerPx, dynamicBlocks } = model
  const extent = regionBlocksPxExtent(dynamicBlocks.blocks)
  if (!extent) {
    return null
  }

  const top = transformPxSpan(
    extent,
    bpPerPx / overview.bpPerPx,
    overviewOffsetPx,
  )
  const bottom = transformPxSpan(extent, 1, -offsetPx)
  const points = trapezoidPoints(top, bottom, HEADER_BAR_HEIGHT)

  return exportSvg ? (
    <polygon
      points={points}
      {...getFillProps(alpha(theme.palette.tertiary.light, FILL_OPACITY))}
      {...getStrokeProps(alpha(theme.palette.tertiary.light, STROKE_OPACITY))}
    />
  ) : (
    <polygon points={points} className={classes.polygon} />
  )
})

export default OverviewScalebarPolygon
