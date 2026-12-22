import { makeStyles } from '@jbrowse/core/util/tss-react'
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import ArrowRightIcon from '@mui/icons-material/ArrowRight'
import CloseIcon from '@mui/icons-material/Close'
import { IconButton } from '@mui/material'
import { observer } from 'mobx-react'

import { containingLgv } from '../../LinearGenomeView/containingLgv.ts'

import type { BaseTrackModel } from '@jbrowse/core/pluggableElementTypes/models'

const useStyles = makeStyles()({
  iconButton: {
    padding: 0,
  },
})

export const TrackLabelCloseButton = observer(function TrackLabelCloseButton({
  track,
}: {
  track: BaseTrackModel
}) {
  const { classes } = useStyles()
  const view = containingLgv(track)
  return (
    <IconButton
      onClick={() => view.hideTrack(track.trackId)}
      className={classes.iconButton}
      title="Close track"
      data-testid={`track-close-${track.trackId}`}
    >
      <CloseIcon fontSize="small" />
    </IconButton>
  )
})

export const TrackLabelMinimizeButton = observer(
  function TrackLabelMinimizeButton({ track }: { track: BaseTrackModel }) {
    const { classes } = useStyles()
    const { minimized } = track
    return (
      <IconButton
        onClick={() => {
          track.setMinimized(!minimized)
        }}
        className={classes.iconButton}
        title={minimized ? 'Restore track' : 'Minimize track'}
        data-testid={`track-minimize-${track.trackId}`}
      >
        {minimized ? <ArrowRightIcon /> : <ArrowDropDownIcon />}
      </IconButton>
    )
  },
)
