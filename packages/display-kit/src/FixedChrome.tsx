import { use, useEffect, useState } from 'react'

import { TrackOverlayContext, TrackOverlayPortal } from '@jbrowse/display-ui'
import { observer } from 'mobx-react'

import type React from 'react'

/**
 * Text and controls standing at a fixed place on the track, whatever region is
 * under them: lifted above the LGV's region separators (ADR-058), and clipped
 * to the display's box as its own sandbox clipped them.
 *
 * A display binds its wheel to its own DOM, which this layer has left, so a
 * wheel over a control goes back through where the layer would have stood: the
 * pileup still scrolls under a chip just clicked. Not a listener on the overlay
 * node, which the color key scrolls in.
 */
export const FixedChrome = observer(function FixedChrome({
  zIndex,
  children,
}: {
  zIndex?: number
  children: React.ReactNode
}) {
  const lifted = use(TrackOverlayContext) !== null
  const [home, setHome] = useState<HTMLElement | null>(null)
  const [layer, setLayer] = useState<HTMLElement | null>(null)
  useEffect(() => {
    if (!lifted || !home || !layer) {
      return undefined
    }
    const onWheel = (event: WheelEvent) => {
      event.stopPropagation()
      if (!home.dispatchEvent(new WheelEvent('wheel', event))) {
        event.preventDefault()
      }
    }
    layer.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      layer.removeEventListener('wheel', onWheel)
    }
  }, [lifted, home, layer])
  return (
    <>
      <span ref={setHome} hidden />
      <TrackOverlayPortal>
        <div
          ref={setLayer}
          style={{
            position: 'absolute',
            inset: 0,
            overflow: 'hidden',
            pointerEvents: 'none',
            zIndex,
          }}
        >
          {children}
        </div>
      </TrackOverlayPortal>
    </>
  )
})
