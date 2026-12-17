import { getSession } from '@jbrowse/core/util'
import {
  VIEW_HEADER_HEIGHT_VAR,
  useWidthSetter,
} from '@jbrowse/core/util/hooks'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { Paper } from '@mui/material'
import { observer } from 'mobx-react'

import { isBaseSession } from '../Session/BaseSession.ts'
import DialogQueue from '../ui/DialogQueue.tsx'

import type { IBaseViewModel } from '@jbrowse/core/pluggableElementTypes/models/BaseViewModel'

const useStyles = makeStyles()(theme => ({
  // the packaged embeds wear the brand frame, the theme's secondary colour;
  // a build-your-own view is frameless
  viewContainer: {
    // clip (not hidden) so sticky descendant headers keep working
    overflow: 'clip',
    background: theme.palette.secondary.main,
    margin: theme.spacing(0.5),
    padding: theme.spacing(1),
    // no title bar above the view, so the sticky chrome that clears one pins
    // at the top edge
    [VIEW_HEADER_HEIGHT_VAR]: '0px',
  },
}))

const ViewContainer = observer(function ViewContainer({
  view,
  children,
}: {
  view: IBaseViewModel
  children: React.ReactNode
}) {
  const { classes } = useStyles()
  const session = getSession(view)
  const ref = useWidthSetter(view)

  return (
    <Paper elevation={12} ref={ref} className={classes.viewContainer}>
      {isBaseSession(session) ? <DialogQueue session={session} /> : null}
      <Paper>{children}</Paper>
    </Paper>
  )
})

export default ViewContainer
