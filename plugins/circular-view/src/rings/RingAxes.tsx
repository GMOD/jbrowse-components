import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { polarToCartesian, radToDeg } from '@jbrowse/core/util'
import { SvgHaloText, TEXT_BASELINE_RATIO } from '@jbrowse/display-ui'
import { observer } from 'mobx-react'

import {
  inBoth,
  longestOnScreen,
  turnsOnScreen,
} from '../CircularView/onScreen.ts'
import { ringAxisTicks } from './ringHost.ts'

import type { CircleInBox } from '../CircularView/onScreen.ts'
import type { Ring } from './ringHost.ts'

const TICK_PX = 4
// how far inside the box an axis a zoom moved stands, for its labels
const AXIS_INSET_PX = 40
const LABEL_FONT_PX = 9
const LABEL_BASELINE_DROP_PX = LABEL_FONT_PX * (TEXT_BASELINE_RATIO - 0.5)

/**
 * The angle the axes stand at: the gap before the first slice, or where a zoom
 * has carried that out of `box`, the start of the rings' stretch on screen.
 */
function axisAngle(
  gapAngle: number,
  rings: readonly Ring[],
  box: CircleInBox | undefined,
) {
  const outerPx = rings[0]?.outerPx
  const innerPx = rings.at(-1)?.innerPx
  if (!box || outerPx === undefined || innerPx === undefined) {
    return gapAngle
  }
  const at = (radiusPx: number) => turnsOnScreen(box, radiusPx, AXIS_INSET_PX)
  const whole = inBoth(at(outerPx), at(innerPx))
  // rings deeper than the box is wide are never on it from rim to rim
  const onScreen = whole.length > 0 ? whole : at((outerPx + innerPx) / 2)
  const gapTurn = gapAngle + 2 * Math.PI
  return onScreen.some(
    t => t.startRadians <= gapTurn && gapTurn <= t.endRadians,
  )
    ? gapAngle
    : (longestOnScreen({ startRadians: 0, endRadians: 2 * Math.PI }, onScreen)
        ?.startRadians ?? gapAngle)
}

/**
 * Each quantitative ring's y axis, drawn radially in the gap before the first
 * slice. A ring closed on itself has no gap, so there the axis sits on the
 * origin, over the data, as one a zoom has moved does (`axisAngle`). Drawn in
 * the figure's rotated frame; the labels turn back so they stay level on
 * screen.
 */
export const RingAxes = observer(function RingAxes({
  model,
  box,
}: {
  box?: CircleInBox
  model: {
    ringHost: { rings: readonly Ring[] }
    offsetRadians: number
    staticSlices: readonly { endRadians: number }[]
  }
}) {
  const palette = usePalette()
  const { ringHost, offsetRadians, staticSlices } = model
  const angle = axisAngle(
    ((staticSlices.at(-1)?.endRadians ?? 0) - 2 * Math.PI) / 2,
    ringHost.rings,
    box,
  )
  const [tx, ty] = [Math.sin(angle), -Math.cos(angle)]
  const labelAnchor =
    Math.cos(angle + offsetRadians - Math.PI / 2) < 0 ? 'end' : 'start'
  const fg = palette.text.secondary
  const bg = palette.background.paper
  const rotation = -radToDeg(offsetRadians)
  const axes = ringHost.rings
    .map(ring => ({ ring, ticks: ringAxisTicks(ring) }))
    .filter(({ ticks }) => ticks.length > 0)
  return axes.length ? (
    <g data-testid="ring-axes">
      {axes.map(({ ring, ticks }) => {
        const [outerX, outerY] = polarToCartesian(ring.outerPx, angle)
        const [innerX, innerY] = polarToCartesian(ring.innerPx, angle)
        return (
          <g key={ring.display.id}>
            <line x1={outerX} y1={outerY} x2={innerX} y2={innerY} stroke={fg} />
            {ticks.map(({ radius, label }) => {
              const [x, y] = polarToCartesian(radius, angle)
              const lx = x + tx * (TICK_PX + 2)
              const ly = y + ty * (TICK_PX + 2)
              return (
                <g key={radius}>
                  <line
                    x1={x}
                    y1={y}
                    x2={x + tx * TICK_PX}
                    y2={y + ty * TICK_PX}
                    stroke={fg}
                  />
                  {label === undefined ? null : (
                    <g transform={`rotate(${rotation} ${lx} ${ly})`}>
                      <SvgHaloText
                        x={lx}
                        y={ly + LABEL_BASELINE_DROP_PX}
                        anchor={labelAnchor}
                        fontSize={LABEL_FONT_PX}
                        fill={fg}
                        halo={bg}
                        haloWidth={2.5}
                      >
                        {label}
                      </SvgHaloText>
                    </g>
                  )}
                </g>
              )
            })}
          </g>
        )
      })}
    </g>
  ) : null
})
