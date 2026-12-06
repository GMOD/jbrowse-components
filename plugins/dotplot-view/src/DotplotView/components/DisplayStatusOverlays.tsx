import { ErrorBanner } from '@jbrowse/core/ui'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import {
  FileFixButton,
  firstFileFix,
} from '@jbrowse/display-kit/DisplayErrorBar'
import {
  ComparativeFetchStatus,
  ComparativeRefetchCorner,
} from '@jbrowse/synteny-core'
import { observer } from 'mobx-react'

import type { DotplotViewModel } from '../model.ts'

const useStyles = makeStyles()({
  // These overlays hang inside DotplotView's pointer-events:none layer (so the
  // canvas above the interaction layer doesn't swallow the drag), and
  // pointer-events inherits. ComparativeFetchStatus manages its own; the banner
  // below has a Retry button, which without this is drawn but not clickable.
  interactive: {
    pointerEvents: 'auto',
  },
})

// Per-display status over the shared canvas. The loading half is
// `ComparativeFetchStatus` and the refetch chip `ComparativeRefetchCorner`,
// the components the synteny level renders, so the two views show the same
// thing for the same state; the displays share one chip, as they share one
// canvas.
//
// The error banner stays here rather than moving into the shared component
// because the two views place it differently on purpose: one per display here,
// one combined with the level's GPU error over on the synteny side, where a
// single canvas serves the whole band. Each banner offers the LGV error bar's
// file fix, for an error `fileFixAction` recognizes.
const DisplayStatusOverlays = observer(function DisplayStatusOverlays({
  model,
}: {
  model: DotplotViewModel
}) {
  const { classes } = useStyles()
  const { dotplotDisplays } = model
  return (
    <>
      {dotplotDisplays.map(display => {
        const fileFix = firstFileFix([display])
        return (
          <div key={display.id}>
            {display.error ? (
              // `onReset` is the display's own `reload()` (FetchMixin's), not a
              // page refresh. See DISPLAYCHROME.md §"The retry contract".
              <div className={classes.interactive}>
                <ErrorBanner
                  error={display.error}
                  extraAction={
                    fileFix ? <FileFixButton fileFix={fileFix} /> : null
                  }
                  onReset={() => {
                    display.reload()
                  }}
                />
              </div>
            ) : null}
            <ComparativeFetchStatus display={display} />
          </div>
        )
      })}
      <ComparativeRefetchCorner displays={dotplotDisplays} />
    </>
  )
})

export default DisplayStatusOverlays
