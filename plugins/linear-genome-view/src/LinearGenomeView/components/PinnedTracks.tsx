import { SCROLL_PORT_HEIGHT_VAR } from '@jbrowse/core/util/hooks'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import Paper from '@mui/material/Paper'
import { observer } from 'mobx-react'

import { stickyChromeTops } from '../stickyChrome.ts'
import TrackContainer from './TrackContainer.tsx'

import type { LinearGenomeViewModel } from '../index.ts'

const useStyles = makeStyles()({
  pinnedTracks: {
    position: 'sticky',
    zIndex: 3,
    overflowY: 'auto',
  },
})

// Its own observer: `unpinnedTracksHeight` changes on every track resize
const PinnedTracks = observer(function PinnedTracks({
  model,
}: {
  model: LinearGenomeViewModel
}) {
  const { classes } = useStyles()
  const {
    pinnedTracks,
    stickyViewHeaders,
    headerHeight,
    unpinnedTracksHeight,
  } = model
  const { pinnedTracks: top } = stickyChromeTops({
    stickyViewHeaders,
    headerHeight,
  })
  const room = `(var(${SCROLL_PORT_HEIGHT_VAR}, 100vh) - ${top})`
  return (
    <Paper
      elevation={2}
      data-testid="pinned-tracks"
      className={classes.pinnedTracks}
      style={{
        top,
        // half the room, or all the unpinned tracks leave: with no cap a tall
        // pinned block stays over them at every scroll position
        maxHeight: `max(${room} / 2, ${room} - ${unpinnedTracksHeight}px)`,
      }}
    >
      {pinnedTracks.map(track => (
        <TrackContainer key={track.id} model={model} track={track} />
      ))}
    </Paper>
  )
})

export default PinnedTracks
