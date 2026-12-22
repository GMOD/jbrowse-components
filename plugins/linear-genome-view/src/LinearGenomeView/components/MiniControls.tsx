import CascadingMenuButton from '@jbrowse/core/ui/CascadingMenuButton'
import { alpha } from '@jbrowse/core/ui/palette'
import { getSession } from '@jbrowse/core/util'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import { Paper } from '@mui/material'
import { observer } from 'mobx-react'

import { SCALE_BAR_HEIGHT } from '../consts.ts'
import ZoomButton from './ZoomButton.tsx'

import type { LinearGenomeViewModel } from '../index.ts'

const useStyles = makeStyles()(theme => ({
  background: {
    position: 'absolute',
    right: 0,
    zIndex: 2,
  },
  // as tall as the ruler they sit on, so they never reach the first track's
  // features below it or a synteny band above it
  controls: {
    display: 'flex',
    height: SCALE_BAR_HEIGHT,
    '& span': {
      display: 'flex',
    },
    '& button': {
      padding: '0 4px',
      borderRadius: 3,
    },
    '& svg': {
      fontSize: 16,
    },
  },
  focusedBackground: {
    backgroundColor: alpha(theme.palette.secondary.light, 0.2),
  },
}))

const MiniControls = observer(function MiniControls({
  model,
}: {
  model: LinearGenomeViewModel
}) {
  const { classes, cx } = useStyles()
  const { id, isTopLevelView } = model
  const { focusedViewId } = getSession(model)
  return (
    <Paper data-testid="lgv-mini-controls" className={classes.background}>
      <Paper
        className={cx(
          classes.controls,
          focusedViewId === id && classes.focusedBackground,
        )}
      >
        <CascadingMenuButton
          tooltip={isTopLevelView ? 'View menu' : 'Row menu'}
          menuItems={() => model.menuItems()}
        >
          <MoreVertIcon />
        </CascadingMenuButton>
        <ZoomButton model={model} direction="out" small />
        <ZoomButton model={model} direction="in" small />
      </Paper>
    </Paper>
  )
})

export default MiniControls
