// The pieces of the transform steps that the fused kernels share with the
// steps themselves. Imported by relative path only, so none of it is a
// package subpath or part of the plugin ABI.
import { aggregateFieldName } from './aggregateFieldName.ts'
import { lowerBound } from './binarySearch.ts'
import {
  DerivedTable,
  NO_COLUMN,
  SourceTable,
  TableRow,
  numberReaderOf,
  readerOf,
  valueAt,
} from './featureTable.ts'
import { fieldReader, plainFieldName } from './fieldReader.ts'
import { isMissing, valueText } from './groupKeys.ts'
import { isJexl } from './jexlStrings.ts'
import { numericValue } from './numericValue.ts'

import type { Column, FeatureTable, MadeRows } from './featureTable.ts'
import type { JexlInstance } from './jexlStrings.ts'
import type {
  AggregateOp,
  AggregateStep,
  BinStep,
} from './markEncodingTypes.ts'
import type { Feature, SimpleFeatureSerialized } from './simpleFeature.ts'

export { BIN_OVERLAP_FIELD, DEFAULT_BIN_AS } from './stepOutputs.ts'

/**
 * A table's rows split into sections, each a contiguous range: `bounds[s]` is
 * where section `s` starts and `bounds[s + 1]` where it ends. A step keeps
 * its rows in section order, and one that groups rows groups within a
 * section, so a faceted request runs each step once over every section.
 */
export type Bounds = Uint32Array

export interface Staged {
  table: FeatureTable
  bounds: Bounds
}

// Section starts through a step whose rows came from its input's in order:
// each section starts at the first row whose parent row is in it.
export function boundsThrough(bounds: Bounds, parentRow: Uint32Array): Bounds {
  const out = new Uint32Array(bounds.length)
  let lo = 0
  for (let s = 0; s < bounds.length; s++) {
    lo = lowerBound(parentRow, bounds[s]!, lo)
    out[s] = lo
  }
  return out
}

/**
 * The entries a `flatten` fanned out, one row each over the container row it
 * came from. A container kept with nothing to fan out is a row of its own
 * that reads everything off itself.
 */
export abstract class FannedTable extends DerivedTable {
  override get madeFrom() {
    return true
  }

  /** A container kept with nothing to fan out: the row is the container. */
  abstract isKept(i: number): boolean

  abstract get hasKept(): boolean

  /**
   * Whether the entry is one of its container's child features, a BED12
   * block or a transcript's exon, so a hover or a click answers the
   * container; a keyed record or a plain value is a row in its own right.
   */
  abstract isChildFeature(i: number): boolean

  override row(i: number): Feature {
    return this.isKept(i) ? this.parent.row(this.parentOf(i)) : super.row(i)
  }
}

/**
 * The row of `root` that row `i` of `table` draws, whole or as one of its
 * child features, or undefined where a step made the row out of several (a
 * bin, an aggregate, a cell) or fanned out a record of its own.
 */
export function rootRowOf(table: FeatureTable, i: number, root: FeatureTable) {
  return rowUnder(
    table,
    i,
    root,
    (at, row) =>
      !at.madeFrom ||
      (at instanceof FannedTable && (at.isKept(row) || at.isChildFeature(row))),
  )
}

/**
 * The row of `root` that row `i` of `table` came out of, whole, as a child
 * feature, a fanned-out entry or a cell of it, or undefined where a step made
 * the row out of several (an aggregate, a coverage).
 */
export function sourceRowOf(
  table: FeatureTable,
  i: number,
  root: FeatureTable,
) {
  return rowUnder(table, i, root, () => true)
}

function rowUnder(
  table: FeatureTable,
  i: number,
  root: FeatureTable,
  passes: (at: DerivedTable, row: number) => boolean,
) {
  let at = table
  let row = i
  while (at !== root) {
    if (at instanceof SourceTable && at.from) {
      row = at.from.rows[row]!
      at = at.from.table
      continue
    }
    if (!(at instanceof DerivedTable) || !passes(at, row)) {
      return undefined
    }
    row = at.parentOf(row)
    at = at.parent
  }
  return row
}

/**
 * Row `i` of `table` as the feature a click opens and a hover highlights: the
 * outermost container it is a child feature of, else the row itself.
 */
export function wholeFeatureRow(table: FeatureTable, i: number) {
  let whole = table.row(i)
  let at = table
  let row = i
  while (at instanceof DerivedTable) {
    const up = at.parentOf(row)
    if (at instanceof FannedTable && at.isChildFeature(row)) {
      whole = at.parent.row(up)
    }
    row = up
    at = at.parent
  }
  return whole
}

/**
 * What a field reads off each of a table's rows, resolved once per step: a
 * plain name — which `jexl:feature.score` is a spelling of — reads the
 * table's column, and a dotted path or any other expression reads the row
 * itself, so a field a step wrote stands where the path begins. The one place
 * a step, a filter and a facet tell those spellings apart.
 */
export function tableReader(
  table: FeatureTable,
  ref: string,
  jexl: JexlInstance | undefined,
): (i: number) => unknown {
  const name = plainFieldName(ref)
  if (name !== undefined) {
    return readerOf(table.column(name))
  }
  const read = fieldReader(ref, jexl)
  return (i: number) => read(table.row(i))
}

// A step reads a name or a dotted path, never an expression of its own: a
// computed field is a `formula` step's to make. Every `jexl:` spelling is
// refused, the plain `jexl:feature.score` included, because the display's
// `step-field-expression` notice and `jbrowse validate` refuse that one and
// cannot do otherwise: @jbrowse/cli carries the rule list with no jexl parser,
// so it has no `plainFieldName` to narrow the rule with. A reader that ran what
// the notice called an error left a config working with an error on the track.
export function refuseExpression(ref: string, step: string) {
  if (!isJexl(ref)) {
    return
  }
  // `jexl:feature.score` is the plain name `score` written as an expression,
  // and a `formula` step is not what it needs — dropping the prefix is. The
  // notice says the same thing of both spellings because the CLI cannot tell
  // them apart; the thrown message can.
  const name = plainFieldName(ref)
  throw new Error(
    name === undefined
      ? `${step} field is a name or a dotted path, and a formula step in front computes one (${ref})`
      : `${step} field is a name or a dotted path, so it reads ${name} written as the name (${ref})`,
  )
}

export function stepReader(table: FeatureTable, ref: string, step: string) {
  refuseExpression(ref, step)
  return tableReader(table, ref, undefined)
}

export function stepNumberReader(
  table: FeatureTable,
  ref: string,
  step: string,
) {
  refuseExpression(ref, step)
  const name = plainFieldName(ref)
  if (name !== undefined) {
    return numberReaderOf(table.column(name))
  }
  const read = stepReader(table, ref, step)
  return (i: number) => numericValue(read(i))
}

/**
 * Each row's value as a number naming it, one per distinct `groupKey`, NaN
 * for a missing value: what a `distinct` op counts.
 */
export function stepDistinctReader(
  table: FeatureTable,
  ref: string,
  step: string,
) {
  const read = stepReader(table, ref, step)
  const ids = new Map<unknown, number>()
  return (i: number) => {
    const key = groupKey(read(i))
    let id = ids.get(key)
    if (id === undefined) {
      id = key === undefined || Number.isNaN(key) ? Number.NaN : ids.size
      ids.set(key, id)
    }
    return id
  }
}

/**
 * The value a group hands on for a field it grouped by: a missing value is
 * `undefined`, by `isMissing`, so a field that is absent, empty or a VCF's
 * `.` reads alike however it arrives, and a list holding one value is that
 * value, as a VCF's ALT and INFO fields arrive. A list of several stands as
 * the row holds it, so a `oneOf` behind an aggregate still tests its members.
 */
export function groupValue(value: unknown): unknown {
  return isMissing(value)
    ? undefined
    : Array.isArray(value) && value.length === 1
      ? value[0]
      : value
}

/**
 * The key a value groups under: its `groupValue`, a list of several as
 * `valueText` — a Map keys a list by identity, which made every row a group
 * of its own, and that text is the one the facet and the color key name it
 * by. `1` and `'1'` stay apart, as the config docs state.
 */
export function groupKey(value: unknown): unknown {
  // the two common types first, as `isMissing` reads them: a number and
  // non-blank text are their own key, and a row costs the rule below only
  // where its value is a list or missing
  if (
    typeof value === 'number' ||
    (typeof value === 'string' && value !== '')
  ) {
    return value
  }
  const held = groupValue(value)
  return Array.isArray(held) ? valueText(held) : held
}

export function binSize({ step }: BinStep) {
  if (!(step > 0)) {
    throw new Error(`a bin step needs a positive size (${step})`)
  }
  return step
}

/**
 * The fetched region an interval bin fused with its aggregate cuts its rows
 * to: a row on its `refName`, binned by its own `start` and `end`, makes no
 * piece outside the bins the region overlaps.
 */
export interface BinClip {
  refName: string
  /** Every name a stack's files have for the contig, where they disagree. */
  fileRefNames?: string[]
  start: number
  end: number
}

/**
 * Each row's interval and the bins it overlaps, `first` to `last`, with each
 * section's lowest and highest bin: `first` NaN where the ends are not
 * numbers or run backwards, or where `clip` leaves the row no bin, so the row
 * is no piece. A zero-length interval is its position's bin alone.
 */
export function intervalsOf(
  table: FeatureTable,
  [startField, endField]: [string, string],
  size: number,
  bounds: Bounds,
  clip?: BinClip,
) {
  const n = table.length
  const readStart = stepNumberReader(table, startField, 'a bin')
  const readEnd = stepNumberReader(table, endField, 'a bin')
  const clipTo =
    clip && startField === 'start' && endField === 'end'
      ? {
          refNames: clip.fileRefNames ?? [clip.refName],
          readRefName: readerOf(table.column('refName')),
          low: Math.floor(clip.start / size),
          high: Math.ceil(clip.end / size) - 1,
        }
      : undefined
  const start = new Float64Array(n)
  const end = new Float64Array(n)
  const firstBin = new Float64Array(n)
  const lastBin = new Float64Array(n)
  const sections = bounds.length - 1
  const lowBin = new Float64Array(sections).fill(Infinity)
  const highBin = new Float64Array(sections).fill(-Infinity)
  let pieces = 0
  for (let s = 0; s < sections; s++) {
    let low = Infinity
    let high = -Infinity
    for (let i = bounds[s]!; i < bounds[s + 1]!; i++) {
      const rowS = readStart(i)
      const rowE = readEnd(i)
      start[i] = rowS
      end[i] = rowE
      const clipped =
        clipTo !== undefined &&
        clipTo.refNames.includes(clipTo.readRefName(i) as string)
      const own = Math.floor(rowS / size)
      const first = clipped ? Math.max(own, clipTo.low) : own
      const upTo = clipped ? clipTo.high : Infinity
      if (
        Number.isFinite(rowS) &&
        Number.isFinite(rowE) &&
        rowE >= rowS &&
        first <= upTo &&
        (first === own || first * size < rowE)
      ) {
        // The last bin starting before the end, found by the product the
        // pieces are cut at.
        let last = first
        while (last < upTo && (last + 1) * size < rowE) {
          last++
        }
        firstBin[i] = first
        lastBin[i] = last
        pieces += last - first + 1
        if (first < low) {
          low = first
        }
        if (last > high) {
          high = last
        }
      } else {
        firstBin[i] = Number.NaN
      }
    }
    lowBin[s] = low
    highBin[s] = high
  }
  return {
    start,
    end,
    first: firstBin,
    last: lastBin,
    pieces,
    lowBin,
    highBin,
  }
}

/**
 * Rows a step made from nothing: an `aggregate`'s groups and a `coverage`'s
 * runs, carrying only the fields they wrote and an id from their span, with
 * no feature to hang from.
 */
export class MadeTable implements MadeRows {
  readonly length: number
  private readonly columns: ReadonlyMap<string, Column>
  private readonly tags: (i: number) => string

  constructor(
    length: number,
    columns: ReadonlyMap<string, Column>,
    tags: (i: number) => string,
  ) {
    this.length = length
    this.columns = columns
    this.tags = tags
  }

  column(field: string): Column {
    return field === 'uniqueId'
      ? { kind: 'value', read: i => this.id(i) }
      : (this.columns.get(field) ?? NO_COLUMN)
  }

  id(i: number) {
    const at = (field: string) => String(valueAt(this.column(field), i))
    return `${at('refName')}:${at('start')}-${at('end')}${this.tags(i)}`
  }

  parentOfRow() {
    return undefined
  }

  row(i: number): Feature {
    return new TableRow(this, i)
  }

  json(i: number): SimpleFeatureSerialized {
    const out: Record<string, unknown> = {}
    for (const [field, column] of this.columns) {
      out[field] = valueAt(column, i)
    }
    out.uniqueId = this.id(i)
    return out as SimpleFeatureSerialized
  }
}

export function valueColumn(values: readonly unknown[]): Column {
  return { kind: 'value', read: i => values[i] }
}

// An aggregate's groups as rows, section by section: the groupby fields, the
// ops, and the reference name and extent each group spans.
export function madeGroups({
  groups,
  keys,
  ops,
  step,
  refNames,
  start,
  end,
  sectionOf,
  sections,
}: {
  groups: number
  keys: readonly [string, unknown[]][]
  ops: readonly Column[]
  step: AggregateStep
  refNames: unknown[]
  start: Float64Array
  end: Float64Array
  sectionOf: ArrayLike<number>
  sections: number
}): Staged {
  const columns = new Map<string, Column>()
  for (const [field, values] of keys) {
    columns.set(field, valueColumn(values))
  }
  for (const [k, agg] of step.ops.entries()) {
    columns.set(aggregateFieldName(agg), ops[k]!)
  }
  columns.set('refName', valueColumn(refNames))
  columns.set('start', { kind: 'number', values: start, at: undefined })
  columns.set('end', { kind: 'number', values: end, at: undefined })

  const serial = new Uint32Array(groups)
  const out = new Uint32Array(sections)
  let s = 0
  for (let g = 0; g < groups; g++) {
    while (s < sectionOf[g]!) {
      s++
      out[s] = g
    }
    serial[g] = g - out[s]!
  }
  for (s++; s < sections; s++) {
    out[s] = groups
  }
  return {
    table: new MadeTable(groups, columns, g => `#${serial[g]}`),
    bounds: out,
  }
}

// Whether an op reads its `weight`: a weight moves no minimum, maximum or
// distinct count.
export function isWeighted({ op, weight }: AggregateOp) {
  return (
    weight !== undefined && op !== 'min' && op !== 'max' && op !== 'distinct'
  )
}

/**
 * One op's running sums per group, which the aggregate and the binned
 * aggregate both add rows to in row order, so the two answer the same
 * doubles. An unweighted row adds a weight of 1, which leaves every sum what
 * it was before weights.
 */
export class OpSums {
  readonly op: AggregateOp['op']
  private readonly readsValue: boolean
  readonly sum: Float64Array
  readonly weight: Float64Array
  readonly min: Float64Array
  readonly max: Float64Array

  constructor({ op, field }: AggregateOp, groups: number) {
    if (op !== 'count' && field === undefined) {
      throw new Error(`an aggregate ${op} needs a field`)
    }
    this.op = op
    this.readsValue = op !== 'count'
    this.sum = new Float64Array(groups)
    this.weight = new Float64Array(groups)
    this.min = new Float64Array(groups).fill(Infinity)
    this.max = new Float64Array(groups).fill(-Infinity)
  }

  add(g: number, v: number, w: number) {
    if ((this.readsValue && !Number.isFinite(v)) || !Number.isFinite(w)) {
      return
    }
    this.weight[g]! += w
    if (this.readsValue) {
      this.sum[g]! += v * w
      if (v < this.min[g]!) {
        this.min[g] = v
      }
      if (v > this.max[g]!) {
        this.max[g] = v
      }
    }
  }

  column(groups: number): Column {
    const { op } = this
    if (op === 'count' || op === 'sum') {
      const values = (op === 'count' ? this.weight : this.sum).slice(0, groups)
      return { kind: 'number', values, at: undefined }
    }
    const values = new Float64Array(groups)
    for (let g = 0; g < groups; g++) {
      values[g] =
        this.weight[g] === 0
          ? Number.NaN
          : op === 'mean'
            ? this.sum[g]! / this.weight[g]!
            : op === 'min'
              ? this.min[g]!
              : this.max[g]!
    }
    return { kind: 'number', values, at: undefined, nanIsAbsent: true }
  }
}

/**
 * A `distinct` op's column: per group, the number of different ids
 * `stepDistinctReader` gives its rows, a missing value's NaN not counted.
 * Apart from `OpSums`, so the numeric ops' loop takes no branch for it.
 */
export function distinctColumn(
  readId: (i: number) => number,
  groupOf: Uint32Array,
  groups: number,
): Column {
  const counts = new Float64Array(groups)
  const seen = new Set<number>()
  for (let i = 0; i < groupOf.length; i++) {
    const id = readId(i)
    const g = groupOf[i]!
    const key = id * groups + g
    if (!Number.isNaN(id) && !seen.has(key)) {
      seen.add(key)
      counts[g]! += 1
    }
  }
  return { kind: 'number', values: counts, at: undefined }
}

// The rows grouped, groups in index order, each group's rows in start order;
// and where each group's rows begin, `first[groups]` closing the last.
export function groupedStartOrder(
  groupOf: Uint32Array,
  groups: number,
  starts: Float64Array,
) {
  const n = groupOf.length
  const first = new Uint32Array(groups + 1)
  for (let i = 0; i < n; i++) {
    first[groupOf[i]! + 1]!++
  }
  for (let g = 0; g < groups; g++) {
    first[g + 1]! += first[g]!
  }
  const order = new Uint32Array(n)
  const next = first.slice(0, groups)
  for (let i = 0; i < n; i++) {
    order[next[groupOf[i]!]!++] = i
  }
  for (let g = 0; g < groups; g++) {
    const rows = order.subarray(first[g], first[g + 1])
    let sorted = true
    for (let k = 1; k < rows.length && sorted; k++) {
      sorted = starts[rows[k]!]! >= starts[rows[k - 1]!]!
    }
    if (!sorted) {
      sortByStart(rows, starts)
    }
  }
  return { order, first }
}

// Rows in start order, ties in the order they came: a start and a row packed
// into one double and sorted without a comparator, which leaves the typed
// sort's fast path only where the packing could not be exact.
export function sortByStart(rows: Uint32Array, starts: Float64Array) {
  const n = rows.length
  let lo = Infinity
  let hi = -Infinity
  let whole = true
  for (let k = 0; k < n; k++) {
    const v = starts[rows[k]!]!
    if (v < lo) {
      lo = v
    }
    if (v > hi) {
      hi = v
    }
    whole &&= Number.isInteger(v)
  }
  if (whole && (hi - lo + 1) * n < Number.MAX_SAFE_INTEGER) {
    const keys = new Float64Array(n)
    for (let k = 0; k < n; k++) {
      keys[k] = (starts[rows[k]!]! - lo) * n + k
    }
    keys.sort()
    const placed = Uint32Array.from(rows)
    for (let k = 0; k < n; k++) {
      rows[k] = placed[keys[k]! % n]!
    }
  } else {
    rows.sort((a, b) => starts[a]! - starts[b]! || a - b)
  }
}

// Each row's group, numbered in the order groups are first met, a section
// being the outermost level: the groups keyed by `groupKey`, one Map level per
// groupby field, where a string key built per row was the aggregate's whole
// cost.
export function groupRows(
  n: number,
  bounds: Bounds,
  reads: readonly ((i: number) => unknown)[],
) {
  type Trie = Map<unknown, Trie | number>
  const groupOf = new Uint32Array(n)
  const firstRow: number[] = []
  const sectionOf: number[] = []
  const last = reads.length - 1
  for (let s = 0; s + 1 < bounds.length; s++) {
    const root: Trie = new Map()
    for (let i = bounds[s]!; i < bounds[s + 1]!; i++) {
      let g: number
      if (reads.length === 0) {
        g =
          firstRow.length > 0 && sectionOf.at(-1) === s
            ? firstRow.length - 1
            : -1
        if (g < 0) {
          g = firstRow.length
          firstRow.push(i)
          sectionOf.push(s)
        }
      } else {
        let node = root
        for (let l = 0; l < last; l++) {
          const v = groupKey(reads[l]!(i))
          let next = node.get(v) as Trie | undefined
          if (!next) {
            next = new Map()
            node.set(v, next)
          }
          node = next
        }
        const v = groupKey(reads[last]!(i))
        let at = node.get(v) as number | undefined
        if (at === undefined) {
          at = firstRow.length
          node.set(v, at)
          firstRow.push(i)
          sectionOf.push(s)
        }
        g = at
      }
      groupOf[i] = g
    }
  }
  return { groupOf, firstRow, sectionOf }
}
