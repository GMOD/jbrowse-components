import { getSession } from '@jbrowse/core/util'
import { useWidthSetter } from '@jbrowse/core/util/hooks'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { Paper } from '@mui/material'
import { observer } from 'mobx-react'

import { isBaseSession } from '../Session/BaseSession.ts'
import DialogQueue from '../ui/DialogQueue.tsx'
import ViewTitle from './ViewTitle.tsx'

import type { IBaseViewModel } from '@jbrowse/core/pluggableElementTypes/models/BaseViewModel'

const useStyles = makeStyles()(theme => ({
  // the packaged embeds wear the brand frame, the theme's secondary colour,
  // with the view menu and logomark in its title bar; a build-your-own view is
  // frameless
  viewContainer: {
    // clip (not hidden) so sticky descendant headers keep working
    overflow: 'clip',
    background: theme.palette.secondary.main,
    margin: theme.spacing(0.5),
    padding: `0 ${theme.spacing(1)} ${theme.spacing(1)}`,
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
      <ViewTitle view={view} />
      <Paper>{children}</Paper>
    </Paper>
  )
})

export default ViewContainer
