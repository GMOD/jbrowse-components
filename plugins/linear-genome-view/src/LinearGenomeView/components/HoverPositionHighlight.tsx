import { alpha } from '@jbrowse/core/ui/palette'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { observer } from 'mobx-react'

import type { LinearGenomeViewModel } from '../model.ts'

export interface HoverHighlightPosition {
  refName: string
  start: number
  end: number
  assemblyName?: string
}

const useStyles = makeStyles()(theme => ({
  highlight: {
    height: '100%',
    position: 'absolute',
    background: alpha(theme.palette.accent, 0.4),
    borderLeft: `2px solid ${theme.palette.accent}`,
    borderRight: `2px solid ${theme.palette.accent}`,
    pointerEvents: 'none',
    zIndex: 10,
  },
}))

const HoverPositionHighlight = observer(function HoverPositionHighlight({
  model,
  position,
}: {
  model: LinearGenomeViewModel
  position: HoverHighlightPosition
}) {
  const { classes } = useStyles()
  const coords = model.getHighlightCoords(position)
  return coords ? (
    <div
      className={classes.highlight}
      style={{ left: coords.left, width: coords.width }}
    />
  ) : null
})

export default HoverPositionHighlight
