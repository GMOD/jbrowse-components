import CascadingMenuButton from '@jbrowse/core/ui/CascadingMenuButton'
import { alpha } from '@jbrowse/core/ui/palette'
import { getSession } from '@jbrowse/core/util'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import { Paper } from '@mui/material'
import { observer } from 'mobx-react'

import ZoomButton from './ZoomButton.tsx'

import type { LinearGenomeViewModel } from '../index.ts'

const useStyles = makeStyles()(theme => ({
  background: {
    position: 'absolute',
    right: 0,
    zIndex: 2,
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
  const { classes } = useStyles()
  const { id, scalebarOnly, isTopLevelView } = model
  const { focusedViewId } = getSession(model)
  return (
    <Paper
      data-testid="lgv-mini-controls"
      className={classes.background}
      style={
        scalebarOnly && !isTopLevelView
          ? { top: model.scalebarHeight, transform: 'translateY(-100%)' }
          : undefined
      }
    >
      <Paper
        className={focusedViewId === id ? classes.focusedBackground : undefined}
      >
        <CascadingMenuButton
          tooltip={isTopLevelView ? 'View menu' : 'Row menu'}
          menuItems={() => model.menuItems()}
        >
          <MoreVertIcon fontSize="small" />
        </CascadingMenuButton>
        <ZoomButton model={model} direction="out" small />
        <ZoomButton model={model} direction="in" small />
      </Paper>
    </Paper>
  )
})

export default MiniControls
