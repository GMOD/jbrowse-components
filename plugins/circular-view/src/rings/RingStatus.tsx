import { useDelayedFlag } from '@jbrowse/core/ui/LoadingOverlay'
import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { clamp, measureText, progressLabel } from '@jbrowse/core/util'
import { truncateToWidth } from '@jbrowse/core/util/measureText'
import { errorRetry } from '@jbrowse/display-kit/chromeOverlaySlots'
import { tooLargeBannerText } from '@jbrowse/display-ui'
import { observer } from 'mobx-react'

import { longestOnScreen, turnsOnScreen } from '../CircularView/onScreen.ts'
import { onBottomHalf } from '../CircularView/rulerLabels.ts'
import { middleLineArcPath } from './RingOverlay.tsx'

import type { CircleInBox } from '../CircularView/onScreen.ts'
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

/**
 * Where a ring's line is centred and the turn it may take: as near the top of
 * the screen as the ring's stretch in `box` allows, or in the middle of its
 * longest one where a zoom leaves the top off screen.
 */
function statusPlace(
  radiusPx: number,
  offsetRadians: number,
  box: CircleInBox | undefined,
) {
  // turned to start at the bottom, so that no stretch breaks at the top
  const bottom = Math.PI / 2
  const top = Math.PI
  const whole = { startRadians: 0, endRadians: 2 * Math.PI }
  const onScreen = box
    ? turnsOnScreen({ ...box, offsetRadians: bottom }, radiusPx, FONT_SIZE_PX)
    : [whole]
  const { startRadians, endRadians } =
    onScreen.find(t => t.startRadians <= top && top <= t.endRadians) ??
    longestOnScreen(whole, onScreen) ??
    whole
  const roomRadians = Math.min(LINE_RADIANS, endRadians - startRadians)
  const middle = clamp(
    top,
    startRadians + roomRadians / 2,
    endRadians - roomRadians / 2,
  )
  return { radians: middle + bottom - offsetRadians, roomRadians }
}

const RingStatusLine = observer(function RingStatusLine({
  ring,
  trackName,
  offsetRadians,
  idPrefix,
  box,
}: {
  ring: Ring
  trackName: string
  offsetRadians: number
  idPrefix: string
  box: CircleInBox | undefined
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
  const { radians, roomRadians } = statusPlace(radiusPx, offsetRadians, box)
  const roomPx = roomRadians * radiusPx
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
          { radians, turn, radiusPx },
          onBottomHalf(radians, offsetRadians),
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
    zoomBox?: CircleInBox
  }
}) {
  const { ringHost, offsetRadians, id, zoomBox } = model
  return ringHost.rings.map(ring => (
    <RingStatusLine
      key={ring.display.id}
      ring={ring}
      trackName={model.trackNameOf(ring.display.id)}
      offsetRadians={offsetRadians}
      idPrefix={`ring-${id}-${ring.display.id}`}
      box={zoomBox}
    />
  ))
})
