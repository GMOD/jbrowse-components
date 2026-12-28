import { useState } from 'react'

import { LoadingEllipses, SubmitDialog } from '@jbrowse/core/ui'
import { Alert, Typography } from '@mui/material'
import { observer } from 'mobx-react'

/**
 * Asks for the click a browser needs before it lets a login window open, and
 * stays up until the login comes back or is cancelled. Nothing reports a login
 * window the user closed: its `closed` also reads true once a login page cuts
 * it off from this one.
 */
export const OAuthLoginPrompt = observer(function OAuthLoginPrompt({
  accountName,
  loginHost,
  openLoginWindow,
  handleClose,
}: {
  accountName: string
  loginHost: string
  /** false if the browser blocked it */
  openLoginWindow: () => boolean
  /** cancels the login */
  handleClose: () => void
}) {
  const [status, setStatus] = useState<'asking' | 'waiting' | 'blocked'>(
    'asking',
  )
  return (
    <SubmitDialog
      open
      maxWidth="xs"
      fullWidth
      data-testid="oauth-login-prompt"
      title={`Log in to ${accountName}`}
      submitText={status === 'waiting' ? 'Open again' : 'Log in'}
      onCancel={handleClose}
      // coming back from the login window is a click on this page
      onClose={(_event, reason) => {
        if (reason !== 'backdropClick') {
          handleClose()
        }
      }}
      onSubmit={() => {
        setStatus(openLoginWindow() ? 'waiting' : 'blocked')
      }}
    >
      {status === 'waiting' ? (
        <>
          <LoadingEllipses
            variant="body1"
            message={`Waiting for you to log in at ${loginHost}`}
          />
          <Typography variant="body2" color="textSecondary">
            If you closed the login window or cannot see it, open it again.
          </Typography>
        </>
      ) : (
        <Typography>
          Some of this data needs a login. The login page, {loginHost}, opens in
          a new window.
        </Typography>
      )}
      {status === 'blocked' ? (
        <Alert severity="error">
          The browser blocked the login window. Allow popups for this site and
          try again.
        </Alert>
      ) : null}
    </SubmitDialog>
  )
})
