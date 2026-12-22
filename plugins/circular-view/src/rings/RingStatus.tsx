import { useDelayedFlag } from '@jbrowse/core/ui/LoadingOverlay'
import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { measureText, progressLabel } from '@jbrowse/core/util'
import { truncateToWidth } from '@jbrowse/core/util/measureText'
import { errorRetry } from '@jbrowse/display-kit/chromeOverlaySlots'
import { tooLargeBannerText } from '@jbrowse/display-ui'
import { observer } from 'mobx-react'

import { middleLineArcPath } from './RingOverlay.tsx'

import type { Ring } from './ringHost.ts'
import type { DisplayPhase } from '@jbrowse/render-core/displayPhase'

const FONT_SIZE_PX = 11

const LOADING_DELAY_MS = 250

interface StatusDisplay {
  displayPhase: DisplayPhase
  regionTooLargeReason?: string
  tooLargeStatus?: { axis?: 'bytes' | 'density' }
  error?: unknown
  renderError?: unknown
  statusMessage?: string
  statusProgress?: number
  forceLoad?: () => void
  reload?: () => void
}

function hasPhase(display: object): display is StatusDisplay {
  return 'displayPhase' in display
}

// No `canceled` branch: nothing in the circular view can cancel a ring's fetch.
function ringStatus(display: StatusDisplay) {
  const phase = display.displayPhase
  if (phase === 'loading') {
    const label = progressLabel(
      display.statusMessage || 'Loading',
      display.statusProgress,
    )
    return {
      text: label,
      short: label,
      action: undefined,
      actionLabel: '',
      isError: false,
    }
  }
  if (phase === 'tooLarge') {
    return {
      text: tooLargeBannerText(display.regionTooLargeReason ?? '', {
        zoomCanRelease: display.tooLargeStatus?.axis !== 'bytes',
        release: 'Show fewer chromosomes to see this track',
      }),
      short: display.regionTooLargeReason || 'Too much data to show',
      action: display.forceLoad,
      actionLabel: 'click to force load',
      isError: false,
    }
  }
  if (phase === 'error' || phase === 'renderError') {
    const message = String(
      phase === 'error' ? display.error : display.renderError,
    )
    return {
      text: message,
      short: message,
      action: phase === 'error' ? errorRetry(display) : undefined,
      actionLabel: 'click to retry',
      isError: true,
    }
  }
  return undefined
}

/**
 * Whether a ring's display settled too large to draw, so an export has no
 * strip for it.
 */
export function ringTooLarge(display: object) {
  return hasPhase(display) && display.displayPhase === 'tooLarge'
}

// the turn a line may take before its ends tip too far over to read
const LINE_RADIANS = 2

const RingStatusLine = observer(function RingStatusLine({
  ring,
  trackName,
  offsetRadians,
  idPrefix,
}: {
  ring: Ring
  trackName: string
  offsetRadians: number
  idPrefix: string
}) {
  const palette = usePalette()
  const { display, innerPx, outerPx } = ring
  const phased = hasPhase(display)
  const loading = phased && display.displayPhase === 'loading'
  const loadingShown = useDelayedFlag(loading, LOADING_DELAY_MS)
  const status = phased ? ringStatus(display) : undefined
  if (!status || (loading && !loadingShown)) {
    return null
  }
  const { text, short, action, actionLabel, isError } = status
  const radiusPx = (innerPx + outerPx) / 2
  const doing = action ? ` (${actionLabel})` : ''
  const roomPx = LINE_RADIANS * radiusPx
  const besidePx = roomPx - measureText(doing, FONT_SIZE_PX)
  const message = `${trackName}: ${short}`
  // a ring too small for its track's name and what a click does says the first
  const line =
    measureText(trackName, FONT_SIZE_PX) <= besidePx
      ? truncateToWidth(message, besidePx, FONT_SIZE_PX) + doing
      : truncateToWidth(message, roomPx, FONT_SIZE_PX)
  const turn = measureText(line, FONT_SIZE_PX) / radiusPx
  const id = `${idPrefix}-status`
  return (
    <g data-testid="ring-status">
      <circle
        r={radiusPx}
        fill="none"
        stroke={isError ? palette.error.light : palette.action.hover}
        strokeOpacity={isError ? 0.35 : 1}
        strokeWidth={outerPx - innerPx}
        pointerEvents="none"
      />
      <path
        id={id}
        d={middleLineArcPath(
          { radians: -Math.PI / 2 - offsetRadians, turn, radiusPx },
          false,
          FONT_SIZE_PX,
        )}
        fill="none"
      />
      <text
        fontSize={FONT_SIZE_PX}
        fill={isError ? palette.error.main : palette.text.secondary}
        style={action ? { cursor: 'pointer' } : undefined}
        pointerEvents={action ? 'auto' : 'none'}
        onPointerDown={event => {
          if (action) {
            event.stopPropagation()
          }
        }}
        onClick={event => {
          if (action) {
            event.stopPropagation()
            action()
          }
        }}
      >
        <textPath xlinkHref={`#${id}`} startOffset="50%" textAnchor="middle">
          {line}
        </textPath>
        <title>{`${trackName}: ${text}`}</title>
      </text>
    </g>
  )
})

/**
 * A ring whose display is loading, gated or failed says so in its band by its
 * track's name, since a ring carries no label of its own. The linear track's
 * scrim and banner live in the hidden strip the ring is warped from, so neither
 * reaches the circle.
 *
 * A density gate releases when fewer chromosomes refit the circle to fewer bp
 * per px. A byte gate is the costliest region's, and a ring's regions are what
 * the circle shows whatever the zoom, so neither a zoom nor dropping other
 * chromosomes moves it: that ring offers only force load.
 */
export const RingStatus = observer(function RingStatus({
  model,
}: {
  model: {
    id: string
    offsetRadians: number
    ringHost: { rings: readonly Ring[] }
    trackNameOf: (displayId: string) => string
  }
}) {
  const { ringHost, offsetRadians, id } = model
  return ringHost.rings.map(ring => (
    <RingStatusLine
      key={ring.display.id}
      ring={ring}
      trackName={model.trackNameOf(ring.display.id)}
      offsetRadians={offsetRadians}
      idPrefix={`ring-${id}-${ring.display.id}`}
    />
  ))
})
