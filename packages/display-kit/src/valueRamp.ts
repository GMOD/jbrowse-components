import { NO_CATEGORY_COLOR } from '@jbrowse/core/util/color'
import { abgrToCssRgba } from '@jbrowse/core/util/colorBits'
import { stopsFromRampLut } from '@jbrowse/core/util/colorRamp'
import { continuousColorScale } from '@jbrowse/core/util/markEncoding'
import { scaleExtent } from '@jbrowse/core/util/quantileExtent'
import { rampGapScales } from '@jbrowse/core/util/thresholdScale'

import type { ColorScale } from '@jbrowse/core/ui/colorScale'
import type {
  ColorEncoding,
  ContinuousRef,
} from '@jbrowse/core/util/markEncoding'

type ContinuousColorScale = ReturnType<typeof continuousColorScale>

// Enough to read the ramp's shape without the bar becoming a table of stops.
const RAMP_KEY_STOPS = 8

/** The encoding while it paints along a linear, log or symlog ramp. */
export function rampEncodingOf(
  encoding: ColorEncoding | undefined,
): ContinuousRef | undefined {
  return typeof encoding === 'object' &&
    (encoding.scale === 'linear' ||
      encoding.scale === 'log' ||
      encoding.scale === 'symlog')
    ? encoding
    : undefined
}

/** The number a value's text reads as: blank is none, where `Number` reads 0. */
export function numericText(text: string) {
  return text.trim() === '' ? Number.NaN : Number(text)
}

/**
 * The CSS color a value's text paints along `ramp`, no value the encoding's
 * `invalid`, else the no-value grey.
 */
export function rampTextColor(
  ramp: ContinuousColorScale,
  text: string,
  invalid?: string,
) {
  return text === ''
    ? invalid || NO_CATEGORY_COLOR
    : abgrToCssRgba(ramp.colorOf(numericText(text)))
}

/**
 * The key a ramp draws under `id`: the bar over its domain, its ends called
 * by `names` or marked where `extremes`, the loaded values', run past them,
 * and a row apiece for the values it has no color for.
 */
export function rampKeyScales(
  id: string,
  title: string | undefined,
  ramp: ContinuousColorScale,
  extremes: readonly [number, number],
  gaps: { missing: boolean; notNumber: boolean },
  { names, invalid }: { names?: readonly string[]; invalid?: string } = {},
): ColorScale[] {
  return [
    {
      kind: 'ramp',
      id,
      title,
      domain: ramp.domain,
      stops: stopsFromRampLut(ramp.lut, RAMP_KEY_STOPS, ramp.midNorm),
      extent: extremes,
      names,
    },
    ...rampGapScales(`${id}-gaps`, gaps, invalid),
  ]
}

/** A ramp over the values a display loaded, each weighed once. */
export interface ValueRamp {
  colorOf: (text: string) => string
  /** `names` is the channel's `scale.names`, read apart so a renamed end repaints nothing. */
  keyScales: (
    id: string,
    title: string | undefined,
    names?: readonly string[],
  ) => ColorScale[]
}

/**
 * What a display's loaded field values, as text, say to a ramp on `scale`:
 * the extent its open ends follow, clipped at `quantile` over `weighed`
 * (each painted value, where it differs from the loaded ones), the extremes
 * its key marks, and whether a value was missing or no number. A log scale
 * reads only the positive values, as `scaleExtent` does.
 */
export function loadedValueExtents(
  scale: string,
  values: Iterable<string>,
  quantile = 1,
  weighed?: readonly number[],
) {
  const numbers: number[] = []
  let missing = false
  let notNumber = false
  for (const text of values) {
    const value = numericText(text)
    if (Number.isFinite(value)) {
      numbers.push(value)
    } else if (text === '') {
      missing = true
    } else if (Number.isNaN(value)) {
      notNumber = true
    }
  }
  const extremes = scaleExtent(numbers, numbers.length, scale)
  const sample = weighed ?? numbers
  const extent =
    quantile < 1
      ? scaleExtent(sample, sample.length, scale, quantile)
      : extremes
  return { extent, extremes, missing, notNumber }
}

/**
 * The ramp `encoding` paints over `values`, a display's loaded field values
 * as text: an open end of its domain follows them, clipped at
 * `domainQuantile`.
 */
export function valueRampOf(
  encoding: ContinuousRef,
  values: Iterable<string>,
): ValueRamp {
  const { extent, extremes, missing, notNumber } = loadedValueExtents(
    encoding.scale,
    values,
    encoding.domainQuantile,
  )
  const ramp = continuousColorScale(encoding, extent)
  return {
    colorOf: text => rampTextColor(ramp, text, encoding.invalid),
    keyScales: (id, title, names) =>
      rampKeyScales(
        id,
        title,
        ramp,
        extremes,
        { missing, notNumber },
        { names, invalid: encoding.invalid },
      ),
  }
}
