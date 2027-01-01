import { useEffect, useState } from 'react'

import { ErrorBanner, ResizeHandle } from '@jbrowse/core/ui'
import { ErrorBoundary } from '@jbrowse/core/ui/ErrorBoundary'
import { cx, makeStyles } from '@jbrowse/core/util/tss-react'
import { TrackOverlaySlot } from '@jbrowse/display-ui'
import { isAlive } from '@jbrowse/mobx-state-tree'
import { Paper } from '@mui/material'
import { observer } from 'mobx-react'

import {
  RESIZE_HANDLE_HEIGHT,
  TRACK_OUTLINE_BORDER,
  TRACK_TOP_GAP,
} from '../consts.ts'
import Gridlines from './Gridlines.tsx'
import PaddingBlocks from './PaddingBlocks.tsx'
import TrackLabel from './TrackLabel.tsx'
import TrackRenderingContainer from './TrackRenderingContainer.tsx'

import type { LinearGenomeViewModel, LinearGenomeViewTrack } from '../index.ts'

const useStyles = makeStyles()({
  // no `overflow` (it adds a scroll container); flow-root stops child margins shifting
  // the track off the model's offset arithmetic
  root: {
    marginTop: TRACK_TOP_GAP,
    position: 'relative',
    display: 'flow-root',
    contain: 'layout style paint',
  },
  unpinnedTrack: {
    background: 'none',
  },
  // height arrives inline from RESIZE_HANDLE_HEIGHT, which the model's offsets read
  resizeHandle: {
    position: 'relative',
  },
  trackLabelOffset: {
    position: 'relative',
    marginBottom: 8,
  },
  trackLabelOverlap: {
    position: 'absolute',
  },
  crashBanner: {
    position: 'relative',
    zIndex: 1,
  },
})

type LGV = LinearGenomeViewModel

// published after a requestAnimationFrame, and cleared on unmount
function useTrackLabelBand(model: LGV, trackId: string) {
  const [paper, setPaper] = useState<HTMLDivElement | null>(null)
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const [label, setLabel] = useState<HTMLDivElement | null>(null)
  useEffect(() => {
    if (paper && container && 'ResizeObserver' in window) {
      let token: number | undefined
      const publish = () => {
        token = requestAnimationFrame(() => {
          if (isAlive(model)) {
            const paperRect = paper.getBoundingClientRect()
            const band =
              container.getBoundingClientRect().top -
              paperRect.top -
              paper.clientTop
            model.setTrackLabelBand(trackId, band)
            model.setTrackLabelRight(
              trackId,
              label ? label.getBoundingClientRect().right - paperRect.left : 0,
            )
          }
        })
      }
      publish()
      const observer = new ResizeObserver(publish)
      observer.observe(paper)
      if (label) {
        observer.observe(label)
      }
      return () => {
        observer.disconnect()
        if (token !== undefined) {
          cancelAnimationFrame(token)
        }
        if (isAlive(model)) {
          model.setTrackLabelBand(trackId, 0)
          model.setTrackLabelRight(trackId, 0)
        }
      }
    }
    return undefined
  }, [paper, container, label, model, trackId])
  return { setPaper, setContainer, setLabel }
}

const TrackContainer = observer(function TrackContainer({
  model,
  track,
}: {
  model: LGV
  track: LinearGenomeViewTrack
}) {
  const { classes } = useStyles()
  const display = track.activeDisplay
  const { showTrackOutlines } = model
  const outlineOffset = showTrackOutlines ? TRACK_OUTLINE_BORDER : 0
  const trackLabelStyle =
    track.minimized ||
    (model.effectiveTrackLabels === 'overlapping' && !display.prefersOffset)
      ? classes.trackLabelOverlap
      : classes.trackLabelOffset
  const { setPaper, setContainer, setLabel } = useTrackLabelBand(
    model,
    track.trackId,
  )

  return (
    <Paper
      ref={setPaper}
      className={cx(classes.root, track.pinned ? null : classes.unpinnedTrack)}
      variant={showTrackOutlines ? 'outlined' : undefined}
      elevation={showTrackOutlines ? undefined : 0}
      onDragOver={event => {
        model.onTrackDragOver(track.id, event.clientY)
      }}
    >
      {track.pinned ? <Gridlines model={model} offset={outlineOffset} /> : null}
      {model.effectiveTrackLabels !== 'hidden' ? (
        <TrackLabel ref={setLabel} track={track} className={trackLabelStyle} />
      ) : null}
      <TrackOverlaySlot
        zIndex={100}
        overlayStyle={{ left: -outlineOffset }}
        labelBand={model.trackLabelBand(track)}
      >
        {/* keyed on the display: a swap must not re-render with the dead node in old props */}
        <ErrorBoundary
          key={display.id}
          FallbackComponent={e => (
            <div className={classes.crashBanner} data-gesture-owner="true">
              <ErrorBanner error={e.error} onReset={e.resetErrorBoundary} />
            </div>
          )}
        >
          <TrackRenderingContainer
            model={model}
            track={track}
            display={display}
            ref={setContainer}
          />
        </ErrorBoundary>
      </TrackOverlaySlot>
      <PaddingBlocks model={model} offset={outlineOffset} />
      <ResizeHandle
        data-testid={`trackResizeHandle-${model.id}-${track.trackId}`}
        style={{ height: RESIZE_HANDLE_HEIGHT }}
        value={display.height}
        onChange={height => display.resizeHeight(height - display.height)}
        onDoubleClick={() => {
          display.expandToContentHeight?.()
        }}
        onDragStart={() => {
          track.setResizing(true)
        }}
        onDragEnd={() => {
          track.setResizing(false)
        }}
        className={classes.resizeHandle}
      />
    </Paper>
  )
})

export default TrackContainer
