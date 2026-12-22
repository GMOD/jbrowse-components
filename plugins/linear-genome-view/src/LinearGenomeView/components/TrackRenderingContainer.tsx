import { Suspense } from 'react'

import { LoadingOverlay } from '@jbrowse/core/ui'
import { coarseStripHTML, getSession } from '@jbrowse/core/util'
import { getTrackName } from '@jbrowse/core/util/tracks'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { TrackOverlayPortal } from '@jbrowse/display-ui'
import { observer } from 'mobx-react'

import { TRACK_OUTLINE_BORDER } from '../consts.ts'

import type { LinearGenomeViewModel, LinearGenomeViewTrack } from '../index.ts'
import type { LinearDisplayModel } from '@jbrowse/display-kit/types'

const useStyles = makeStyles()({
  // the -1 left offset is applied inline, conditional like the border; check feature
  // alignment in the breakpoint split view if changing
  renderingComponentContainer: {
    position: 'absolute',
    height: '100%',
    width: '100%',
  },

  // no `overflow` here: it adds a scroll container that can scroll silently.
  // `contain: strict` clips, and its paint isolation is load-bearing (ADR-058).
  trackRenderingContainer: {
    whiteSpace: 'nowrap',
    position: 'relative',
    background: 'none',
    contain: 'strict',
  },
})

type LGV = LinearGenomeViewModel

// own observer so a settled locus does not re-render every track.
// `figure`, not `img`, which would hide inline buttons from assistive tech.
const TrackDisplayRegion = observer(function TrackDisplayRegion({
  model,
  track,
  children,
  ...divProps
}: {
  model: LGV
  track: LinearGenomeViewTrack
  children: React.ReactNode
} & React.ComponentPropsWithRef<'div'>) {
  const trackName = coarseStripHTML(
    getTrackName(track.configuration, getSession(track)),
  )
  const loc = model.coarseVisibleLocStrings
  return (
    <div
      {...divProps}
      role="figure"
      aria-label={
        loc ? `${trackName} track, showing ${loc}` : `${trackName} track`
      }
    >
      {children}
    </div>
  )
})

const TrackRenderingContainer = observer(function TrackRenderingContainer({
  model,
  track,
  display,
  ref,
}: {
  model: LGV
  track: LinearGenomeViewTrack
  display: LinearDisplayModel
  ref?: React.Ref<HTMLDivElement>
}) {
  const { classes } = useStyles()
  const { RenderingComponent, DisplayBlurb } = display
  const { showTrackOutlines } = model
  const trackId = track.trackId
  const minimized = track.minimized

  return (
    <div
      ref={ref}
      className={classes.trackRenderingContainer}
      style={{
        height: model.trackHeight(track),
      }}
      data-testid={`trackRenderingContainer-${model.id}-${trackId}`}
    >
      {!minimized ? (
        <>
          <TrackDisplayRegion
            model={model}
            track={track}
            className={classes.renderingComponentContainer}
            style={{ left: showTrackOutlines ? -TRACK_OUTLINE_BORDER : 0 }}
          >
            <Suspense
              fallback={
                <TrackOverlayPortal>
                  <LoadingOverlay isVisible immediate />
                </TrackOverlayPortal>
              }
            >
              <RenderingComponent
                model={display}
                onHorizontalScroll={model.horizontalScroll}
              />
            </Suspense>
          </TrackDisplayRegion>

          {DisplayBlurb ? (
            <div
              style={{
                position: 'absolute',
                left: 0,
                top: display.height - 20,
              }}
            >
              <DisplayBlurb model={display} />
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  )
})

export default TrackRenderingContainer
