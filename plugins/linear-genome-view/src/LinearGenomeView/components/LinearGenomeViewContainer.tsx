import { useRef } from 'react'

import { VIEW_HEADER_HEIGHT } from '@jbrowse/core/ui'
import { getSession } from '@jbrowse/core/util'
import {
  LGV_HEADER_HEIGHT_VAR,
  SCROLL_PORT_HEIGHT_VAR,
  VIEW_HEADER_HEIGHT_VAR,
  useChromeHeightVar,
  useFocusOnInteraction,
} from '@jbrowse/core/util/hooks'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { useWheelZoom } from '@jbrowse/core/util/usePanZoom'
import Paper from '@mui/material/Paper'
import { observer } from 'mobx-react'

import { stickyChromeTops } from '../stickyChrome.ts'
import Header from './Header.tsx'
import MiniControls from './MiniControls.tsx'
import NavigationAnnouncer from './NavigationAnnouncer.tsx'
import NoTracksActiveButton from './NoTracksActiveButton.tsx'
import ResizeAllTracksHandle from './ResizeAllTracksHandle.tsx'
import Rubberband from './Rubberband.tsx'
import TrackContainer from './TrackContainer.tsx'
import TracksContainer from './TracksContainer.tsx'

import type { LinearGenomeViewModel } from '../index.ts'
import type { LinearDisplayModel } from '@jbrowse/display-kit/types'

const useStyles = makeStyles()(theme => ({
  header: {
    background: theme.palette.background.paper,
    // measured: the header grows with its content
    top: `var(${VIEW_HEADER_HEIGHT_VAR}, ${VIEW_HEADER_HEIGHT}px)`,
    zIndex: 850,
  },
  pinnedTracks: {
    position: 'sticky',
    zIndex: 3,
    overflowY: 'auto',
  },
  rel: {
    position: 'relative',
  },
}))

const LinearGenomeViewContainer = observer(function LinearGenomeViewContainer({
  model,
}: {
  model: LinearGenomeViewModel
}) {
  const {
    pinnedTracks,
    stickyViewHeaders,
    headerHeight,
    tracks,
    unpinnedTracks,
    hideHeader,
  } = model
  const stickyTops = stickyChromeTops({ stickyViewHeaders, headerHeight })
  const headerRef = useRef<HTMLDivElement>(null)
  useChromeHeightVar(headerRef, LGV_HEADER_HEIGHT_VAR)
  const { classes } = useStyles()
  const session = getSession(model)
  const ref = useRef<HTMLDivElement>(null)
  // the wheel binds to the tracks only, leaving the header to scroll the page
  const tracksRef = useRef<HTMLDivElement>(null)
  useWheelZoom(tracksRef, model)
  useFocusOnInteraction(ref, () => {
    session.setFocusedViewId?.(model.id)
  })

  return (
    <>
      <div
        data-testid={`linear-genome-view-${model.id}`}
        className={classes.rel}
        ref={ref}
        onMouseLeave={() => {
          session.setHovered(undefined)
        }}
        onMouseMove={event => {
          const { left } = event.currentTarget.getBoundingClientRect()
          const hoverPosition = model.pxToBp(event.clientX - left)
          const hoverFeature = tracks
            .flatMap((t): LinearDisplayModel[] => t.displays)
            .map(d => d.hoveredFeature)
            .find(Boolean)
          session.setHovered({ hoverPosition, hoverFeature, viewId: model.id })
        }}
      >
        <NavigationAnnouncer model={model} />
        <div
          ref={headerRef}
          data-testid={`lgv-header-${model.id}`}
          className={classes.header}
          style={{ position: stickyViewHeaders ? 'sticky' : undefined }}
        >
          <Header model={model} />
          {hideHeader ? <MiniControls model={model} /> : null}
        </div>
        <div ref={tracksRef}>
          {model.scalebarOnly ? (
            <Rubberband model={model} />
          ) : (
            <TracksContainer model={model}>
              {!tracks.length ? (
                <NoTracksActiveButton model={model} />
              ) : (
                <>
                  {pinnedTracks.length ? (
                    <Paper
                      elevation={2}
                      data-testid="pinned-tracks"
                      className={classes.pinnedTracks}
                      style={{
                        top: stickyTops.pinnedTracks,
                        maxHeight: `calc(var(${SCROLL_PORT_HEIGHT_VAR}, 100vh) - ${stickyTops.pinnedTracks})`,
                      }}
                    >
                      {pinnedTracks.map(track => (
                        <TrackContainer
                          key={track.id}
                          model={model}
                          track={track}
                        />
                      ))}
                    </Paper>
                  ) : null}
                  {unpinnedTracks.map(track => (
                    <TrackContainer
                      key={track.id}
                      model={model}
                      track={track}
                    />
                  ))}
                  <ResizeAllTracksHandle model={model} />
                </>
              )}
            </TracksContainer>
          )}
        </div>
      </div>
    </>
  )
})

export default LinearGenomeViewContainer
