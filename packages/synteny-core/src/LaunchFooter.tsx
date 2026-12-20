import { makeStyles } from '@jbrowse/core/util/tss-react'
import { Button, Typography } from '@mui/material'
import { observer } from 'mobx-react'

const useStyles = makeStyles()(theme => ({
  footer: {
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(2),
    marginTop: theme.spacing(2),
  },
}))

/**
 * An import form's Launch button, with the reason it is off written beside
 * it: a disabled button alone leaves the reader guessing which field is wrong.
 */
const LaunchFooter = observer(function LaunchFooter({
  blocker,
  onLaunch,
}: {
  blocker: string | undefined
  onLaunch: () => void
}) {
  const { classes } = useStyles()
  return (
    <div className={classes.footer}>
      <Button
        disabled={blocker !== undefined}
        onClick={onLaunch}
        variant="contained"
        color="primary"
      >
        Launch
      </Button>
      {blocker ? (
        <Typography variant="body2" color="warning.main">
          {blocker}
        </Typography>
      ) : null}
    </div>
  )
})

export default LaunchFooter
