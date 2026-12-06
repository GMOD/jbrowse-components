import DisplayBackgroundProgress from '@jbrowse/display-kit/DisplayBackgroundProgress'
import { useChromeOverlayOverride } from '@jbrowse/display-ui'
import { observer } from 'mobx-react'

import type { ComparativeStatusModel } from './ComparativeFetchStatus.tsx'
import type { DisplayChromeOverlays } from '@jbrowse/display-ui'

// JBrowse's own look: the LGV chrome's binding.
const muiStatus: Pick<DisplayChromeOverlays, 'BackgroundProgress'> = {
  BackgroundProgress: DisplayBackgroundProgress,
}

function useStatusOverlays() {
  return useChromeOverlayOverride() ?? muiStatus
}

function refetchStatus(refetching: readonly ComparativeStatusModel[]) {
  const [only] = refetching
  const progresses = refetching.flatMap(d =>
    d.statusProgress === undefined ? [] : [d.statusProgress],
  )
  return only && refetching.length === 1
    ? { message: only.statusMessage, progress: only.statusProgress }
    : {
        message: `Loading ${refetching.length} tracks`,
        progress: progresses.length ? Math.min(...progresses) : undefined,
      }
}

/**
 * One chip per shared canvas, in its bottom-right corner, standing for every
 * display refetching on it. The displays of a view or a synteny level refetch
 * together, so a chip each stacked identical copies, and a stack on a short
 * synteny band climbed into the row above. One display refetching shows its
 * own status; several show their count and the least progress any reports.
 *
 * The corner the chip's contract says the chrome owns: a set's
 * `BackgroundProgress` is in-flow, and no LGV chrome is here to place it.
 */
const ComparativeRefetchCorner = observer(function ComparativeRefetchCorner({
  displays,
}: {
  displays: readonly ComparativeStatusModel[]
}) {
  const { BackgroundProgress } = useStatusOverlays()
  const refetching = displays.filter(d => d.refetching)
  const { message, progress } = refetchStatus(refetching)
  return refetching.length ? (
    <div
      style={{
        position: 'absolute',
        bottom: 2,
        right: 2,
        display: 'flex',
        pointerEvents: 'none',
      }}
    >
      <BackgroundProgress message={message} progress={progress} />
    </div>
  ) : null
})

export default ComparativeRefetchCorner
