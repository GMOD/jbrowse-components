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

// JBrowse's own look: the LGV chrome's binding.
const muiStatus: Pick<DisplayChromeOverlays, 'Loading'> = {
  Loading: DisplayLoadingOverlay,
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

export default ComparativeFetchStatus
