import { YSCALEBAR_LABEL_OFFSET } from '@jbrowse/display-ui/yAxisConstants'
import { axisPlotBox } from '@jbrowse/display-ui/yScaleTicks'

import { getScale } from './scale.ts'

import type { ScaleType } from '@jbrowse/display-ui/yAxisConstants'
import type { YScaleTicks } from '@jbrowse/display-ui/yScaleTicks'

const plainFormat = new Intl.NumberFormat('en-US', {
  useGrouping: false,
  maximumSignificantDigits: 6,
  maximumFractionDigits: 0,
  roundingPriority: 'morePrecision',
})

function logTickLabel(v: number) {
  const a = Math.abs(v)
  return a !== 0 && a < 1e-3
    ? (+v.toPrecision(3)).toExponential()
    : plainFormat.format(v)
}

// Builds Y-axis tick positions for a wiggle-family display: tick values come
// from d3's scale.ticks(4) at normal heights, or fall back to the domain
// endpoints for short tracks.
export function computeYTicks(opts: {
  height: number
  domain: [number, number] | number[] | undefined
  scaleType: ScaleType
  offset?: number
  /**
   * Raw config value for symlog; `0` means "derive from the domain". Passed
   * through to `getScale` so the axis is built with the constant the renderer
   * normalizes with — resolving them separately would label ticks at heights
   * the bars are not drawn at.
   */
  symlogConstant?: number
}): YScaleTicks | undefined {
  const {
    height,
    domain,
    scaleType,
    offset = YSCALEBAR_LABEL_OFFSET,
    symlogConstant,
  } = opts
  const domainMin = domain?.[0]
  const domainMax = domain?.[1]
  if (domainMin === undefined || domainMax === undefined) {
    return undefined
  }
  // The same box the renderer paints into, so a tick lands on its own data. It
  // used to end a pixel short of it, to keep the spine's 1px stroke inside
  // multi-wiggle's row — that belongs in the drawing, and is now
  // `clampStrokeInsideAxis`.
  const { yTop, yBottom } = axisPlotBox(height, offset)
  // A window whose scores are all one value (an all-zero coverage stretch) has
  // a domain of no width. d3 answers the midpoint for every input there while
  // `makeScoreNormalizer` puts that value on the baseline, and the renderer is
  // the one to agree with.
  if (domainMin === domainMax) {
    return { items: [{ value: domainMin, y: yBottom }], yTop, yBottom }
  }
  // `nice: false`: the caller's domain is the one the renderer is drawing with
  // (every wiggle-family `domain` getter has already been through
  // getNiceDomain), so nicing it a second time would move the axis off the
  // plot. It was a no-op only because every caller pre-nices — hand this a raw
  // [1, 1000] and it re-niced to [1, 1024], drawing a labelled tick at a value
  // the data never reaches.
  const scale = getScale({
    scaleType,
    domain: [domainMin, domainMax],
    range: [yBottom, yTop],
    symlogConstant,
    nice: false,
  })
  const values = height < 100 ? [domainMin, domainMax] : scale.ticks(4)
  return {
    items: values.map(v => ({
      value: v,
      y: scale(v),
      ...(scaleType === 'log' ? { label: logTickLabel(v) } : {}),
    })),
    yTop,
    yBottom,
  }
}
