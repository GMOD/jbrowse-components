import EditableTypography from '@jbrowse/core/ui/EditableTypography'
import { getSession } from '@jbrowse/core/util'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { Tooltip, Typography } from '@mui/material'
import { observer } from 'mobx-react'

import { viewName, viewTitle } from './viewTitle.ts'

import type { IBaseViewModel } from '@jbrowse/core/pluggableElementTypes'

const useStyles = makeStyles()(theme => ({
  // long view titles (e.g. a read-vs-ref panel named after a long PacBio
  // QNAME) shrink to the space between the header's buttons and truncate with
  // an ellipsis
  title: {
    minWidth: 0,
  },
  input: {
    paddingBottom: 0,
    paddingTop: 2,
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
  },
  inputBase: {
    color: theme.palette.secondary.contrastText,
  },
  inputRoot: {
    maxWidth: '100%',
    '&:hover': {
      backgroundColor: theme.palette.secondary.light,
    },
  },
  inputFocused: {
    borderColor: theme.palette.primary.main,
    backgroundColor: theme.palette.secondary.light,
  },
  minimized: {
    color: theme.palette.secondary.contrastText,
  },
}))
const ViewContainerTitle = observer(function ViewContainerTitle({
  view,
}: {
  view: IBaseViewModel
}) {
  const { classes } = useStyles()
  const session = getSession(view)
  return (
    <>
      <div className={classes.title}>
        <Tooltip title={`${viewTitle(view, session)} (click to rename)`} arrow>
          <EditableTypography
            value={viewName(view, session)}
            setValue={val => {
              view.setDisplayName(val)
            }}
            variant="body2"
            classes={{
              input: classes.input,
              inputBase: classes.inputBase,
              inputRoot: classes.inputRoot,
              inputFocused: classes.inputFocused,
            }}
          />
        </Tooltip>
      </div>
      {view.minimized ? (
        <Typography variant="body2" className={classes.minimized}>
          (minimized)
        </Typography>
      ) : null}
    </>
  )
})

export default ViewContainerTitle
