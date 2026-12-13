import CloseIcon from '@mui/icons-material/Close'
// Report icon is rendered here instead of in SnackbarModel to avoid storing
// JSX in MobX observables, which causes Chrome-specific issues
// See https://github.com/GMOD/jbrowse-components/issues/5325
import Report from '@mui/icons-material/Report'
import {
  Alert,
  Button,
  IconButton,
  Snackbar as MUISnackbar,
  Typography,
} from '@mui/material'
import { observer } from 'mobx-react'

import { makeStyles } from '../util/tss-react/index.ts'
import StatusProgressBar from './StatusProgressBar.tsx'

import type { SnackbarMessage } from './SnackbarModel.tsx'

const useStyles = makeStyles()({
  // preserve newlines in multi-line errors (e.g. MST validation dumps) while
  // still wrapping long lines and capping height so the snackbar can't grow
  // off-screen
  message: {
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    maxHeight: 200,
    overflowY: 'auto',
  },
  progress: {
    marginTop: 8,
    minWidth: 240,
  },
})

const SnackbarContents = observer(function SnackbarContents({
  onClose,
  contents,
}: {
  onClose: (_event: unknown, reason?: string) => void
  contents: SnackbarMessage
}) {
  const { classes } = useStyles()
  const { actions, progress } = contents
  const level = contents.level ?? 'warning'
  return (
    <MUISnackbar
      open
      onClose={onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    >
      <Alert
        onClose={onClose}
        action={
          actions?.length ? (
            <>
              {actions.map((action, idx) => (
                <Button
                  // eslint-disable-next-line @eslint-react/no-array-index-key -- fixed, never-reordered list of snackbar action buttons
                  key={idx}
                  color="inherit"
                  aria-label={
                    action.name === 'report' ? 'Report error' : undefined
                  }
                  onClick={e => {
                    action.onClick()
                    onClose(e)
                  }}
                >
                  {action.name === 'report' ? <Report /> : action.name}
                </Button>
              ))}
              <IconButton color="inherit" aria-label="Close" onClick={onClose}>
                <CloseIcon />
              </IconButton>
            </>
          ) : null
        }
        severity={level}
        // Names the severity for anything asserting on it from outside React:
        // the screenshot harness fails a capture that still shows an error, and
        // matching MUI's own `MuiAlert-standardError` class would tie that gate
        // to a MUI internal that changes with the variant and the major version.
        data-testid={`snackbar-${level}`}
      >
        <div className={classes.message}>{contents.message}</div>
        {progress ? (
          <>
            <StatusProgressBar
              className={classes.progress}
              label={contents.message}
              fraction={progress.fraction}
            />
            {progress.detail ? (
              <Typography variant="body2">{progress.detail}</Typography>
            ) : null}
          </>
        ) : null}
      </Alert>
    </MUISnackbar>
  )
})

export default SnackbarContents
