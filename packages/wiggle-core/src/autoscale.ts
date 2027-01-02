import { partitionPoint } from '@jbrowse/core/util/binarySearch'
import {
  MIN_DOMAIN_QUANTILE,
  fenceOutliers,
  quantileExtent,
} from '@jbrowse/core/util/quantileExtent'
import { symlog, symlogInverse } from '@jbrowse/render-core/scoreScale'

import { resolveSymlogConstant } from './normalize.ts'

import type { Extent, SummaryField } from './summaryFields.ts'
import type { ScaleType } from '@jbrowse/display-ui/yAxisConstants'

export interface FeatureArrays {
  featurePositions: Uint32Array
  featureScores: Float32Array
  featureMinScores: Float32Array
  featureMaxScores: Float32Array
  numFeatures: number
  hasSummaryScores: boolean
  unsorted?: boolean
}

export interface Dataset {
  data: FeatureArrays
  visStart?: number
  visEnd?: number
}

export interface ScoreStats {
  scoreMin: number
  scoreMax: number
}

/**
 * #api
 * One block's worth of values to fold into a domain, whatever packed them: a
 * wiggle source's interleaved `featurePositions` and its summary arrays, or a
 * mark layer's separate `x`/`x2` and its one `y` lane. `starts[i * stride]` and
 * `ends[i * stride + endOffset]` give instance `i`'s span, and `low` and `high`
 * the two ends of its value, one array where the packer ships a single scalar.
 */
export interface ScoreSpan {
  count: number
  starts: Uint32Array
  ends: Uint32Array
  stride: number
  endOffset: number
  low: Float32Array
  high: Float32Array
  visStart?: number
  visEnd?: number
  /**
   * Whether the instances' starts and ends both ascend, as a wiggle source's
   * bins do, so a binary search finds the window's. A mark layer's features
   * overlap and arrive source after source or section after section, so each
   * is tested against the window instead.
   */
  sortedBins: boolean
  /**
   * Instance `i`'s row key, and 1 at each key that draws: an instance whose
   * key draws nothing, or lies past the end, folds into no domain. Absent,
   * every instance folds in.
   */
  row?: Uint32Array
  drawnKeys?: Uint8Array
}

/** The wiggle packer's arrays as a span, under a summary field and an extent. */
export function datasetSpan(
  { data, visStart, visEnd }: Dataset,
  field: SummaryField,
  extent: Extent,
): ScoreSpan {
  const { low, high } = boundArrays(field, extent)
  return {
    count: data.numFeatures,
    starts: data.featurePositions,
    ends: data.featurePositions,
    stride: 2,
    endOffset: 1,
    low: low(data),
    high: high(data),
    visStart,
    visEnd,
    sortedBins: !data.unsorted,
  }
}

/**
 * #api
 * The per-feature array a summary field names: `minScore` and `maxScore` the
 * bins' stored extremes, anything else `score`, the bins' mean.
 */
export function getEffectiveScores(
  data: {
    featureScores: Float32Array
    featureMinScores: Float32Array
    featureMaxScores: Float32Array
  },
  field: SummaryField,
) {
  return field === 'minScore'
    ? data.featureMinScores
    : field === 'maxScore'
      ? data.featureMaxScores
      : data.featureScores
}

// Half-open overlap test between a feature span and the visible window.
function overlaps(
  fStart: number,
  fEnd: number,
  visStart: number,
  visEnd: number,
) {
  return fEnd > visStart && fStart < visEnd
}

// Which per-feature array each end of the domain comes from. A min-max extent
// spreads the two ends across the min/max summary arrays; without one both come
// from the plotted field's single array. One table because the data's span and the
// clipped bound have to read the same arrays, or a domain clips its own data.
function boundArrays(field: SummaryField, extent: Extent) {
  const minMax = extent === 'min-max'
  return {
    low: (data: FeatureArrays) =>
      minMax ? data.featureMinScores : getEffectiveScores(data, field),
    high: (data: FeatureArrays) =>
      minMax ? data.featureMaxScores : getEffectiveScores(data, field),
  }
}

// First index whose instance STARTS at or after `bp`. `starts` is sorted by
// start — the same property `findFeatureAtBp` binary-searches on.
function lowerBoundByStart(span: ScoreSpan, bp: number) {
  const { starts, stride } = span
  return partitionPoint(0, span.count, i => starts[i * stride]! < bp)
}

/**
 * The half-open index range that can overlap `[visStart, visEnd)`. Over
 * `sortedBins` a binary search bounds it, walking back over any bin that
 * reaches into the window; any other span is walked whole, and every caller
 * tests `overlaps` per instance inside the range.
 */
function visibleIndexRange(span: ScoreSpan) {
  const { visStart, visEnd, ends, stride, endOffset, sortedBins } = span
  if (!sortedBins || visStart === undefined || visEnd === undefined) {
    return { from: 0, to: span.count }
  }
  const to = lowerBoundByStart(span, visEnd)
  let from = lowerBoundByStart(span, visStart)
  while (from > 0 && ends[(from - 1) * stride + endOffset]! > visStart) {
    from--
  }
  return { from, to }
}

// Half-open overlap test against the span's own window, for the drawn
// instances the index range admits. A mark's `x` may be its higher end.
function spanOverlaps(span: ScoreSpan, i: number) {
  const { visStart, visEnd, starts, ends, stride, endOffset, drawnKeys } = span
  const start = starts[i * stride]!
  const end = ends[i * stride + endOffset]!
  return (
    (drawnKeys === undefined || drawnKeys[span.row?.[i] ?? 0] === 1) &&
    (visStart === undefined ||
      visEnd === undefined ||
      overlaps(Math.min(start, end), Math.max(start, end), visStart, visEnd))
  )
}

// The extremes of the visible instances, in one pass. Exported (not #api —
// internal plumbing shared with the quantitative displays) so a caller needing
// both a domain and the raw extent computes them once and feeds them to
// `autoscaleDomainFromSpans` instead of walking the arrays twice.
export function computeSpanStats(spans: ScoreSpan[]): ScoreStats | undefined {
  let min = Infinity
  let max = -Infinity
  for (const span of spans) {
    const { low, high } = span
    const { from, to } = visibleIndexRange(span)
    for (let i = from; i < to; i++) {
      if (!spanOverlaps(span, i)) {
        continue
      }
      // Non-finite values are skipped rather than folded in: a wig file may
      // carry a NaN, and one of them poisons min/max, collapsing the whole
      // domain to the [0, 1] stub the callers fall back to.
      const lo = low[i]!
      if (Number.isFinite(lo)) {
        min = Math.min(min, lo)
      }
      const hi = high[i]!
      if (Number.isFinite(hi)) {
        max = Math.max(max, hi)
      }
    }
  }
  return Number.isFinite(min) && Number.isFinite(max)
    ? { scoreMin: min, scoreMax: max }
    : undefined
}

/** `computeSpanStats` over the wiggle packer's datasets. */
export function computeScoreStats(
  field: SummaryField,
  datasets: Dataset[],
  extent: Extent,
): ScoreStats | undefined {
  return computeSpanStats(datasets.map(d => datasetSpan(d, field, extent)))
}

// The visible instances' values at one end, without the zeros where
// `dropZeros`, and the positive ones alone where `positiveOnly`.
function visibleValues(
  spans: ScoreSpan[],
  end: 'low' | 'high',
  { dropZeros = false, positiveOnly = false },
) {
  const ranges = spans.map(span => ({ span, ...visibleIndexRange(span) }))
  const values = new Float32Array(
    ranges.reduce((total, { from, to }) => total + to - from, 0),
  )
  let count = 0
  for (const { span, from, to } of ranges) {
    const lane = span[end]
    for (let i = from; i < to; i++) {
      const v = lane[i]!
      if (
        !(dropZeros && v === 0) &&
        !(positiveOnly && v <= 0) &&
        spanOverlaps(span, i)
      ) {
        values[count++] = v
      }
    }
  }
  return { values, count }
}

// Whether the quantile of the values on `extreme`'s side of 0 is at least half
// of it, counted rather than selected, and without a branch on the value, which
// signed scores mispredict.
function quantileReachesHalf(
  spans: ScoreSpan[],
  end: 'low' | 'high',
  extreme: number,
  quantile: number,
) {
  const sign = Math.sign(extreme)
  const size = Math.abs(extreme)
  let count = 0
  let underHalf = 0
  for (const span of spans) {
    const lane = span[end]
    const { from, to } = visibleIndexRange(span)
    for (let i = from; i < to; i++) {
      if (spanOverlaps(span, i)) {
        const v = lane[i]! * sign
        const counts = Number(v > 0) * Number(v < Infinity)
        count += counts
        underHalf += counts * Number(2 * v < size)
      }
    }
  }
  return underHalf < Math.ceil(Math.max(MIN_DOMAIN_QUANTILE, quantile) * count)
}

// Whether the fence of an axis reaching 0 cuts neither end: it stands at twice
// each side's quantile or past it.
function fenceClears(
  spans: ScoreSpan[],
  { scoreMin, scoreMax }: ScoreStats,
  quantile: number,
) {
  return (
    (scoreMax <= 0 || quantileReachesHalf(spans, 'high', scoreMax, quantile)) &&
    (scoreMin >= 0 || quantileReachesHalf(spans, 'low', scoreMin, quantile))
  )
}

// Where a log axis's top stops: as far above the positive values' upper
// quantile, in log2, as their lower one lies below it, and never under the one
// doubling a linear axis allows. A bin's stored minimum is often 0, so the
// lower quantile is read off the maxima too. Measured on the values and not
// the drawn bottom, which one empty bin puts at 1, above most of a p-value or
// CPM track. Beside such a bin, values under 1 hold the top at 1: past it
// `getNiceDomain` floors the axis at 1 and draws them all flat.
function logTop(spans: ScoreSpan[], stats: ScoreStats, quantile: number) {
  const { scoreMin, scoreMax } = stats
  if (quantileReachesHalf(spans, 'high', scoreMax, quantile)) {
    return scoreMax
  }
  const quantilesAt = (end: 'low' | 'high') => {
    const { values, count } = visibleValues(spans, end, { positiveOnly: true })
    return quantileExtent(values, count, quantile)
  }
  const [lowest, high] = quantilesAt('high')
  const low = spans.some(span => span.low !== span.high)
    ? Math.min(lowest, quantilesAt('low')[0])
    : lowest
  const fence = high * Math.max(2, high / low)
  return Math.min(
    scoreMax,
    scoreMin <= 0 && high < 1 ? Math.min(1, fence) : fence,
  )
}

// `fenceOutliers` measured up a symlog axis. An unset constant derives from the
// domain the fence leaves, and a wider domain flattens the bulk and pulls the
// fence in, so the two settle between: each pass at least halves `c`'s log
// distance to there, and where nothing is cut it starts there.
function fenceSymlogOutliers(
  {
    extremes,
    quantiles,
    zero,
  }: {
    extremes: readonly [number, number]
    quantiles: readonly [number, number]
    zero: boolean
  },
  constant: number,
): [number, number] {
  const fencedAt = (c: number): [number, number] => {
    const [low, high] = fenceOutliers({
      extremes: [-Infinity, Infinity],
      quantiles: [symlog(quantiles[0], c), symlog(quantiles[1], c)],
      zero,
    })
    return [
      Math.max(extremes[0], symlogInverse(low, c)),
      Math.min(extremes[1], symlogInverse(high, c)),
    ]
  }
  let c = resolveSymlogConstant(...extremes, constant)
  for (let pass = 0; pass < 40; pass++) {
    c = Math.sqrt(c * resolveSymlogConstant(...fencedAt(c), constant))
  }
  return fencedAt(c)
}

/**
 * #api
 * The domain the visible instances autoscale to: at a `quantile` of 1 their
 * extremes, `stats`; below it those extremes fenced by `quantileExtent`'s
 * ends (`fenceOutliers`), the bottom read off the `low`s and the top off the
 * `high`s less the zeros where any is positive, so whiskers open to their
 * spread, a sparse window's empty bins lower no top, and a window of nothing
 * above 0 keeps the top it has. On a log scale the top's fence is measured in
 * log2 over the positive values (`logTop`) and the bottom is not fenced; on a
 * symlog scale both fences are measured through the scale's own transform, at
 * `symlogConstant`, which cuts nothing a linear axis reaching 0 would keep.
 */
export function autoscaleDomainFromSpans({
  stats,
  quantile,
  zero,
  spans,
  scaleType = 'linear',
  symlogConstant = 0,
}: {
  stats: ScoreStats
  quantile: number
  zero: boolean
  spans: ScoreSpan[]
  scaleType?: ScaleType
  symlogConstant?: number
}): [number, number] {
  if (scaleType === 'log' && quantile < 1 && stats.scoreMax > 0) {
    return [stats.scoreMin, logTop(spans, stats, quantile)]
  }
  if (quantile >= 1 || (zero && fenceClears(spans, stats, quantile))) {
    return [stats.scoreMin, stats.scoreMax]
  }
  // With `zero`, an end whose values all lie across 0 fences at 0, and skips
  // a selection that is slow over a cohort's scores.
  const { scoreMin, scoreMax } = stats
  const quantileAt = (end: 'low' | 'high') => {
    const { values, count } = visibleValues(spans, end, {
      dropZeros: end === 'high' && scoreMax > 0,
    })
    const [low, high] = quantileExtent(values, count, quantile)
    const at = end === 'low' ? low : high
    return Number.isFinite(at) ? at : 0
  }
  const ends = {
    extremes: [scoreMin, scoreMax],
    quantiles: [
      zero && scoreMin >= 0 ? 0 : quantileAt('low'),
      zero && scoreMax <= 0 ? 0 : quantileAt('high'),
    ],
    zero,
  } as const
  return scaleType === 'symlog'
    ? fenceSymlogOutliers(ends, symlogConstant)
    : fenceOutliers(ends)
}

/** `autoscaleDomainFromSpans` over the wiggle packer's datasets. */
export function autoscaleDomainFromStats({
  stats,
  quantile,
  zero,
  field,
  extent,
  visibleEntries,
  scaleType,
  symlogConstant,
}: {
  stats: ScoreStats
  quantile: number
  zero: boolean
  field: SummaryField
  extent: Extent
  visibleEntries: Dataset[]
  scaleType?: ScaleType
  symlogConstant?: number
}): [number, number] {
  return autoscaleDomainFromSpans({
    stats,
    quantile,
    zero,
    spans: visibleEntries.map(d => datasetSpan(d, field, extent)),
    scaleType,
    symlogConstant,
  })
}
