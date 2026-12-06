import DisplayBackgroundProgress from '@jbrowse/display-kit/DisplayBackgroundProgress'
import DisplayLoadingOverlay from '@jbrowse/display-kit/DisplayLoadingOverlay'
import { LoadingSlot } from '@jbrowse/display-kit/chromeOverlaySlots'
import { useChromeOverlayOverride } from '@jbrowse/display-ui'
import { observer } from 'mobx-react'

import type { DisplayChromeOverlays } from '@jbrowse/display-ui'

/**
 * What the shared status reads: `ComparativeFetchMixin`'s `loading` and
 * `refetching`, plus the status channel. The last three are the overlay's two
 * buttons, required here where the loading slot has them optional,
 * so a display cannot lose its Cancel and Retry by composing the wrong thing.
 */
export interface ComparativeStatusModel {
  loading: boolean
  refetching: boolean
  statusMessage?: string
  statusProgress?: number
  fetchCanceled: boolean
  cancelFetchByUser: () => void
  reload: () => void
}

// JBrowse's own look: the LGV chrome's two bindings.
const muiStatus: Pick<DisplayChromeOverlays, 'Loading' | 'BackgroundProgress'> =
  {
    Loading: DisplayLoadingOverlay,
    BackgroundProgress: DisplayBackgroundProgress,
  }

function useStatusOverlays() {
  return useChromeOverlayOverride() ?? muiStatus
}

/**
 * The per-display first-load overlay for the two comparative views, in one
 * component so they cannot drift on what a first load looks like.
 *
 * The overlay is mounted unconditionally and gates on `visible` itself: its
 * anti-flash delay is component state, so mounting it only while loading would
 * restart the timer on every activation. `immediate` because `loading` is
 * `!fetchLanded`, always a first load with nothing on screen to flash over.
 *
 * A refetch's chip is not here: the displays share one canvas, so they share
 * one chip, `ComparativeRefetchCorner`. Nor is the error banner. Dotplot
 * raises one per display; synteny stacks every display's error with the
 * level's GPU error into one banner on the shared canvas, whose Retry has to
 * undo whichever failed. `loading` and `refetching` both subtract `error` on
 * the model, so an errored display renders neither.
 *
 * The overlay goes through the bring-your-own seam, as `Loading` in
 * `DisplayChromeOverlays`.
 */
const ComparativeFetchStatus = observer(function ComparativeFetchStatus({
  display,
}: {
  display: ComparativeStatusModel
}) {
  const { Loading } = useStatusOverlays()
  return (
    <LoadingSlot
      model={display}
      Loading={Loading}
      visible={display.loading}
      immediate
    />
  )
})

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
export const ComparativeRefetchCorner = observer(
  function ComparativeRefetchCorner({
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
  },
)

export default ComparativeFetchStatus
