// Resolving what the cursor is over: a bp from a screen x, a feature from a
// bp, and the tooltip/feature-widget payloads built from the hit. One answer,
// so hover, the cursor guides and click-to-select can't disagree about what is
// under the pointer.
import { bpAtPx, regionAtPixel } from '@jbrowse/render-core/canvas2dUtils'

import type { WiggleHoveredFeature, WiggleTooltipRow } from '../util.ts'
import type { SimpleFeatureSerialized } from '@jbrowse/core/util/simpleFeature'
import type { WiggleSourceData } from '@jbrowse/wiggle-core'

type SourceBins = Pick<
  WiggleSourceData,
  'featurePositions' | 'numFeatures' | 'unsorted'
>

// `findFeatureAtBp` over features that nest: the last containing `bp`, which
// draws over the others, else the nearest.
function walkToFeatureAtBp(
  { featurePositions, numFeatures }: SourceBins,
  bp: number,
  reachBp: number,
) {
  const centre = bp + 0.5
  let found = -1
  let least = reachBp
  for (let i = 0; i < numFeatures; i++) {
    const gap = Math.max(
      0,
      featurePositions[i * 2]! - centre,
      centre - featurePositions[i * 2 + 1]!,
    )
    if (gap <= least) {
      found = i
      least = gap
    }
  }
  return found
}

/**
 * The feature drawn over base `bp`: the one containing it, else the nearer
 * of its neighbours whose edge lies within `reachBp` of the base's middle,
 * since a mark can draw wider than its bases. A binary search, unless the
 * source is `unsorted`.
 */
export function findFeatureAtBp(source: SourceBins, bp: number, reachBp = 0) {
  if (source.unsorted) {
    return walkToFeatureAtBp(source, bp, reachBp)
  }
  const { featurePositions, numFeatures } = source
  let lo = 0
  let hi = numFeatures - 1
  let left = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (featurePositions[mid * 2]! <= bp) {
      left = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  const centre = bp + 0.5
  const leftGap =
    left === -1
      ? Number.POSITIVE_INFINITY
      : centre - featurePositions[left * 2 + 1]!
  if (leftGap < 0) {
    return left
  }
  const right = left + 1
  const rightGap =
    right < numFeatures
      ? featurePositions[right * 2]! - centre
      : Number.POSITIVE_INFINITY
  const gap = Math.min(leftGap, rightGap)
  return gap > reachBp ? -1 : gap === leftGap ? left : right
}

// Spread-friendly helper: returns `{ summary, minScore, maxScore }` when the
// feature is a real summary (min/max diverge from score) and the display shows
// them (`tooltipShowsMinMax`). Otherwise returns `{}` so the tooltip omits
// those fields.
function summaryFields(
  score: number,
  minScore: number | undefined,
  maxScore: number | undefined,
  showsMinMax: boolean,
): { summary: true; minScore: number; maxScore: number } | { summary?: false } {
  return showsMinMax &&
    minScore !== undefined &&
    maxScore !== undefined &&
    (minScore !== score || maxScore !== score)
    ? { summary: true, minScore, maxScore }
    : {}
}

// Build a tooltip row from a source's typed arrays at index `i`. `name`/`color`
// name a source where one is named, and are omitted where none is.
export function makeTooltipRow(
  source: WiggleSourceData,
  i: number,
  showsMinMax: boolean,
  name?: string,
  color?: string,
): WiggleTooltipRow {
  const score = source.featureScores[i]!
  return {
    source: name,
    color,
    score,
    ...summaryFields(
      score,
      source.featureMinScores[i],
      source.featureMaxScores[i],
      showsMinMax,
    ),
  }
}

// Feature-widget payload for a clicked wiggle hit. Several rows are a list since
// two sources can share a label, and a raw record beside a summary bin answers
// its score for min, mean and max, so the table's columns fill.
export function wiggleFeatureWidgetData({
  refName,
  start,
  end,
  rows,
}: WiggleHoveredFeature): SimpleFeatureSerialized {
  const summarized = rows.some(r => r.summary)
  const records = rows.map(r => ({
    ...(r.source ? { source: r.source } : {}),
    ...(summarized
      ? {
          min: r.summary ? r.minScore : r.score,
          mean: r.score,
          max: r.summary ? r.maxScore : r.score,
        }
      : { score: r.score }),
  }))
  return {
    uniqueId: `wiggle-${refName}-${start}-${end}`,
    refName,
    start,
    end,
    ...(records.length === 1 ? records[0] : { sources: records }),
  }
}

// Single-row hit: the feature interval at `bp` in one source plus its one row.
// Used wherever cursor y picks one row; sources sharing one plot collect many
// rows and use the cursor bp instead, so that path builds its result directly.
export function findSourceHit(
  source: WiggleSourceData,
  bp: number,
  reachBp: number,
  refName: string,
  showsMinMax: boolean,
  name?: string,
  color?: string,
): WiggleHoveredFeature | undefined {
  const { featurePositions } = source
  const i = findFeatureAtBp(source, bp, reachBp)
  return i === -1
    ? undefined
    : {
        refName,
        start: featurePositions[i * 2]!,
        end: featurePositions[i * 2 + 1]!,
        rows: [makeTooltipRow(source, i, showsMinMax, name, color)],
      }
}

export interface MouseRegion {
  refName: string
  screenStartPx: number
  screenEndPx: number
  start: number
  end: number
  reversed?: boolean
  displayedRegionIndex: number
}

// Maps a screen x coordinate to the region containing it, the per-region data
// keyed by displayedRegionIndex, and the absolute genomic bp under the cursor.
// Returns undefined if x is outside any region or no data is loaded.
//
// `bpAtPx` rather than a local base-from-fraction helper, which is what this
// carried until it was measured against an exact rational oracle. Both spelled
// out the reversed pivot at length and both were right about it; the local one
// then floored `frac * span`, which rounds twice, and named the wrong base at
// ~0.09% of realistic cursor positions — all of them boundary pixels, which at
// base-level zoom is where a wiggle tooltip is read. `bpAtPx` multiplies before
// dividing and is exact; see its JSDoc for why.
//
// The clamp that stood around the local floor went with it. It was insurance
// against exactly the float error that is now gone, and `regionAtPixel` already
// guarantees `screenStartPx <= offsetX < screenEndPx`, so the offset lands in
// `[0, span)` by construction.
export function hitTestMouse<R extends MouseRegion, D>(
  regions: R[],
  rpcDataMap: ReadonlyMap<number, D>,
  offsetX: number,
) {
  const region = regionAtPixel(regions, offsetX)
  if (!region) {
    return undefined
  }
  const data = rpcDataMap.get(region.displayedRegionIndex)
  if (!data) {
    return undefined
  }
  return { region, data, bp: bpAtPx(offsetX, region) }
}
