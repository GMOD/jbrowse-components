import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { radToDeg } from '@jbrowse/core/util'
import { truncateToWidth } from '@jbrowse/core/util/measureText'
import { observer } from 'mobx-react'

import HatchCircle from './HatchCircle.tsx'

const FONT_SIZE_PX = 14

// a line's room, short of the diameter since a second track's message sits
// below the middle
const LINE_RADII = 1.8

/**
 * A chord track that failed, named across the middle of the circle. The red
 * disc behind it stays off a circle where another track's chords drew
 * (`overChords`).
 */
const DisplayError = observer(function DisplayError({
  model,
  line,
  overChords,
  onClick,
  onRetry,
}: {
  model: {
    trackName: string
    displayError: unknown
    radiusPx: number
    view: { offsetRadians: number }
  }
  line: number
  overChords: boolean
  onClick: () => void
  onRetry?: () => void
}) {
  const palette = usePalette()
  const message = `${model.trackName}: ${String(model.displayError)}`
  return (
    <g
      style={{ cursor: 'pointer' }}
      onClick={event => {
        event.stopPropagation()
        onClick()
      }}
    >
      <title>{message}</title>
      <HatchCircle
        radius={model.radiusPx}
        fill={palette.error.light}
        hatchColor={palette.error.main}
        discOpacity={line === 0 && !overChords ? 0.35 : 0}
        textLine={line}
        textStyle={{
          fontSize: FONT_SIZE_PX,
          fill: palette.error.main,
          stroke: palette.background.paper,
          strokeWidth: 4,
          strokeLinejoin: 'round',
          paintOrder: 'stroke',
        }}
        textRotationDeg={-radToDeg(model.view.offsetRadians)}
        text={
          <>
            <tspan x="0">
              {truncateToWidth(
                message,
                LINE_RADII * model.radiusPx,
                FONT_SIZE_PX,
              )}
            </tspan>
            <tspan x="0" dy="1.5em" style={{ textDecoration: 'underline' }}>
              Details
            </tspan>
            {onRetry ? (
              <tspan
                dx="1em"
                data-testid="chord_retry"
                style={{ textDecoration: 'underline' }}
                onClick={event => {
                  event.stopPropagation()
                  onRetry()
                }}
              >
                Retry
              </tspan>
            ) : null}
          </>
        }
      />
    </g>
  )
})

export default DisplayError
