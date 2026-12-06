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

/**
 * The per-display fetch status for the two comparative views, in one component
 * so they cannot drift on what a first load looks like.
 *
 * The overlay is mounted unconditionally and gates on `visible` itself: its
 * anti-flash delay is component state, so mounting it only while loading would
 * restart the timer on every activation. `immediate` because `loading` is
 * `!fetchLanded`, always a first load with nothing on screen to flash over.
 *
 * The error banner is not here. Dotplot raises one per display; synteny stacks
 * every display's error with the level's GPU error into one banner on the
 * shared canvas, whose Retry has to undo whichever failed. `loading` and
 * `refetching` both subtract `error` on the model, so an errored display
 * renders neither of these.
 *
 * Both states go through the bring-your-own seam: they are two of the five
 * `DisplayChromeOverlays` entries.
 */
const ComparativeFetchStatus = observer(function ComparativeFetchStatus({
  display,
}: {
  display: ComparativeStatusModel
}) {
  const { Loading, BackgroundProgress } =
    useChromeOverlayOverride() ?? muiStatus
  const { loading, refetching } = display
  return (
    <>
      <LoadingSlot
        model={display}
        Loading={Loading}
        visible={loading}
        immediate
      />
      {refetching ? (
        // The corner the chip's contract says the chrome owns: a set's
        // `BackgroundProgress` is in-flow, and no LGV chrome is here to place
        // it. A flex box, so the Material chip's `z-index` holds as it does
        // in the LGV corner.
        <div
          data-testid="comparative-status-corner"
          style={{
            position: 'absolute',
            bottom: 2,
            right: 2,
            display: 'flex',
            pointerEvents: 'none',
          }}
        >
          <BackgroundProgress
            message={display.statusMessage}
            progress={display.statusProgress}
          />
        </div>
      ) : null}
    </>
  )
})

export default ComparativeFetchStatus
