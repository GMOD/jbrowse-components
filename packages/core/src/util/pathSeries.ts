// A path layer's rows in series order. `layerFeatures` applies it, so the
// table `CoreGetEncodedFeature` reads is the one `CoreGetEncodedLayers`
// encoded and an instance's index names the same row in both. Imported by
// relative path only.
import { numberReaderOf, readerOf, selectRows } from './featureTable.ts'
import { fieldReader, plainFieldName } from './fieldReader.ts'
import { DEFAULT_BIN_AS } from './stepOutputs.ts'
import { groupKey, groupedStartOrder } from './stepTables.ts'
import { DEFAULT_WINDOW_FRAME } from './windowStep.ts'

import type { FeatureTable } from './featureTable.ts'
import type { JexlInstance } from './jexlStrings.ts'
import type { FieldRef, PathSpec, TransformStep } from './markEncodingTypes.ts'

type RowEncoding = FieldRef | ArrayLike<number> | undefined

function reader(table: FeatureTable, ref: FieldRef, jexl?: JexlInstance) {
  const name = plainFieldName(ref)
  if (name !== undefined) {
    return readerOf(table.column(name))
  }
  const read = fieldReader(ref, jexl)
  return (i: number) => read(table.row(i))
}

// Each row's series, numbered in the order met: one per distinct pair of the
// row it stands in and its `by` value.
function seriesOf(
  table: FeatureTable,
  row: RowEncoding,
  by: FieldRef | undefined,
  jexl?: JexlInstance,
) {
  const n = table.length
  const readRow =
    typeof row === 'string'
      ? reader(table, row, jexl)
      : row
        ? (i: number) => row[i]
        : () => 0
  const readBy = by === undefined ? () => undefined : reader(table, by, jexl)
  const keys = new Map<unknown, Map<unknown, number>>()
  const series = new Uint32Array(n)
  let count = 0
  for (let i = 0; i < n; i++) {
    const r = readRow(i)
    let byRow = keys.get(r)
    if (!byRow) {
      byRow = new Map()
      keys.set(r, byRow)
    }
    const key = groupKey(readBy(i))
    let s = byRow.get(key)
    if (s === undefined) {
      s = count++
      byRow.set(key, s)
    }
    series[i] = s
  }
  return { series, count }
}

// The bases a window's frame reaches over from its row at the median row, the
// row counted where the frame leaves it out: each frame runs from the start
// `before` rows back to the start `after` rows on, cut at its series' ends, as
// the window step cut it.
function frameSpanBp(
  starts: Float64Array,
  order: Uint32Array,
  first: Uint32Array,
  [before, after]: [number, number],
) {
  const back = Math.min(before, 0)
  const on = Math.max(after, 0)
  const spans = new Float64Array(order.length)
  let n = 0
  for (let s = 0; s + 1 < first.length; s++) {
    const lo = first[s]!
    const m = first[s + 1]! - lo
    for (let j = 0; j < m; j++) {
      const a = Math.max(0, j + back)
      const b = Math.min(m - 1, j + on)
      spans[n++] = starts[order[lo + b]!]! - starts[order[lo + a]!]!
    }
  }
  return n === 0 ? undefined : spans.subarray(0, n).sort()[n >> 1]
}

// One in this many of a series' spacings may be a gap; the rest are its usual
// ones, so fewer than this many say nothing about which of them is. Sites as a
// file lists them lie too unevenly for more, a CpG line breaking 25 times in
// 400 kb at one in two. Bins take one in two, since where exons are a few bins
// long a third of their spacings are introns; a line over binned CpGs breaks
// more for it (ADR-184).
const SPACINGS_A_GAP = 5
const BINS_A_GAP = 2
// How many times the spread of the usual spacings a gap stands past them.
const SPREADS_TO_A_GAP = 18

/**
 * The stretch past which one series breaks: further than its frame reaches at
 * the usual spacing of its rows, and clear of the widest usual spacing by
 * several times their spread. So evenly spaced rows break as soon as the frame
 * cannot reach across, and scattered ones only where a stretch stands out.
 */
function seriesGapBp(spacings: Float64Array, rows: number, aGap: number) {
  spacings.sort()
  const tied = spacings.findIndex(d => d > 0)
  if (tied === -1) {
    return Infinity
  }
  const gaps = Math.floor((spacings.length - tied) / aGap)
  const usual = spacings.subarray(0, spacings.length - gaps)
  const widest = usual.at(-1)!
  const mean = usual.reduce((sum, d) => sum + d, 0) / usual.length
  // whole, as the drawn positions it is held against are rounded
  return Math.ceil(
    Math.max(rows * mean, widest + SPREADS_TO_A_GAP * (widest - usual[tied]!)),
  )
}

// Each series' own, since one plot may hold a base-resolution series beside
// one with a row every megabase.
function frameGapsBp(
  starts: Float64Array,
  order: Uint32Array,
  first: Uint32Array,
  [before, after]: [number, number],
  aGap: number,
) {
  const spacings = new Float64Array(order.length)
  return Float64Array.from({ length: first.length - 1 }, (_, s) => {
    const lo = first[s]!
    let n = lo
    for (let k = lo + 1; k < first[s + 1]!; k++) {
      const d = starts[order[k]!]! - starts[order[k - 1]!]!
      if (Number.isFinite(d)) {
        spacings[n++] = d
      }
    }
    return seriesGapBp(
      spacings.subarray(lo, n),
      Math.max(0, after - before),
      aGap,
    )
  })
}

function windowFrame(steps: readonly TransformStep[]) {
  const step = steps.findLast(s => s.type === 'window')
  if (step?.type !== 'window') {
    return undefined
  }
  const [before, after] = step.frame ?? DEFAULT_WINDOW_FRAME
  return before === null || after === null
    ? undefined
    : ([before, after] as [number, number])
}

// Whether a step stood the rows at the edges of its bins.
function standsAtBins(steps: readonly TransformStep[]) {
  return steps.some(
    s => s.type === 'bin' && (s.as ?? DEFAULT_BIN_AS)[0] === 'start',
  )
}

/**
 * #api
 * A path layer's table in series order, as {@link PathSpec} defines a series,
 * with each row's series beside it, the stretch past which each series breaks
 * and the bases a `window` step's frame spans at the median row. `steps` are
 * every step the layer's rows went through.
 */
export function pathSeries(
  table: FeatureTable,
  row: RowEncoding,
  path: PathSpec,
  steps: readonly TransformStep[],
  jexl?: JexlInstance,
) {
  const n = table.length
  const { series, count } = seriesOf(table, row, path.by, jexl)
  const readStart = numberReaderOf(table.column('start'))
  const starts = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const s = readStart(i)
    starts[i] = Number.isNaN(s) ? Infinity : s
  }
  const { order, first } = groupedStartOrder(series, count, starts)
  const ordered = new Uint32Array(n)
  for (let k = 0; k < n; k++) {
    ordered[k] = series[order[k]!]!
  }
  let rowOut: RowEncoding = row
  if (row !== undefined && typeof row !== 'string') {
    const permuted = new Uint32Array(n)
    for (let k = 0; k < n; k++) {
      permuted[k] = row[order[k]!]!
    }
    rowOut = permuted
  }
  const frame = windowFrame(steps)
  return {
    table: selectRows(table, order),
    row: rowOut,
    series: ordered,
    gapBp:
      path.gapBp ??
      (frame
        ? frameGapsBp(
            starts,
            order,
            first,
            frame,
            standsAtBins(steps) ? BINS_A_GAP : SPACINGS_A_GAP,
          )
        : undefined),
    frameBp: frame ? frameSpanBp(starts, order, first, frame) : undefined,
  }
}
