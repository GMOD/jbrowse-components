import { observer } from 'mobx-react'

import type { LinearGenomeViewModel } from '../index.ts'

// not display:none, visibility:hidden or aria-hidden, which remove it from the a11y tree
const visuallyHidden = {
  position: 'absolute',
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  border: 0,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
} as const

/**
 * Read `coarseVisibleLocStrings`, never `visibleLocStrings`: per-frame changes
 * would flood the screen reader's announcement queue.
 */
const NavigationAnnouncer = observer(function NavigationAnnouncer({
  model,
}: {
  model: LinearGenomeViewModel
}) {
  const { coarseVisibleLocStrings, coarseTotalBpDisplayStr } = model
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      style={visuallyHidden}
    >
      {coarseVisibleLocStrings
        ? `${coarseVisibleLocStrings} (${coarseTotalBpDisplayStr})`
        : ''}
    </div>
  )
})

export default NavigationAnnouncer
