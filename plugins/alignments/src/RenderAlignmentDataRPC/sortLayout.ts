import {
  READ_SPLICED,
  READ_SPLIT,
  svSignalTier,
} from '@jbrowse/alignments-core'
import { SAM_FLAG_SECONDARY } from '@jbrowse/cigar-utils'
import Flatbush from '@jbrowse/core/util/flatbush'
import { placeRect } from '@jbrowse/core/util/layouts/placeRect'

import { emptyLinkedReadLinesUploadData } from '../features/linkedReads/types.ts'
import { emptyOverlapsUploadData } from '../features/overlap/types.ts'
import { GAP_DELETION } from '../shaders/slang/gap.consts.generated.ts'
import { fieldTag } from '../shared/facetLabels.ts'
import {
  INTERBASE_HARDCLIP,
  INTERBASE_INSERTION,
  INTERBASE_SOFTCLIP,
} from '../shared/types.ts'
import { MAPQ_UNAVAILABLE, firstOfPairStrand } from '../shared/util.ts'
import { UNCAPPED } from './types.ts'

import type { LayoutOrder, SortColumn } from '../shared/types.ts'
import type {
  LaidOutPileupData,
  RowCap,
  RowCapSource,
  WorkerPileupData,
} from './types'
import type { ReadKey, ReadKeys } from '@jbrowse/alignments-core'

const DELETION_CHAR = 42 // '*'

// Sort fields that rank reads by the longest interbase event at the sort
// position, mapped to the interbase kind each one measures. A lookup miss is
// what identifies the comparator-based fields (strand/firstOfPairStrand/tag), so this table is
// the whole "is this an interbase sort" test.
const INTERBASE_SORT_FIELDS: Partial<Record<string, number>> = {
  insertion: INTERBASE_INSERTION,
  softclip: INTERBASE_SOFTCLIP,
  hardclip: INTERBASE_HARDCLIP,
}

/**
 * Total order over read indices, used as the final tiebreak of every placement
 * order in this file: genomic span first, then the read's unique id.
 *
 * The id matters. First-fit-lowest-row placement is arrival-order-sensitive by
 * construction and JS sort is stable, so a comparator that leaves ties hands
 * them to array position — i.e. to whatever order the worker happened to emit
 * reads in. Nothing guarantees that order, so layout was a function of the read
 * set AND its arrival order; comparators here must be total so it is a function
 * of the set alone. (This was suspected of causing the cross-backend gate's
 * pileup drift, but never confirmed to — see browser-tests/crossBackendGate.ts.)
 *
 * Span is compared first, so the key compare only runs for reads sharing both
 * endpoints. The key is numeric for BAM/CRAM and the id string otherwise
 * (alignments-core/src/readIdentity.ts), and `<`/`>` totally order either — a numeric file
 * offset and a lexicographic id are equally arbitrary, and all this has to be is
 * a function of the read set.
 */
function compareReadsCanonically(
  readPositions: Uint32Array,
  readKeys: ReadKeys,
  a: number,
  b: number,
) {
  const startDiff = readPositions[a * 2]! - readPositions[b * 2]!
  if (startDiff !== 0) {
    return startDiff
  }
  const endDiff = readPositions[a * 2 + 1]! - readPositions[b * 2 + 1]!
  if (endDiff !== 0) {
    return endDiff
  }
  const ia = readKeys[a]!
  const ib = readKeys[b]!
  return ia < ib ? -1 : ia > ib ? 1 : 0
}

function sortByMapWithUnknownsLast(
  arr: number[],
  map: Map<number, number>,
  desc: boolean,
  data: WorkerPileupData,
) {
  const { readPositions, readKeys } = data
  arr.sort((a, b) => {
    const aVal = map.get(a) ?? 0
    const bVal = map.get(b) ?? 0
    if (aVal !== 0 && bVal === 0) {
      return -1
    }
    if (aVal === 0 && bVal !== 0) {
      return 1
    }
    const byVal = desc ? bVal - aVal : aVal - bVal
    return byVal !== 0
      ? byVal
      : compareReadsCanonically(readPositions, readKeys, a, b)
  })
}

function buildSoftclipExpansions(data: WorkerPileupData) {
  const expansions = new Map<number, { start: number; end: number }>()
  for (let i = 0; i < data.interbasePositions.length; i++) {
    if (data.interbaseTypes[i] !== INTERBASE_SOFTCLIP) {
      continue
    }
    const readIdx = data.interbaseReadIndices[i]!
    const pos = data.interbasePositions[i]!
    const len = data.interbaseLengths[i]!
    const readStart = data.readPositions[readIdx * 2]!
    // A left clip sits at the read's leftmost mapped base and expands the read
    // leftward; a right clip sits past the rightmost base and expands rightward.
    // readStart is the read's true alignment start, so a left clip sits exactly
    // on it.
    const isLeftClip = pos <= readStart
    const clipStart = isLeftClip ? pos - len : pos
    const clipEnd = clipStart + len
    const existing = expansions.get(readIdx)
    if (!existing) {
      expansions.set(readIdx, { start: clipStart, end: clipEnd })
    } else {
      if (clipStart < existing.start) {
        existing.start = clipStart
      }
      if (clipEnd > existing.end) {
        existing.end = clipEnd
      }
    }
  }
  return expansions.size > 0 ? expansions : undefined
}

// Per-read effective [start,end) (softclip-expanded when `expansions` present) as
// two parallel arrays, computed once. The single spelling of the soft-clip union
// rule, so no caller can expand a read differently from the layout that places
// it. Parallel arrays rather than `{start,end}` objects because the order-building
// sort comparators compare extents O(n log n) times and every object would be an
// allocation.
interface ReadExtents {
  starts: Float64Array
  ends: Float64Array
}
function buildReadExtents(
  data: WorkerPileupData,
  expansions: Map<number, { start: number; end: number }> | undefined,
  numReads: number,
): ReadExtents {
  const starts = new Float64Array(numReads)
  const ends = new Float64Array(numReads)
  for (let i = 0; i < numReads; i++) {
    const s = data.readPositions[i * 2]!
    const e = data.readPositions[i * 2 + 1]!
    const exp = expansions?.get(i)
    starts[i] = exp ? Math.min(s, exp.start) : s
    ends[i] = exp ? Math.max(e, exp.end) : e
  }
  return { starts, ends }
}

// Widest [start,end) first (by span), genomic start as a deterministic tiebreak
// — so the largest alignments take the lowest rows. Shared by the single-region
// and multi-region largest-first orderings so the rule can't drift.
function compareByExtentDesc(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
) {
  const byExtent = bEnd - bStart - (aEnd - aStart)
  return byExtent !== 0 ? byExtent : aStart - bStart
}

// Project a per-read Y layout onto a per-record `*Ys` array via each record's
// parent-read index. Every row-instanced feature (gap, mismatch, interbase, …)
// derives its row this way, so `cloneWithLayout` calls this once per feature kind
// instead of spelling the same loop seven times.
function remapYs(readIndices: Uint32Array, readYs: Uint16Array) {
  const out = new Uint16Array(readIndices.length)
  for (let i = 0; i < readIndices.length; i++) {
    out[i] = readYs[readIndices[i]!]!
  }
  return out
}

// Build the per-read sort key for the two data-driven sort fields: the base
// call at `sortPos` (base) or the longest interbase length within `within`
// bases of `sortPos` (insertion/softclip/hardclip). `desc` is true for
// interbases (longest first) and false for base calls. Returns undefined for
// the comparator-based fields (strand/firstOfPairStrand/tag), which don't go through a key map.
function buildSortKeyMap(
  data: WorkerPileupData,
  { field, pos: sortPos, within = 0 }: SortColumn,
): { map: Map<number, number>; desc: boolean } | undefined {
  let result: { map: Map<number, number>; desc: boolean } | undefined
  const targetType = INTERBASE_SORT_FIELDS[field]
  if (field === 'base') {
    const { mismatchReadIndices, mismatchPositions, mismatchBases } = data
    const { gapReadIndices, gapPositions, gapTypes } = data
    const baseAtPos = new Map<number, number>()
    for (let i = 0; i < mismatchPositions.length; i++) {
      if (mismatchPositions[i] === sortPos) {
        baseAtPos.set(mismatchReadIndices[i]!, mismatchBases[i]!)
      }
    }
    for (let i = 0; i < gapPositions.length / 2; i++) {
      if (gapTypes[i] === GAP_DELETION) {
        const gapStart = gapPositions[i * 2]!
        const gapEnd = gapPositions[i * 2 + 1]!
        if (gapStart <= sortPos && gapEnd > sortPos) {
          const readIdx = gapReadIndices[i]!
          if (!baseAtPos.has(readIdx)) {
            baseAtPos.set(readIdx, DELETION_CHAR)
          }
        }
      }
    }
    result = { map: baseAtPos, desc: false }
  } else if (targetType !== undefined) {
    const { interbaseReadIndices, interbasePositions } = data
    const { interbaseLengths, interbaseTypes } = data
    const lengthAtPos = new Map<number, number>()
    for (let i = 0; i < interbasePositions.length; i++) {
      if (
        interbaseTypes[i] === targetType &&
        Math.abs(interbasePositions[i]! - sortPos) <= within
      ) {
        const readIdx = interbaseReadIndices[i]!
        const len = interbaseLengths[i]!
        if (len > (lengthAtPos.get(readIdx) ?? 0)) {
          lengthAtPos.set(readIdx, len)
        }
      }
    }
    result = { map: lengthAtPos, desc: true }
  }
  return result
}

// A pair-orientation column sort's rank by `pairOrientationToNum` (0 none, 1
// LR, 2 RL, 3 RR, 4 LL): the abnormal orientations lift above the normal LR,
// in the field's own level order, and a read with none sinks last.
const PAIR_ORIENTATION_RANK = [4, 3, 0, 1, 2]

function sortOverlappingByIndex(
  overlapping: number[],
  data: WorkerPileupData,
  sortColumn: SortColumn,
  keyMap: { map: Map<number, number>; desc: boolean } | undefined,
) {
  const { field } = sortColumn
  const { readPositions, readKeys, sortTagValues } = data
  const canonical = (a: number, b: number) =>
    compareReadsCanonically(readPositions, readKeys, a, b)
  if (keyMap) {
    sortByMapWithUnknownsLast(overlapping, keyMap.map, keyMap.desc, data)
  } else if (field === 'strand') {
    const { readStrands } = data
    overlapping.sort(
      (a, b) => readStrands[b]! - readStrands[a]! || canonical(a, b),
    )
  } else if (field === 'firstOfPairStrand') {
    const { readStrands, readFlags } = data
    const valueOf = (i: number) =>
      firstOfPairStrand(readStrands[i]!, readFlags[i]!)
    overlapping.sort((a, b) => valueOf(b) - valueOf(a) || canonical(a, b))
  } else if (field === 'mapq') {
    const { readMapqs } = data
    const valueOf = (i: number) => {
      const mapq = readMapqs[i]!
      return mapq === MAPQ_UNAVAILABLE ? -1 : mapq
    }
    overlapping.sort((a, b) => valueOf(b) - valueOf(a) || canonical(a, b))
  } else if (field === 'pairOrientation') {
    const { readPairOrientations } = data
    overlapping.sort(
      (a, b) =>
        PAIR_ORIENTATION_RANK[readPairOrientations[a]!]! -
          PAIR_ORIENTATION_RANK[readPairOrientations[b]!]! || canonical(a, b),
    )
  } else if (fieldTag(field) !== undefined && sortTagValues) {
    // Numeric sort only when every present value parses as a number. A single
    // numeric-looking first value must not decide the mode for a column of
    // string tags — that garbled string tags into NaN comparisons. A missing
    // value sorts last in both modes: as 0 it outranked every negative score.
    const allNumeric = overlapping.every(i => {
      const v = sortTagValues[i]
      return v === undefined || v === '' || !Number.isNaN(Number(v))
    })
    if (allNumeric) {
      const valueOf = (i: number) => {
        const v = sortTagValues[i]
        return v === undefined || v === ''
          ? Number.NEGATIVE_INFINITY
          : Number(v)
      }
      overlapping.sort((a, b) => valueOf(b) - valueOf(a) || canonical(a, b))
    } else {
      overlapping.sort(
        (a, b) =>
          (sortTagValues[b] ?? '').localeCompare(sortTagValues[a] ?? '') ||
          canonical(a, b),
      )
    }
  } else {
    // A tag sort whose values never arrived: canonically, so it degrades to a
    // deterministic layout rather than an unstable one.
    overlapping.sort(canonical)
  }
}

/**
 * Split the reads into the ones a position sort ranks — in ranked order — and
 * the rest, which fill gaps around them in whatever order the caller places
 * them.
 *
 * MEMBERSHIP IS NOT JUST "this read's alignment covers sortPos". An interbase
 * mark sits BETWEEN reference bases, so a right-edge soft or hard clip (and a
 * trailing insertion) is recorded at the read's EXCLUSIVE end — which
 * `end > sortPos` rejects. That dropped exactly the reads a clip sort exists to
 * raise: at a breakpoint the clipped reads sank BELOW the ones reading through
 * it, the precise inverse of the request, and since the track menu shows every
 * interbase type with "Base pair" checked, the sort still read as applied. A
 * read carrying a ranked mark at sortPos therefore counts however its alignment
 * ends. Left-edge clips sit on the read's own start and always passed, so the
 * feature worked on half its inputs.
 *
 * Shared by both layout paths for the same reason `sortForRegions` is: the two
 * spelled the span test separately, and a rule spelled twice is one that drifts.
 */
function partitionBySort(data: WorkerPileupData, sortColumn: SortColumn) {
  const { pos: sortPos } = sortColumn
  const { readPositions } = data
  const keyMap = buildSortKeyMap(data, sortColumn)
  const ranked: number[] = []
  const rest: number[] = []
  for (let i = 0; i < data.readKeys.length; i++) {
    const start = readPositions[i * 2]!
    const end = readPositions[i * 2 + 1]!
    if ((start <= sortPos && end > sortPos) || keyMap?.map.has(i)) {
      ranked.push(i)
    } else {
      rest.push(i)
    }
  }
  sortOverlappingByIndex(ranked, data, sortColumn, keyMap)
  return { ranked, rest }
}

// Place a rect but never let the layout grow past `maxRows` rows. When
// placeRect opens a row beyond the cap (it has no limit by design) we pop that
// overflow row back off and return the `maxRows` sentinel, which renders flush
// against the content bottom (just out of view) so capped reads don't expand
// the pileup. Callers treat a `maxRows` result as truncation. A bare number
// rather than a {y, overflow} pair so the per-read hot loop allocates nothing.
//
// `maxRows` is bounded ≤ 65534 by the caller so the sentinel and every real row
// index fit the Uint16Array — at >65535x coverage the raw count would wrap.
export function placeRectCapped(
  rows: number[][],
  start: number,
  end: number,
  maxRows: number,
) {
  const y = placeRect(rows, start, end)
  const overflow = y >= maxRows
  if (overflow) {
    rows.pop()
  }
  return overflow ? maxRows : y
}

export interface Placement {
  maxY: number
  truncated: boolean
}

// `place` lays `items` out from `firstRow` down under its own cap, so the
// secondary alignments get the rows the others leave and share their sentinel
// row when none are left (ADR-291).
export function stackSecondaryBelow<T>(
  order: readonly T[],
  isSecondary: (item: T) => boolean,
  maxRows: number,
  place: (items: T[], maxRows: number, firstRow: number) => Placement,
): Placement {
  const top = place(
    order.filter(item => !isSecondary(item)),
    maxRows,
    0,
  )
  const below = place(order.filter(isSecondary), maxRows - top.maxY, top.maxY)
  return {
    maxY: top.maxY + below.maxY,
    truncated: top.truncated || below.truncated,
  }
}

function isSecondaryRead(data: WorkerPileupData, i: number) {
  return (data.readFlags[i]! & SAM_FLAG_SECONDARY) !== 0
}

function placeSecondaryBelow(
  data: WorkerPileupData,
  order: number[] | undefined,
  maxRows: number,
  place: (
    ids: number[] | undefined,
    maxRows: number,
    firstRow: number,
  ) => Placement,
) {
  return data.readFlags.some((_, i) => isSecondaryRead(data, i))
    ? stackSecondaryBelow(
        order ?? Array.from({ length: data.readKeys.length }, (_, k) => k),
        i => isSecondaryRead(data, i),
        maxRows,
        place,
      )
    : place(order, maxRows, 0)
}

// Read count at which the interval-partitioning fast path in `computeLayout`
// beats the placeRect row-scan. Below this, pileup depth is low enough that the
// scan's O(reads * depth) is already sub-millisecond and the heap bookkeeping
// isn't worth it (microbench crossover is ~break-even at gene-scale depth, then
// 10-395x at 200x-8000x coverage). The fast path is output-identical, so this
// threshold is purely a performance gate, never a correctness one.
const LAYOUT_HEAP_MIN_READS = 20000

// Min-heap over a numeric key carrying a numeric value, backed by two parallel
// arrays (no per-node object allocation). Used by `partitionStartSorted` for
// the row-free queue (key=padded end, value=row index) and the lowest-free-row
// queue (key=value=row index).
class MinHeap {
  private keys: number[] = []
  private vals: number[] = []
  get size() {
    return this.keys.length
  }
  peekKey() {
    return this.keys[0]!
  }
  push(key: number, val: number) {
    const { keys, vals } = this
    let c = keys.length
    keys.push(key)
    vals.push(val)
    while (c > 0) {
      const p = (c - 1) >> 1
      if (keys[p]! <= keys[c]!) {
        break
      }
      const tk = keys[p]!
      keys[p] = keys[c]!
      keys[c] = tk
      const tv = vals[p]!
      vals[p] = vals[c]!
      vals[c] = tv
      c = p
    }
  }
  // remove and return the value whose key is smallest
  pop() {
    const { keys, vals } = this
    const m = keys.length - 1
    const top = vals[0]!
    keys[0] = keys[m]!
    vals[0] = vals[m]!
    keys.pop()
    vals.pop()
    const len = keys.length
    let c = 0
    for (;;) {
      const l = 2 * c + 1
      const r = l + 1
      let s = c
      if (l < len && keys[l]! < keys[s]!) {
        s = l
      }
      if (r < len && keys[r]! < keys[s]!) {
        s = r
      }
      if (s === c) {
        break
      }
      const tk = keys[s]!
      keys[s] = keys[c]!
      keys[c] = tk
      const tv = vals[s]!
      vals[s] = vals[c]!
      vals[c] = tv
      c = s
    }
    return top
  }
}

/**
 * Placement order for a plain pileup: genomic span, then read id. Returns
 * undefined when the array is already in that order, which is the normal case —
 * worker output is start-sorted, so the only reads that can be out of place are
 * ones sharing a start whose ids happen to descend. The caller then walks the
 * array directly and no permutation is allocated.
 *
 * The O(n) check is what makes the invariant free in the common case. Sorting
 * unconditionally costs ~23ms at 300k reads on a layout MobX recomputes on sort
 * toggles and resize; sorting only the equal-start runs was slower still
 * (~30ms — many small sorts plus the slicing beat one optimized sort).
 */
function buildCanonicalOrder(data: WorkerPileupData, numReads: number) {
  const { readPositions, readKeys } = data
  for (let i = 1; i < numReads; i++) {
    if (compareReadsCanonically(readPositions, readKeys, i - 1, i) > 0) {
      return Array.from({ length: numReads }, (_, k) => k).sort((a, b) =>
        compareReadsCanonically(readPositions, readKeys, a, b),
      )
    }
  }
  return undefined
}

// Read indices sorted by expanded left edge (soft-clip-aware), genomic start as
// tiebreak. The placeRect algorithm and the fast path need left-to-right
// ordering.
function buildSoftclipOrder(
  data: WorkerPileupData,
  ext: ReadExtents,
  numReads: number,
) {
  const { readPositions, readKeys } = data
  return Array.from({ length: numReads }, (_, i) => i).sort(
    (a, b) =>
      ext.starts[a]! - ext.starts[b]! ||
      compareReadsCanonically(readPositions, readKeys, a, b),
  )
}

// How high each lifting order lifts a read, from its category bits: 0 stays
// put, and a higher tier sits above a lower one. `svSignal` is tiered
// (`svSignalTier`); the others lift one class.
const LIFT_TIER: Partial<Record<LayoutOrder, (bits: number) => number>> = {
  spliced: bits => +((bits & READ_SPLICED) !== 0),
  split: bits => +((bits & READ_SPLIT) !== 0),
  svSignal: svSignalTier,
}

// Each read's tier under the order, or undefined for an order that lifts no
// class.
function liftedTiers(
  layoutOrder: LayoutOrder,
  data: WorkerPileupData,
  numReads: number,
) {
  const tierOf = LIFT_TIER[layoutOrder]
  if (tierOf === undefined) {
    return undefined
  }
  const lifted = new Uint8Array(numReads)
  for (let i = 0; i < numReads; i++) {
    lifted[i] = tierOf(data.readCategoryBits[i]!)
  }
  return lifted
}

// The lifted reads take the lowest rows, highest tier first and each tier in
// canonical order — so on RNA-seq the junction-spanning reads sit together at
// the top instead of interleaving with the unspliced majority, and at a
// breakpoint the reads that cross it do. Not start-monotone, so the caller
// takes the row-scan path.
function buildLiftedFirstOrder(
  data: WorkerPileupData,
  numReads: number,
  lifted: Uint8Array,
) {
  const { readPositions, readKeys } = data
  return Array.from({ length: numReads }, (_, i) => i).sort(
    (a, b) =>
      lifted[b]! - lifted[a]! ||
      compareReadsCanonically(readPositions, readKeys, a, b),
  )
}

// Placement order that puts the widest features first — by on-screen extent
// (soft-clip aware), genomic start as a deterministic tiebreak. Placed
// first-fit-lowest-row, the widest features take the lowest rows so large
// alignments cluster at the top instead of interleaving with small ones (the
// LGVSyntenyDisplay default). Not start-monotone, so the placement loop uses the
// row-scan rather than the interval-partitioning fast path.
function buildLargeFirstOrder(
  data: WorkerPileupData,
  ext: ReadExtents,
  numReads: number,
) {
  const { readPositions, readKeys } = data
  return Array.from({ length: numReads }, (_, i) => i).sort(
    (a, b) =>
      compareByExtentDesc(
        ext.starts[a]!,
        ext.ends[a]!,
        ext.starts[b]!,
        ext.ends[b]!,
      ) || compareReadsCanonically(readPositions, readKeys, a, b),
  )
}

/**
 * First-fit-lowest-row pileup layout via interval-partitioning min-heaps:
 * O(reads * log depth) instead of the placeRect row-scan's O(reads * depth).
 * Reads must be visited in non-decreasing start order (`order` = the soft-clip
 * or canonical placement order, or undefined when the array is already in it).
 * Returns null if a start ever goes
 * backwards, so the caller falls back to the row-scan. Output is identical to
 * repeated `placeRectCapped` for monotone input — same lowest-free-row choice
 * and the same `maxRows` overflow sentinel — verified in sortLayout.test.ts.
 */
function partitionStartSorted(
  data: WorkerPileupData,
  order: number[] | undefined,
  ext: ReadExtents | undefined,
  maxRows: number,
  readYs: Uint16Array,
  firstRow: number,
): Placement | null {
  const { readPositions } = data
  const n = order ? order.length : readYs.length
  const active = new MinHeap() // key=padded end, value=row index; frees lowest end
  const free = new MinHeap() // key=value=freed row index; reuses lowest index
  let nextNew = 0
  let truncated = false
  // -Infinity, not -1: a soft-clip-expanded start can go negative near a contig
  // start, and -1 would spuriously bail the whole region to the row-scan.
  let prevStart = Number.NEGATIVE_INFINITY
  for (let k = 0; k < n; k++) {
    const i = order ? order[k]! : k
    const start = ext ? ext.starts[i]! : readPositions[i * 2]!
    if (start < prevStart) {
      return null
    }
    prevStart = start
    const paddedEnd = (ext ? ext.ends[i]! : readPositions[i * 2 + 1]!) + 2

    // release every row whose last interval ends at/before this read's start
    while (active.size > 0 && active.peekKey() <= start) {
      const freed = active.pop()
      free.push(freed, freed)
    }

    if (free.size > 0) {
      const idx = free.pop()
      readYs[i] = firstRow + idx
      active.push(paddedEnd, idx)
    } else if (nextNew < maxRows) {
      const idx = nextNew++
      readYs[i] = firstRow + idx
      active.push(paddedEnd, idx)
    } else {
      readYs[i] = firstRow + maxRows
      truncated = true
    }
  }
  return { maxY: nextNew, truncated }
}

/**
 * Compute pileup row layout for a single region. Returns
 * readYs[i] = pileup row for read i, maxY = total row count, and `truncated`
 * when `maxRows` clipped the stack.
 */
export function computeLayout(
  data: WorkerPileupData,
  showSoftClips?: boolean,
  maxRows = Number.POSITIVE_INFINITY,
  layoutOrder: LayoutOrder = 'position',
) {
  const numReads = data.readKeys.length
  const expansions = showSoftClips ? buildSoftclipExpansions(data) : undefined

  const readYs = new Uint16Array(numReads)

  // Largest-first sorts by extent (not start); soft-clip sorts by expanded left
  // edge; plain pileup is already in genomic (start) order from the worker. The
  // start-monotone cases can use the interval-partitioning fast path below;
  // largest-first can't (its order isn't start-sorted). Extents are precomputed
  // only when an ordering (or the row-scan below) will read them — the plain
  // start-monotone fast path reads readPositions directly and needs none.
  const needsExtents = layoutOrder === 'length' || showSoftClips
  const ext = needsExtents
    ? buildReadExtents(data, expansions, numReads)
    : undefined
  // The plain path gets a canonical order too. Worker output is start-sorted, so
  // array position already decides only among reads sharing a start — but that
  // is exactly the tie that made layout depend on arrival order, so it has to be
  // resolved by read identity rather than left to the emit order. Still
  // start-monotone, so the interval-partitioning fast path below applies.
  const lifted = liftedTiers(layoutOrder, data, numReads)
  const order = lifted
    ? buildLiftedFirstOrder(data, numReads, lifted)
    : layoutOrder === 'length'
      ? buildLargeFirstOrder(data, ext!, numReads)
      : showSoftClips
        ? buildSoftclipOrder(data, ext!, numReads)
        : buildCanonicalOrder(data, numReads)

  const { maxY, truncated } = placeSecondaryBelow(
    data,
    order,
    maxRows,
    (ids, cap, firstRow) => {
      // Non-monotone input bails the fast path, and the row-scan rewrites every
      // entry it filled.
      const fast =
        layoutOrder === 'position' && numReads >= LAYOUT_HEAP_MIN_READS
          ? partitionStartSorted(data, ids, ext, cap, readYs, firstRow)
          : null
      return fast ?? scanPlaceReads(data, ids, ext, cap, readYs, firstRow)
    },
  )
  return { readYs, maxY, truncated }
}

// The placeRect row-scan over `order` (every read when undefined), from row
// `firstRow` down. `ext` holds soft-clip-expanded extents; without it the
// read's raw genomic span is its extent.
function scanPlaceReads(
  data: WorkerPileupData,
  order: number[] | undefined,
  ext: ReadExtents | undefined,
  maxRows: number,
  readYs: Uint16Array,
  firstRow: number,
): Placement {
  const { readPositions } = data
  const n = order ? order.length : readYs.length
  const rows: number[][] = []
  let truncated = false
  for (let k = 0; k < n; k++) {
    const i = order ? order[k]! : k
    const start = ext ? ext.starts[i]! : readPositions[i * 2]!
    const end = ext ? ext.ends[i]! : readPositions[i * 2 + 1]!
    const y = placeRectCapped(rows, start, end, maxRows)
    readYs[i] = firstRow + y
    truncated = truncated || y === maxRows
  }
  return { maxY: rows.length, truncated }
}

/**
 * Compute pileup row layout with a custom sort at `sortColumn.pos`. The reads the
 * sort ranks are placed first, in criterion order (each gets its own row since
 * they all collide pairwise at sortPos), then the rest fills gaps around them.
 * `partitionBySort` decides which reads those are.
 */
export function computeSortedLayout(
  data: WorkerPileupData,
  sortColumn: SortColumn,
  showSoftClips?: boolean,
  maxRows = Number.POSITIVE_INFINITY,
) {
  const { readPositions } = data
  const numReads = data.readKeys.length
  const expansions = showSoftClips ? buildSoftclipExpansions(data) : undefined

  const { ranked, rest } = partitionBySort(data, sortColumn)
  // The gap-filling reads are placed after the sorted ones, and first-fit is
  // order-sensitive, so they need a canonical order for the same reason.
  rest.sort((a, b) =>
    compareReadsCanonically(readPositions, data.readKeys, a, b),
  )

  // Soft-clip-expanded extents only when clips are shown; otherwise the read's
  // raw genomic span is its extent, read straight from readPositions (mirrors
  // computeLayout's plain path — no per-read Float64Array pair to allocate).
  const ext = expansions
    ? buildReadExtents(data, expansions, numReads)
    : undefined
  const readYs = new Uint16Array(numReads)
  // Sorted overlapping reads first (each gets its own row — they collide at
  // sortPos), then the rest fills gaps around them.
  const { maxY, truncated } = placeSecondaryBelow(
    data,
    [...ranked, ...rest],
    maxRows,
    (ids, cap, firstRow) =>
      scanPlaceReads(data, ids, ext, cap, readYs, firstRow),
  )
  return { readYs, maxY, truncated }
}

// Region bounds a multi-region layout needs to locate the sort position's
// region and detect whether all regions share one refName.
export interface RegionBounds {
  refName: string
  start: number
  end: number
  reversed?: boolean
}

// The sort that applies to these regions, or undefined. Both layout paths go
// through it; see CLAUDE.md. No bounds to check against means the caller's sort
// stands.
function sortForRegions(
  sortColumn: SortColumn | undefined,
  regionIndices: number[],
  regions: ReadonlyMap<number, RegionBounds> | undefined,
) {
  if (!sortColumn || !regions) {
    return sortColumn
  }
  const refNames = new Set(regionIndices.map(i => regions.get(i)?.refName))
  const commonRefName = refNames.size === 1 ? [...refNames][0] : undefined
  return commonRefName === sortColumn.refName ? sortColumn : undefined
}

/** The refNames of the regions holding reads, each once. */
export function refNamesWithReads(
  dataMap: ReadonlyMap<number, WorkerPileupData>,
  regions: ReadonlyMap<number, RegionBounds>,
) {
  return [
    ...new Set(
      [...dataMap].flatMap(([idx, data]) => {
        const region = regions.get(idx)
        return region && data.readKeys.length > 0 ? [region.refName] : []
      }),
    ),
  ]
}

function regionHolds(region: RegionBounds | undefined, pos: number) {
  return region !== undefined && region.start <= pos && region.end > pos
}

/**
 * The sort `buildLaidOutPileupMap` applies to these regions, or undefined
 * where it drops `sortColumn`: the regions holding reads span several
 * refNames or another refName than the sort's, or, with reads in several
 * regions, none of those holds the sort position.
 */
export function appliedPileupSort({
  dataMap,
  sortColumn,
  regions,
}: Pick<PileupLayoutArgs, 'dataMap' | 'sortColumn' | 'regions'>) {
  const withReads = [...dataMap]
    .filter(([, data]) => data.readKeys.length > 0)
    .map(([idx]) => idx)
  if (withReads.length === 0) {
    return sortColumn
  }
  const activeSort = sortForRegions(sortColumn, withReads, regions)
  return !activeSort ||
    !regions ||
    withReads.length === 1 ||
    withReads.some(idx => regionHolds(regions.get(idx), activeSort.pos))
    ? activeSort
    : undefined
}

interface ReadExtent {
  start: number
  end: number
  refName: string | undefined
}

// Per-refName extent of everything being placed, accumulated by
// `extendRefNameSpan` and consumed by `refNameAxisShift`.
type RefNameSpans = Map<string | undefined, { min: number; max: number }>

function extendRefNameSpan(
  spans: RefNameSpans,
  refName: string | undefined,
  start: number,
  end: number,
) {
  const span = spans.get(refName)
  if (span) {
    if (start < span.min) {
      span.min = start
    }
    if (end > span.max) {
      span.max = end
    }
  } else {
    spans.set(refName, { min: start, max: end })
  }
}

/**
 * A shift that moves each refName onto its own disjoint span of the placement
 * axis.
 *
 * Regions on different refNames share the genomic coordinate axis — ctgA:1-50,000
 * and ctgB:1-6,000 both start at 1 — while occupying disjoint screen space, so
 * laying them out on that one axis wrongly collides them: each ctgB feature is
 * pushed below every ctgA feature covering the same bp, emptying the top rows of
 * ctgB's pileup. Identity when every region shares a refName (the single-region
 * and collapse-introns cases), so single-refName placement is untouched.
 *
 * Pileup layout only (`segmentExtentsByRefName`, shifting each read's unioned
 * extent): chain layout packs on the screen order of the displayed regions
 * (`mergeChains`), since a chain's connector runs across them.
 */
function refNameAxisShift(spans: RefNameSpans) {
  if (spans.size < 2) {
    return () => 0
  }
  // Lay the spans end to end in first-seen (≈ view) order, so placement stays
  // start-ascending overall and keeps placeRect's O(1) append fast path. The
  // 4bp gap clears placeRect's own 2bp end padding, so nothing on one refName
  // can ever collide with anything on the next.
  const offsets = new Map<string | undefined, number>()
  let cursor = 0
  for (const [refName, { min, max }] of spans) {
    offsets.set(refName, cursor - min)
    cursor += max - min + 4
  }
  return (refName: string | undefined) => offsets.get(refName) ?? 0
}

// A read only ever spans regions of one refName, so its unioned extent shifts as
// a unit onto that refName's segment of the placement axis.
function segmentExtentsByRefName(extents: Map<ReadKey, ReadExtent>) {
  const spans: RefNameSpans = new Map()
  for (const { start, end, refName } of extents.values()) {
    extendRefNameSpan(spans, refName, start, end)
  }
  const shiftFor = refNameAxisShift(spans)
  for (const extent of extents.values()) {
    const offset = shiftFor(extent.refName)
    extent.start += offset
    extent.end += offset
  }
}

/**
 * Compute layout across multiple regions, deduplicating reads that span
 * region boundaries by featureId. Returns rowMap<featureId, row> for
 * distributing rows back to each region's readYs array.
 *
 * `showSoftClips` expands each read's extent by its soft clips (unioned
 * across the regions it appears in). `sortColumn` applies the localized sort at
 * `sortColumn.pos` — but only when every region shares one refName (the
 * collapse-introns case), where reads live on a single coordinate axis so the
 * sort can't false-match a same-numbered position on another chromosome.
 * Mixed-refName multi-region views keep plain dedup order.
 */
export function computeMultiRegionLayout({
  entries,
  regions,
  sortColumn,
  showSoftClips,
  maxRows = Number.POSITIVE_INFINITY,
  layoutOrder = 'position',
}: {
  entries: [number, WorkerPileupData][]
  regions?: ReadonlyMap<number, RegionBounds>
  sortColumn?: SortColumn
  showSoftClips?: boolean
  maxRows?: number
  layoutOrder?: LayoutOrder
}) {
  // Union extent per read (keyed by read key) across every region it appears
  // in, including soft-clip expansion — a read spanning a boundary gets one
  // extent, so it lands on one row. `orderedIds` collects them in first-seen
  // order and is canonicalized below.
  const extents = new Map<ReadKey, ReadExtent>()
  const orderedIds: ReadKey[] = []
  // A read's bits are the whole record's, the same in every region that
  // fetched it, so any copy's tier is the read's.
  const liftedTierById = new Map<ReadKey, number>()
  const secondaryIds = new Set<ReadKey>()
  for (const [idx, data] of entries) {
    const numReads = data.readKeys.length
    const exp = showSoftClips ? buildSoftclipExpansions(data) : undefined
    const ext = buildReadExtents(data, exp, numReads)
    const refName = regions?.get(idx)?.refName
    const lifted = liftedTiers(layoutOrder, data, numReads)
    for (let i = 0; i < numReads; i++) {
      const id = data.readKeys[i]!
      const tier = lifted?.[i]
      if (tier) {
        liftedTierById.set(id, tier)
      }
      if (isSecondaryRead(data, i)) {
        secondaryIds.add(id)
      }
      const start = ext.starts[i]!
      const end = ext.ends[i]!
      const cur = extents.get(id)
      if (cur) {
        if (start < cur.start) {
          cur.start = start
        }
        if (end > cur.end) {
          cur.end = end
        }
      } else {
        extents.set(id, { start, end, refName })
        orderedIds.push(id)
      }
    }
  }
  segmentExtentsByRefName(extents)

  // First-seen order is arrival order, which first-fit placement would bake into
  // the row assignment. Canonicalize on the unioned extent, then the id, so this
  // layout is a pure function of the read set like the single-region paths.
  const compareIdsCanonically = (a: ReadKey, b: ReadKey) => {
    const ea = extents.get(a)!
    const eb = extents.get(b)!
    return (
      ea.start - eb.start || ea.end - eb.end || (a < b ? -1 : a > b ? 1 : 0)
    )
  }
  orderedIds.sort(compareIdsCanonically)

  // `regions` twice over: the refName gate, and structurally to locate the
  // region holding the sort position.
  const activeSort = sortForRegions(
    sortColumn,
    entries.map(([idx]) => idx),
    regions,
  )

  let placementOrder = orderedIds
  let sortApplied = false
  if (activeSort && regions) {
    // The region — and thus the data arrays — containing the sort position.
    const sortEntry = entries.find(([idx]) =>
      regionHolds(regions.get(idx), activeSort.pos),
    )
    if (sortEntry) {
      const [, sData] = sortEntry
      // `rest` is dropped: this path already holds every read in dedup order
      // (`orderedIds`, deduplicated across regions), so it only needs to know
      // which reads the sort ranks and in what order.
      const { ranked } = partitionBySort(sData, activeSort)
      // Sorted overlapping reads first (each gets its own row — they all collide
      // at sortPos), then the rest in dedup order fills gaps around them.
      const overlappingIds = ranked.map(i => sData.readKeys[i]!)
      const overlappingSet = new Set(overlappingIds)
      placementOrder = [
        ...overlappingIds,
        ...orderedIds.filter(id => !overlappingSet.has(id)),
      ]
      sortApplied = true
    }
  }

  // The layout order applies only when no explicit position sort took effect
  // (that sort wins). Spliced-first and split-first partition the deduped ids;
  // largest-first sorts them by unioned on-screen extent, descending.
  if (!sortApplied && layoutOrder !== 'position') {
    placementOrder = [...orderedIds].sort((a, b) => {
      const ea = extents.get(a)!
      const eb = extents.get(b)!
      return (
        (layoutOrder === 'length'
          ? compareByExtentDesc(ea.start, ea.end, eb.start, eb.end)
          : (liftedTierById.get(b) ?? 0) - (liftedTierById.get(a) ?? 0)) ||
        compareIdsCanonically(a, b)
      )
    })
  }

  const rowMap = new Map<ReadKey, number>()
  const { maxY, truncated } = stackSecondaryBelow(
    placementOrder,
    id => secondaryIds.has(id),
    maxRows,
    (ids, cap, firstRow) => {
      const rows: number[][] = []
      let clipped = false
      for (const id of ids) {
        const { start, end } = extents.get(id)!
        const y = placeRectCapped(rows, start, end, cap)
        rowMap.set(id, firstRow + y)
        clipped = clipped || y === cap
      }
      return { maxY: rows.length, truncated: clipped }
    },
  )
  return { rowMap, maxY, truncated }
}

/**
 * The worker's arrays plus a layout: a shallow clone carrying freshly-computed Y
 * arrays propagated from a per-read `readYs`. Every other typed array is shared
 * with the input.
 *
 * It returns a different type than it takes, and that is the tier boundary — a
 * `WorkerPileupData` in, a `LaidOutPileupData` out. The Y arrays exist only here
 * and in `withoutLayout`, so nothing upstream of a placement pass can pass off a
 * zero-filled one as a layout.
 *
 * Exported so chain-mode layout can reuse the same Y propagation.
 */
export function cloneWithLayout(
  data: WorkerPileupData,
  readYs: Uint16Array,
  maxY: number,
  clippedBy?: RowCapSource,
): LaidOutPileupData {
  const modificationYs = remapYs(data.modificationReadIndices, readYs)
  return {
    ...data,
    // The two row-derived line/tint passes a plain row placement produces
    // none of. Their own directories own the empty form; chain layout
    // (`cloneWithChainLayout`), the collapsed layout and
    // `attachLinkedReadLinesByGroup` each spread their real records over it.
    ...emptyOverlapsUploadData(),
    ...emptyLinkedReadLinesUploadData(),
    readYs,
    gapYs: remapYs(data.gapReadIndices, readYs),
    mismatchYs: remapYs(data.mismatchReadIndices, readYs),
    interbaseYs: remapYs(data.interbaseReadIndices, readYs),
    modificationYs,
    softclipBaseYs: remapYs(data.softclipBaseReadIndices, readYs),
    perBaseQualYs: remapYs(data.perBaseQualReadIndices, readYs),
    perBaseLetterYs: remapYs(data.perBaseLetterReadIndices, readYs),
    maxY,
    clippedBy,
    modFlatbush: modFlatbushOf(data, modificationYs),
  }
}

// The modifications' hit index over their placed rows, undefined when there
// are none.
export function modFlatbushOf(
  data: WorkerPileupData,
  modificationYs: Uint16Array,
) {
  const n = modificationYs.length
  if (n === 0) {
    return undefined
  }
  const index = new Flatbush(n)
  for (let i = 0; i < n; i++) {
    const pos = data.modificationPositions[i]!
    const row = modificationYs[i]!
    index.add(pos, row, pos, row)
  }
  index.finish()
  return index
}

/**
 * The zero-row layout: every feature on row 0, no rows claimed, `maxY` 0.
 *
 * Two callers, and neither ran a placement pass. A region with no reads has
 * nothing to place, and a lane collapsed to its coverage band draws no pileup at
 * all — for which this is the whole point of the collapsed path, since it skips
 * `cloneWithLayout`'s per-feature `remapYs` gather and modification Flatbush.
 *
 * The arrays are still sized to their features rather than left empty: both
 * backends pack every pass of every region a section carries, indexing the `*Ys`
 * by feature, so a short array would be read past its end rather than skipped.
 */
export function withoutLayout(data: WorkerPileupData): LaidOutPileupData {
  return {
    ...data,
    ...emptyOverlapsUploadData(),
    ...emptyLinkedReadLinesUploadData(),
    readYs: new Uint16Array(data.readKeys.length),
    gapYs: new Uint16Array(data.gapReadIndices.length),
    mismatchYs: new Uint16Array(data.mismatchReadIndices.length),
    interbaseYs: new Uint16Array(data.interbaseReadIndices.length),
    modificationYs: new Uint16Array(data.modificationReadIndices.length),
    softclipBaseYs: new Uint16Array(data.softclipBaseReadIndices.length),
    perBaseQualYs: new Uint16Array(data.perBaseQualReadIndices.length),
    perBaseLetterYs: new Uint16Array(data.perBaseLetterReadIndices.length),
    maxY: 0,
  }
}

export interface PileupLayoutArgs {
  dataMap: ReadonlyMap<number, WorkerPileupData>
  sortColumn: SortColumn | undefined
  showSoftClips: boolean | undefined
  regions?: ReadonlyMap<number, RegionBounds>
  // The cap AND which policy set it, so a clipped region can record what clipped
  // it. Defaults to no cap at all.
  rowCap?: RowCap
  layoutOrder?: LayoutOrder
}

// Per-region Y assignment before cloning: the raw data plus its filled readYs,
// the shared row count, and which cap clipped it (if any). Split out from
// `buildLaidOutPileupMap` so a count-only caller (fit-height row counting) can
// stop here and skip the per-feature `cloneWithLayout` — the dominant cost when
// per-base-quality/letter overlays balloon the *Ys arrays. `laid` is empty when
// `countOnly` (only `maxY` is meaningful then).
function computePileupRowLayout(
  {
    dataMap,
    sortColumn,
    showSoftClips,
    regions,
    rowCap = UNCAPPED,
    layoutOrder,
  }: PileupLayoutArgs,
  countOnly: boolean,
): {
  empties: [number, WorkerPileupData][]
  laid: { idx: number; data: WorkerPileupData; readYs: Uint16Array }[]
  maxY: number
  clippedBy: RowCapSource | undefined
} {
  const maxRows = rowCap.rows
  // The cap's own label, recorded only when the cap actually bit — so
  // `clippedBy` reads as "this is what hid reads here", never as "this is the cap
  // it ran under".
  const clipped = (truncated: boolean) =>
    truncated ? rowCap.source : undefined
  const empties: [number, WorkerPileupData][] = []
  const withReads: [number, WorkerPileupData][] = []
  for (const [k, v] of dataMap) {
    if (v.readKeys.length === 0) {
      empties.push([k, v])
    } else {
      withReads.push([k, v])
    }
  }
  if (withReads.length === 0) {
    return { empties, laid: [], maxY: 0, clippedBy: undefined }
  }
  // Not a call to `computeMultiRegionLayout` with one entry: that path has no
  // heap packer and always sorts, measuring 4x to 22x slower from 20,000 reads
  // up, and its soft-clip tiebreaks and sort gate give different rows.
  if (withReads.length === 1) {
    const [idx, data] = withReads[0]!
    const activeSort = sortForRegions(sortColumn, [idx], regions)
    const { readYs, maxY, truncated } = activeSort
      ? computeSortedLayout(data, activeSort, showSoftClips, maxRows)
      : computeLayout(data, showSoftClips, maxRows, layoutOrder)
    return {
      empties,
      laid: countOnly ? [] : [{ idx, data, readYs }],
      maxY,
      clippedBy: clipped(truncated),
    }
  }
  const { rowMap, maxY, truncated } = computeMultiRegionLayout({
    entries: withReads,
    regions,
    sortColumn,
    showSoftClips,
    maxRows,
    layoutOrder,
  })
  const laid = countOnly
    ? []
    : withReads.map(([idx, data]) => {
        const numReads = data.readKeys.length
        const readYs = new Uint16Array(numReads)
        for (let i = 0; i < numReads; i++) {
          readYs[i] = rowMap.get(data.readKeys[i]!)!
        }
        return { idx, data, readYs }
      })
  return { empties, laid, maxY, clippedBy: clipped(truncated) }
}

/**
 * Build a laid-out pileup map from raw fetched data: one entry per region of the
 * input, each carrying the Y arrays and `maxY` this pass derived.
 *
 * Intended to be called from a MobX-cached getter so layout recomputes only
 * when `rpcDataMap`, `sortColumn`, or `showSoftClips` change.
 */
export function buildLaidOutPileupMap(
  args: PileupLayoutArgs,
): Map<number, LaidOutPileupData> {
  const { empties, laid, maxY, clippedBy } = computePileupRowLayout(args, false)
  const out = new Map<number, LaidOutPileupData>()
  for (const [k, v] of empties) {
    out.set(k, withoutLayout(v))
  }
  for (const { idx, data, readYs } of laid) {
    out.set(idx, cloneWithLayout(data, readYs, maxY, clippedBy))
  }
  return out
}

/**
 * Row count (maxY) the pileup layout would produce, without building the laid-
 * out clones. Used by the fit-to-height pass, which only needs the stack depth
 * to size reads — computing it via `buildLaidOutPileupMap` paid the full
 * per-feature clone (7 *Ys arrays + Flatbush per region) just to read `maxY`.
 */
export function pileupLayoutMaxY(args: PileupLayoutArgs): number {
  return computePileupRowLayout(args, true).maxY
}
