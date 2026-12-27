import { fieldReader, isPlainFieldRef } from '@jbrowse/core/util/fieldReader'
import { encodeFeatures, featureIndexAt } from '@jbrowse/core/util/markEncoding'
import { numericValue } from '@jbrowse/core/util/numericValue'
import { MIN_FILL_WIDTH_PX } from '@jbrowse/wiggle-core/renderingBackendTypes'
import { isSummaryField } from '@jbrowse/wiggle-core/summaryFields'

import type { Feature } from '@jbrowse/core/util'
import type { JexlInstance } from '@jbrowse/core/util/jexlStrings'
import type { SourceInfo, WiggleFeatureArrays } from '@jbrowse/wiggle-core'

export {
  LINE_INTERPOLATIONS,
  WIGGLE_MARK_NAMES,
  WIGGLE_PLOTS,
  markOf,
  renderingOf,
} from './renderingTypes.ts'
export type {
  LineInterpolation,
  WiggleMark,
  WiggleMarkObject,
  WiggleRendering,
} from './renderingTypes.ts'

export {
  WIGGLE_NEG_COLOR_DEFAULT,
  WIGGLE_POS_COLOR_DEFAULT,
} from './colorDefaults.ts'

// A row of the wiggle display: the metadata its adapter reported, and the
// row's resolved color.
export interface Source extends SourceInfo {
  rowColor?: string
}

// One score entry shown in a wiggle tooltip. `source`/`color` are populated
// only where a source is named. The summary
// variant carries min/max together so consumers narrow on `summary` alone.
export type WiggleTooltipRow = {
  source?: string
  color?: string
  score: number
} & (
  | { summary?: false }
  | { summary: true; minScore: number; maxScore: number }
)

// Feature(s) hovered under the mouse. `start`/`end` is a 0-based half-open
// interval: the feature's own where cursor y picks one row, and just the cursor
// base (`[bp, bp + 1)`) where several sources share one plot, since sources with
// differing bin widths share no single feature interval. `rows` holds one entry
// per row read.
export interface WiggleHoveredFeature {
  refName: string
  start: number
  end: number
  rows: WiggleTooltipRow[]
}

// Bucket features by their `source` field, for the adapters that carry several
// sources in one file (bedMethyl, a bedGraph with a source column) and are used
// directly as a MultiQuantitativeTrack's adapter.
//
// A feature with no source lands under `''`, not under the `"undefined"` a bare
// `${f.get('source')}` key produces — that string reached the UI as a real
// subtrack name, so a plain bedGraph pointed at a MultiQuantitativeTrack showed
// `undefined: 5` in its tooltip. Empty rather than a placeholder word because
// every consumer already treats a falsy source as unnamed: the tooltip drops the
// `name: ` prefix and the row label renders nothing.
//
// Shared by the render executor and the clustering score matrix so the two
// agree on what an un-annotated feature is called — they key their outputs off
// the same source list.
//
// A Map, not the plain object `groupBy` returns, because a source name here is
// arbitrary data out of a file's column. Keys stay insertion-ordered whatever
// they look like — a plain object hoists integer-like names, so samples named
// "1", "2", "10" were discovered in numeric order rather than the file's — and a
// name colliding with Object.prototype (`constructor`, `toString`) is a real
// bucket rather than an inherited function.
export function groupFeaturesBySource<
  T extends { get: (key: string) => unknown },
>(features: T[]) {
  const groups = new Map<string, T[]>()
  for (const f of features) {
    const source = f.get('source')
    const key = source === undefined || source === null ? '' : `${source}`
    const group = groups.get(key)
    if (group) {
      group.push(f)
    } else {
      groups.set(key, [f])
    }
  }
  return groups
}

/** Each bin's stored extremes, beside `scores` the bins' means. */
export interface RawSummary {
  minScores: Float32Array
  maxScores: Float32Array
}

// Raw per-feature typed arrays returned by adapters' fast path. `summary` is
// absent where no row is a zoom bin.
export interface RawFeatureArrays {
  starts: Uint32Array
  ends: Uint32Array
  scores: Float32Array
  summary?: RawSummary
  count: number
  /** Features left out for holding no number in the plotted field. */
  skipped?: number
}

// The rare file: `processFeaturesFromArrays` calls this only where a NaN may be.
function withoutNaNScores(raw: RawFeatureArrays): RawFeatureArrays {
  const { starts, ends, scores, summary, count } = raw
  const keep: number[] = []
  for (let i = 0; i < count; i++) {
    if (!Number.isNaN(scores[i]!)) {
      keep.push(i)
    }
  }
  return {
    starts: Uint32Array.from(keep, i => starts[i]!),
    ends: Uint32Array.from(keep, i => ends[i]!),
    scores: Float32Array.from(keep, i => scores[i]!),
    summary: summary && {
      minScores: Float32Array.from(keep, i => summary.minScores[i]!),
      maxScores: Float32Array.from(keep, i => summary.maxScores[i]!),
    },
    count: keep.length,
  }
}

// Adapter arrays -> the render-side layout: absolute positions, scores and the
// min/max summary bands. Min/max are aliased onto the scores where no feature
// is a summary, which is safe because every consumer only reads and the
// transfer keeps the sharing across the worker boundary (transferableBuffers
// lists the one buffer once).
//
// The output is always a copy, never the adapter's own arrays. Aliasing those
// is costed and declined in agent-docs/architecture-decision-records/: it
// retains 20 bytes a feature on the main thread where copying retains 12. It
// would also let a reply carry a buffer the adapter or EMPTY_RAW still holds,
// which the transfer then detaches.
//
// A NaN score is dropped, as `featuresToRaw` drops one: it has no y, and the
// two backends draw it differently (a GPU clamp of NaN is driver-defined).
export function processFeaturesFromArrays(
  raw: RawFeatureArrays,
): WiggleFeatureArrays {
  const { starts, ends, scores, summary, count } = raw
  const featurePositions = new Uint32Array(count * 2)
  const featureScores = new Float32Array(count)
  // A sum checks for a NaN with no branch in the copy; it is also NaN for a file
  // holding both infinities, which `withoutNaNScores` then leaves whole.
  let sum = 0
  let unsorted = false
  let lastStart = 0
  let lastEnd = 0
  for (let i = 0; i < count; i++) {
    const score = scores[i]!
    const start = starts[i]!
    const end = ends[i]!
    featurePositions[i * 2] = start
    featurePositions[i * 2 + 1] = end
    featureScores[i] = score
    sum += score
    unsorted ||= start < lastStart || end < lastEnd
    lastStart = start
    lastEnd = end
  }
  if (Number.isNaN(sum)) {
    const kept = withoutNaNScores(raw)
    if (kept.count < count) {
      return processFeaturesFromArrays(kept)
    }
  }

  let featureMinScores = featureScores
  let featureMaxScores = featureScores
  let hasSummaryScores = false
  if (summary) {
    const { minScores, maxScores } = summary
    const mins = new Float32Array(count)
    const maxs = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const score = featureScores[i]!
      const minScore = minScores[i] ?? score
      const maxScore = maxScores[i] ?? score
      mins[i] = minScore
      maxs[i] = maxScore
      if (minScore !== score || maxScore !== score) {
        hasSummaryScores = true
      }
    }
    // Kept only when they actually diverge. An adapter can hand back summary
    // arrays that never do (every bin one base wide, or a fallback adapter that
    // fills them unconditionally), and holding onto the copies then spends two
    // extra buffers on the postMessage transfer for values already sitting in
    // `featureScores`.
    if (hasSummaryScores) {
      featureMinScores = mins
      featureMaxScores = maxs
    }
  }

  return {
    featurePositions,
    featureScores,
    featureMinScores,
    featureMaxScores,
    numFeatures: count,
    hasSummaryScores,
    ...(unsorted ? { unsorted } : {}),
  }
}

// Undefined when no feature is a summary, so `processFeaturesFromArrays`
// aliases min/max onto the scores rather than shipping two copies. Undefined
// too when the plot reads a field outside the summary: a summary's minScore
// and maxScore summarize `score`, and drawn around another y they would bound
// nothing it plots.
function summaryChannels(
  features: readonly Feature[],
  encoded: { featureIndex?: Uint32Array; y: Float32Array },
  field: string,
): RawSummary | undefined {
  const scores = encoded.y
  if (field !== 'score' || !features.some(f => f.get('summary'))) {
    return undefined
  }
  const n = scores.length
  const minScores = new Float32Array(n)
  const maxScores = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const f = features[featureIndexAt(encoded, i)]!
    const score = scores[i]!
    const summary = f.get('summary')
    minScores[i] = summary
      ? ((f.get('minScore') as number | undefined) ?? score)
      : score
    maxScores[i] = summary
      ? ((f.get('maxScore') as number | undefined) ?? score)
      : score
  }
  return { minScores, maxScores }
}

// The score lane and nothing else: wiggle draws from arrays and never hovers
// through the encoder, so the hit index — most of the encoder's cost after
// the walk — is declined. A `y` naming a stored summary reads `score` and its
// min and max, the arrays a BigWig ships, and the main thread picks one. A
// feature holding no number in the field drops out, a gap, as it does from a
// mark's encoding.y (`numericValue`).
export function featuresToRaw(
  features: readonly Feature[],
  yField = 'score',
  jexl?: JexlInstance,
): RawFeatureArrays {
  const field = isSummaryField(yField) ? 'score' : yField
  // a plain name keeps the direct call; a path or an expression pays for
  // its reader
  const read = isPlainFieldRef(field)
    ? (f: Feature) => f.get(field)
    : fieldReader(field, jexl)
  const encoded = encodeFeatures(features, { y: f => numericValue(read(f)) }, [
    'y',
  ])
  const { x, x2, y, count, skipped } = encoded
  return {
    starts: x,
    ends: x2,
    scores: y,
    summary: summaryChannels(features, encoded, field),
    count,
    skipped,
  }
}

// wiggle.slang's own `MIN_FILL_WIDTH_PX` (adr-051), under this module's name.
export const WIGGLE_MIN_PX = MIN_FILL_WIDTH_PX

export { formatScore } from '@jbrowse/core/util/numericUtils'
