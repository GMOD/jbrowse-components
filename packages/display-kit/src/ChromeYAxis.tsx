import { Fragment } from 'react'

import { VERTICAL_SCROLLBAR_CLEARANCE } from '@jbrowse/core/ui/VerticalScrollbar'
import {
  AxisCaptionOverlay,
  CrossHatches,
  SCORE_CAPTION_HEIGHT,
  ScoreDomainCaption,
  ScoreRules,
  YScaleBarOverlay,
  axisDrawn,
  plotTextRight,
  rightAxisStackInsets,
} from '@jbrowse/display-ui'
import { observer } from 'mobx-react'

import { FixedChrome } from './FixedChrome.tsx'
import { bandsOnScreen, captionedAxes } from './axisHost.ts'

import type { AxisHost } from './axisHost.ts'

/**
 * The guide lines across each band of the scales that show them: part of the
 * plot, so the region separators break them as they break the data.
 */
export const ChromeAxisGrid = observer(function ChromeAxisGrid({
  model,
}: {
  model: AxisHost
}) {
  const { axes, height, canvasWidthPx: width } = model
  return axes.map((axis, i) =>
    axis.grid && axisDrawn(axis) ? (
      <CrossHatches
        // eslint-disable-next-line @eslint-react/no-array-index-key -- the scales are declared in a fixed order
        key={i}
        ticks={axis.ticks}
        width={width}
        height={height}
        bandTops={bandsOnScreen(axis, height)}
      />
    ) : null,
  )
})

/**
 * The on-screen y axes of a display declaring value scales, drawn by the
 * chrome off the ticks the mixin derived so no display places its own. For
 * each scale, once per band it rules that is on screen: the scale's reference
 * lines and the labelled axis in its gutter over them. Once per scale: its
 * caption, beside the bands on screen. A scale whose bands are too short
 * for an axis is captioned `[min, max]` once at the top-right instead, and
 * the legend starts below the captions. Its own observer, so a domain that
 * moves on every fetch re-renders the axes and not the chrome around it.
 */
const ChromeYAxis = observer(function ChromeYAxis({
  model,
}: {
  model: AxisHost
}) {
  const { axes, height, canvasWidthPx: width } = model
  if (axes.length === 0) {
    return null
  }
  const captioned = captionedAxes(model)
  const stackInsets = rightAxisStackInsets(axes)
  const labelRight = plotTextRight(axes, width, VERTICAL_SCROLLBAR_CLEARANCE)
  return (
    <FixedChrome>
      {axes.map((axis, i) => {
        const bandTops = bandsOnScreen(axis, height)
        const fits = axisDrawn(axis)
        const { ruleMarks = [] } = axis
        return (
          // eslint-disable-next-line @eslint-react/no-array-index-key -- the scales are declared in a fixed order
          <Fragment key={i}>
            {ruleMarks.length > 0 ? (
              <ScoreRules
                marks={ruleMarks}
                width={width}
                height={height}
                bandTops={bandTops}
                labelRight={labelRight}
              />
            ) : null}
            {fits
              ? bandTops.map(top => (
                  <YScaleBarOverlay
                    key={top}
                    axis={axis}
                    top={top}
                    width={width}
                    stackInset={stackInsets[i]}
                  />
                ))
              : null}
            {fits && axis.caption && bandTops.length > 0 ? (
              <AxisCaptionOverlay
                axis={axis}
                bandTops={bandTops}
                width={width}
                height={height}
                stackInset={stackInsets[i]}
              />
            ) : null}
          </Fragment>
        )
      })}
      {captioned.length > 0 ? (
        <svg
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            pointerEvents: 'none',
            height: captioned.length * SCORE_CAPTION_HEIGHT,
            width,
          }}
        >
          {captioned.map((axis, i) => (
            <g
              // eslint-disable-next-line @eslint-react/no-array-index-key -- stacked in declaration order
              key={i}
              transform={`translate(0 ${i * SCORE_CAPTION_HEIGHT})`}
            >
              <ScoreDomainCaption
                domain={axis.domain}
                scaleType={axis.scaleType}
                canvasWidth={width}
                caption={axis.caption}
              />
            </g>
          ))}
        </svg>
      ) : null}
    </FixedChrome>
  )
})

export default ChromeYAxis
