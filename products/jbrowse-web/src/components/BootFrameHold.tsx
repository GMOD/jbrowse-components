import { useEffect, useState } from 'react'

import { viewLoading } from '@jbrowse/core/ui/AppReadyMarker'
import { observer } from 'mobx-react'

import { bootFrameDrawn, useBootShell } from '../bootShell.ts'

import type { AbstractSessionModel } from '@jbrowse/core/util'

// A load slower than this says what it is waiting on, which the frame covers
const MAX_HOLD_MS = 2500

function Hold() {
  useBootShell()
  return null
}

/**
 * Keeps the frame index.html drew for a link over the app until the view has
 * its tracks. Without it the app's first commit swaps the frame for a small
 * "Loading" box, then a bare header, then the tracks the frame already showed.
 */
const BootFrameHold = observer(function BootFrameHold({
  session,
}: {
  session: AbstractSessionModel
}) {
  const [holding, setHolding] = useState(bootFrameDrawn)
  useEffect(() => {
    const id = setTimeout(() => {
      setHolding(false)
    }, MAX_HOLD_MS)
    return () => {
      clearTimeout(id)
    }
  }, [])
  const { views } = session
  const waiting = views.some(
    v => !session.isViewHidden?.(v.id) && viewLoading(v),
  )
  return holding && (views.length === 0 || waiting) ? <Hold /> : null
})

export default BootFrameHold
