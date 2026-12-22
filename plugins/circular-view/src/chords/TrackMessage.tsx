import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { measureText, radToDeg } from '@jbrowse/core/util'
import { truncateToWidth } from '@jbrowse/core/util/measureText'
import { observer } from 'mobx-react'

import HatchCircle from './HatchCircle.tsx'

import type { MessageHost } from './types.ts'

const FONT_SIZE_PX = 14
const ADVICE_FONT_SIZE_PX = 12
const ADVICE_LINE_EM = 1.4

export interface MessageAction {
  label: string
  onClick: () => void
}

/** `text` broken between words into lines no wider than `maxWidthPx`. */
function wrapToWidth(text: string, maxWidthPx: number, fontPx: number) {
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const last = lines.at(-1)
    const joined = last === undefined ? word : `${last} ${word}`
    if (last === undefined || measureText(joined, fontPx) > maxWidthPx) {
      lines.push(word)
    } else {
      lines[lines.length - 1] = joined
    }
  }
  return lines
}

/**
 * What a chord track says in place of its chords, across the middle of the
 * circle (`messageAt`) and level at any rotation: its name and `text` cut to
 * one line, then its `actions`. `advice` draws between them where the message
 * is `alone` and the circle has the room, and is always on hover. Each track
 * with a message takes the `row` under the one before it.
 */
const TrackMessage = observer(function TrackMessage({
  model,
  row,
  text,
  advice = '',
  alone = false,
  actions,
  isError = false,
  disc = false,
}: {
  model: {
    trackName: string
    radiusPx: number
    view: MessageHost
  }
  row: number
  text: string
  advice?: string
  alone?: boolean
  actions: readonly MessageAction[]
  isError?: boolean
  disc?: boolean
}) {
  const palette = usePalette()
  const { radiusPx, trackName } = model
  const { offsetRadians, messageRoomPx: roomPx } = model.view
  const message = `${trackName}: ${text}`
  // the smaller size where that keeps the whole of it
  const fontSize =
    measureText(message, FONT_SIZE_PX) <= roomPx
      ? FONT_SIZE_PX
      : ADVICE_FONT_SIZE_PX
  const headline = truncateToWidth(message, roomPx, fontSize)
  const wrapped = alone
    ? wrapToWidth(advice, 0.8 * roomPx, ADVICE_FONT_SIZE_PX)
    : []
  const advicePx = wrapped.length * ADVICE_LINE_EM * ADVICE_FONT_SIZE_PX
  const adviceLines = advicePx <= 0.8 * radiusPx ? wrapped : []
  return (
    <g>
      <title>{[message, advice].filter(f => !!f).join('. ')}</title>
      <HatchCircle
        radius={radiusPx}
        fill={palette.error.light}
        hatchColor={palette.error.main}
        discOpacity={disc ? 0.35 : 0}
        textLine={row}
        textStyle={{
          fontSize: FONT_SIZE_PX,
          fill: isError ? palette.error.main : palette.text.primary,
          stroke: palette.background.paper,
          strokeWidth: 4,
          strokeLinejoin: 'round',
          paintOrder: 'stroke',
        }}
        textRotationDeg={-radToDeg(offsetRadians)}
        textXY={model.view.messageAt(
          adviceLines.length ? roomPx : measureText(headline, fontSize),
        )}
        text={
          <>
            <tspan
              x="0"
              dy={adviceLines.length ? -advicePx / 2 : undefined}
              fontSize={fontSize}
            >
              {headline}
            </tspan>
            {adviceLines.map(line => (
              <tspan
                key={line}
                x="0"
                dy={`${ADVICE_LINE_EM}em`}
                fontSize={ADVICE_FONT_SIZE_PX}
              >
                {line}
              </tspan>
            ))}
            {actions.map(({ label, onClick }, i) => (
              <tspan
                key={label}
                role="button"
                {...(i === 0 ? { x: '0', dy: '1.5em' } : { dx: '1em' })}
                style={{ textDecoration: 'underline', cursor: 'pointer' }}
                onClick={event => {
                  event.stopPropagation()
                  onClick()
                }}
              >
                {label}
              </tspan>
            ))}
          </>
        }
      />
    </g>
  )
})

export default TrackMessage
