import { Suspense, lazy, useState } from 'react'

import { alpha } from '@jbrowse/core/ui/palette'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { getShareableSessionSnapshot } from '@jbrowse/product-core'
import ShareIcon from '@mui/icons-material/Share'
import { Button } from '@mui/material'
import { observer } from 'mobx-react'

import type { SessionWithShareURL } from '@jbrowse/core/util'

const useStyles = makeStyles()(theme => ({
  shareDiv: {
    textAlign: 'center',
    paddingLeft: '2px',
  },
  shareButton: {
    backgroundColor: alpha(
      theme.palette.primary.contrastText,
      theme.palette.action.hoverOpacity,
    ),
    '&:hover': {
      '@media (hover: none)': {
        backgroundColor: 'transparent',
      },
    },
  },
}))

const ShareDialog = lazy(() => import('./ShareDialog.tsx'))

const ShareButton = observer(function ShareButton(props: {
  session: SessionWithShareURL
}) {
  // Snapshotted once on open, so the session changing under the dialog does
  // not re-upload it
  const [snap, setSnap] = useState<Record<string, unknown>>()
  const { session } = props
  const { classes } = useStyles()

  return (
    <div className={classes.shareDiv}>
      <Button
        data-testid="share-button"
        size="small"
        color="inherit"
        startIcon={<ShareIcon />}
        classes={{ root: classes.shareButton }}
        onClick={() => {
          setSnap(getShareableSessionSnapshot(session))
        }}
      >
        Share
      </Button>
      {snap ? (
        <Suspense fallback={null}>
          <ShareDialog
            session={session}
            snap={snap}
            handleClose={() => {
              setSnap(undefined)
            }}
          />
        </Suspense>
      ) : null}
    </div>
  )
})

export default ShareButton
