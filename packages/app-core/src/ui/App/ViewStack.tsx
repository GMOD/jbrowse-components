import { Fragment, useRef, useState } from 'react'

import {
  SCROLL_PORT_HEIGHT_VAR,
  useScrollPortOverflow,
} from '@jbrowse/core/util/hooks'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { observer } from 'mobx-react'

import ViewContainer from './ViewContainer.tsx'
import ZoomConnector from './ZoomConnector.tsx'
import { useFitTracks } from './useFitTracks.ts'

import type { WorkspaceSessionType } from './types.ts'
import type { AbstractViewModel } from '@jbrowse/core/util'

// What the trailing space is *for*, which is what sets it: `ViewHeader` brings a
// newly-added view in with `scrollIntoView({ block: 'center' })`, and centering
// the last view needs half a port of room below it. Half the port is therefore
// the amount that makes that gesture reach, and any more is room to scroll the
// content off its own surface.
//
// It is scrollable room rather than content, so anything measuring how tall the
// session is discounts it by its `view-stack-overscroll` testid — `overflow` in
// jbApi does, and a filmed take paid for that: counted as content, it told
// `jb.fitToWindow` the session was 300px taller than it was, and the dotplot
// absorbing the cut came out a third of the height that fit.
//
// Capped, because half a port stops being a courtesy on a tall screen. Half the
// port, not a flat 300px, is what holds in a short cell: a 2x2 grid's cell can
// be under 600px, and a flat 300px let a view be dragged nearly clear of it.
const MAX_OVERSCROLL = 300

const useStyles = makeStyles()({
  // holds the first and last view's margins, so its height is what the views
  // take of the port
  views: {
    display: 'flow-root',
  },
  // trailing space so the last view can scroll up past the bottom of a
  // container that would otherwise clip its lower edge.
  //
  // Rendered only once the views themselves overflow, and that is what makes
  // the port's scrollbar honest: kept unconditionally, this alone overflowed
  // the port, so every session — a single short view included — scrolled into
  // nothing and drew a scrollbar saying so. It is outside the measured element
  // for the same reason (see `useScrollPortOverflow`).
  spacer: {
    height: `min(${MAX_OVERSCROLL}px, calc(var(${SCROLL_PORT_HEIGHT_VAR}, 100vh) / 2))`,
  },
})

const ViewStack = observer(function ViewStack({
  views,
  session,
}: {
  views: AbstractViewModel[]
  session: WorkspaceSessionType
}) {
  const { classes } = useStyles()
  const viewsRef = useRef<HTMLDivElement>(null)
  const scrollable = useScrollPortOverflow(viewsRef)
  useFitTracks(viewsRef, views, session)

  // View ids present at first render: these arrived with the page (session
  // restore / initial load), so they must not steal scroll when they mount. A
  // view whose id isn't in this set was added later and auto-scrolls into view.
  const [initialViewIds] = useState(() => new Set(views.map(v => v.id)))

  return (
    <>
      <div ref={viewsRef} className={classes.views}>
        {views.map((view, idx) => {
          const upper = views[idx - 1]
          return (
            <Fragment key={view.id}>
              {upper ? <ZoomConnector upper={upper} lower={view} /> : null}
              <ViewContainer
                view={view}
                session={session}
                scrollOnMount={!initialViewIds.has(view.id)}
              />
            </Fragment>
          )
        })}
      </div>
      {scrollable ? (
        <div className={classes.spacer} data-testid="view-stack-overscroll" />
      ) : null}
    </>
  )
})

export default ViewStack
