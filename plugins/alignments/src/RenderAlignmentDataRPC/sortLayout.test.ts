import {
  READ_DISCORDANT,
  READ_SPLICED,
  READ_SPLIT,
  READ_SV_DELETION,
  READ_SV_INSERTION,
  namesToBlock,
  withSvTier,
} from '@jbrowse/alignments-core'
import {
  SAM_FLAG_SECONDARY,
  SAM_FLAG_SECOND_IN_PAIR,
  SAM_FLAG_SUPPLEMENTARY,
  SV_INDEL_MIN_BP,
} from '@jbrowse/cigar-utils'

import {
  GAP_DELETION,
  GAP_SKIP,
} from '../shaders/slang/gap.consts.generated.ts'
import {
  INTERBASE_HARDCLIP,
  INTERBASE_INSERTION,
  INTERBASE_SOFTCLIP,
} from '../shared/types.ts'
import { baseWorkerPileupData } from './pileupData.fixture.ts'
import {
  buildLaidOutPileupMap,
  computeLayout,
  computeMultiRegionLayout,
  computeSortedLayout,
} from './sortLayout.ts'

import type { ColumnSortField, SortColumn } from '../shared/types.ts'
import type { WorkerPileupData } from './types.ts'

interface Read {
  start: number
  end: number
  // Stable identity, so a test can present the same reads in a different array
  // order and still compare per-read results. Defaults to the slot index.
  id?: string
  baseAtSortPos?: string
  tagValue?: string
  strand?: number
  // An interbase mark at genomic `pos` of `length` bp — a soft clip unless
  // `type` says otherwise (left clip when pos <= start). Only soft clips expand
  // a read's layout extent; the other kinds exist here to be sorted on.
  softclip?: { pos: number; length: number; type?: number }
  // Intron skips, [start, end) each — what marks the read as spliced.
  skips?: [number, number][]
  deletions?: [number, number][]
  // Aligned in pieces, as the worker's `READ_SPLIT` says of a record carrying
  // an SA tag or the supplementary flag.
  split?: boolean
  // Insertion lengths over the whole record.
  insertions?: number[]
  // A paired primary record the aligner did not call concordant.
  discordant?: boolean
  flags?: number
}

// The worker's whole-record answer for a fixture read; its gap arrays stay
// what the region drew.
function categoryBitsOf(r: Read) {
  return withSvTier(
    (r.split ? READ_SPLIT : 0) |
      (r.skips?.length ? READ_SPLICED : 0) |
      (r.deletions?.some(([s, e]) => e - s >= SV_INDEL_MIN_BP)
        ? READ_SV_DELETION
        : 0) |
      (r.insertions?.some(n => n >= SV_INDEL_MIN_BP) ? READ_SV_INSERTION : 0) |
      (r.discordant ? READ_DISCORDANT : 0),
    60,
    true,
    undefined,
  )
}

function makePileupData(opts: {
  regionStart: number
  reads: Read[]
  sortPos?: number
  // Distinguishes reads across regions in multi-region tests; the same prefix+i
  // in two regions is treated as one boundary-spanning read (dedup by id).
  idPrefix?: string
}): WorkerPileupData {
  const { reads, sortPos, idPrefix = 'id' } = opts
  const numReads = reads.length
  const hasAnyTagValue = reads.some(r => r.tagValue !== undefined)
  const sortTagValues = hasAnyTagValue
    ? reads.map(r => r.tagValue ?? '')
    : undefined

  const readPositions = new Uint32Array(numReads * 2)
  const readKeys: string[] = []
  const readNames: string[] = []
  for (const [i, r] of reads.entries()) {
    readPositions[i * 2] = r.start
    readPositions[i * 2 + 1] = r.end
    readKeys.push(r.id ?? `${idPrefix}${i}`)
    readNames.push(r.id ?? `${idPrefix}${i}`)
  }

  const mismatchEntries: { readIdx: number; pos: number; base: number }[] = []
  if (sortPos !== undefined) {
    for (const [i, r] of reads.entries()) {
      if (r.baseAtSortPos) {
        mismatchEntries.push({
          readIdx: i,
          pos: sortPos,
          base: r.baseAtSortPos.charCodeAt(0),
        })
      }
    }
  }

  const numMismatches = mismatchEntries.length
  const mismatchPositions = new Uint32Array(numMismatches)
  const mismatchReadIndices = new Uint32Array(numMismatches)
  const mismatchBases = new Uint8Array(numMismatches)
  for (let i = 0; i < numMismatches; i++) {
    const e = mismatchEntries[i]!
    mismatchPositions[i] = e.pos
    mismatchReadIndices[i] = e.readIdx
    mismatchBases[i] = e.base
  }

  const softclipEntries = reads.flatMap((r, i) =>
    r.softclip ? [{ readIdx: i, ...r.softclip }] : [],
  )
  const numSoftclips = softclipEntries.length
  const interbasePositions = new Uint32Array(numSoftclips)
  const interbaseLengths = new Uint32Array(numSoftclips)
  const interbaseTypes = new Uint8Array(numSoftclips)
  const interbaseReadIndices = new Uint32Array(numSoftclips)
  for (let i = 0; i < numSoftclips; i++) {
    const e = softclipEntries[i]!
    interbasePositions[i] = e.pos
    interbaseLengths[i] = e.length
    interbaseTypes[i] = e.type ?? INTERBASE_SOFTCLIP
    interbaseReadIndices[i] = e.readIdx
  }

  const skipEntries = reads.flatMap((r, i) => [
    ...(r.skips ?? []).map(([start, end]) => ({
      readIdx: i,
      start,
      end,
      type: GAP_SKIP,
    })),
    ...(r.deletions ?? []).map(([start, end]) => ({
      readIdx: i,
      start,
      end,
      type: GAP_DELETION,
    })),
  ])
  const gapPositions = new Uint32Array(skipEntries.length * 2)
  const gapReadIndices = new Uint32Array(skipEntries.length)
  const gapTypes = new Uint8Array(skipEntries.length)
  for (const [i, e] of skipEntries.entries()) {
    gapPositions[i * 2] = e.start
    gapPositions[i * 2 + 1] = e.end
    gapReadIndices[i] = e.readIdx
    gapTypes[i] = e.type
  }

  return {
    ...baseWorkerPileupData(numReads),
    readKeys,
    ...namesToBlock(readNames),
    readPositions,
    gapPositions,
    gapTypes,
    gapReadIndices,
    gapFrequencies: new Uint8Array(skipEntries.length),
    readStrands: Int8Array.from(reads.map(r => r.strand ?? 0)),
    readFlags: Uint16Array.from(reads.map(r => r.flags ?? 0)),
    readCategoryBits: Uint8Array.from(reads.map(categoryBitsOf)),
    mismatchPositions,
    mismatchBases,
    mismatchStrands: new Int8Array(numMismatches),
    mismatchReadIndices,
    mismatchFrequencies: new Uint8Array(numMismatches),
    mismatchQuals: new Uint8Array(numMismatches),
    interbasePositions,
    interbaseLengths,
    interbaseTypes,
    interbaseReadIndices,
    interbaseFrequencies: new Uint8Array(numSoftclips),
    numSoftclips,
    sortTagValues,
  }
}

function makeSortColumn(
  pos: number,
  field: ColumnSortField = 'base',
): SortColumn {
  return { field, pos, refName: 'chr1' }
}

/**
 * Verify that readYs assigns a valid non-overlapping layout: no two reads
 * in the same row have overlapping [start,end] extents.
 */
function assertNonOverlappingLayout(
  data: WorkerPileupData,
  readYs: Uint16Array,
) {
  const { readPositions } = data
  const numReads = data.readKeys.length
  const byRow = new Map<number, { start: number; end: number; idx: number }[]>()
  for (let i = 0; i < numReads; i++) {
    const row = readYs[i]!
    const start = readPositions[i * 2]!
    const end = readPositions[i * 2 + 1]!
    if (!byRow.has(row)) {
      byRow.set(row, [])
    }
    byRow.get(row)!.push({ start, end, idx: i })
  }
  for (const [row, items] of byRow) {
    items.sort((a, b) => a.start - b.start)
    for (let i = 1; i < items.length; i++) {
      const prev = items[i - 1]!
      const cur = items[i]!
      if (cur.start < prev.end) {
        throw new Error(
          `overlap in row ${row}: read ${prev.idx} [${prev.start},${prev.end}) vs read ${cur.idx} [${cur.start},${cur.end})`,
        )
      }
    }
  }
}

describe('computeLayout', () => {
  test('empty data returns maxY 0', () => {
    const data = makePileupData({ regionStart: 0, reads: [] })
    const { maxY } = computeLayout(data)
    expect(maxY).toBe(0)
  })

  describe('softclip expansion direction', () => {
    // A read whose alignment begins to the left of the region (its readPosition
    // start is clamped to regionStart) with a left soft clip must expand its
    // layout extent leftward, not rightward.
    test('left clip on a read starting before the region expands leftward', () => {
      // readA aligns [80,200] but is clamped to [100,200]; a 30bp left clip
      // sits at genomic 80, covering [50,80). readB occupies [40,75], which
      // overlaps readA's expanded left edge — so they cannot share a row.
      const data = makePileupData({
        regionStart: 100,
        reads: [
          { start: 100, end: 200, softclip: { pos: 80, length: 30 } },
          { start: 40, end: 75 },
        ],
      })
      const { readYs, maxY } = computeLayout(data, true)
      expect(readYs[0]).not.toBe(readYs[1])
      expect(maxY).toBe(2)
    })

    test('left clip wholly within the region still expands leftward', () => {
      const data = makePileupData({
        regionStart: 0,
        reads: [
          { start: 100, end: 200, softclip: { pos: 100, length: 30 } },
          { start: 40, end: 75 },
        ],
      })
      const { readYs, maxY } = computeLayout(data, true)
      expect(readYs[0]).not.toBe(readYs[1])
      expect(maxY).toBe(2)
    })

    test('right clip expands rightward', () => {
      const data = makePileupData({
        regionStart: 0,
        reads: [
          { start: 100, end: 200, softclip: { pos: 200, length: 30 } },
          { start: 210, end: 250 },
        ],
      })
      const { readYs, maxY } = computeLayout(data, true)
      // readA expands to [100,230], colliding with readB [210,250]
      expect(readYs[0]).not.toBe(readYs[1])
      expect(maxY).toBe(2)
    })
  })

  test('non-overlapping reads share a row', () => {
    const data = makePileupData({
      regionStart: 0,
      reads: [
        { start: 100, end: 200 },
        { start: 300, end: 400 },
      ],
    })
    const { readYs, maxY } = computeLayout(data)
    expect(readYs[0]).toBe(readYs[1])
    expect(maxY).toBe(1)
  })

  test('overlapping reads go to different rows', () => {
    const data = makePileupData({
      regionStart: 0,
      reads: [
        { start: 100, end: 300 },
        { start: 200, end: 400 },
      ],
    })
    const { readYs, maxY } = computeLayout(data)
    expect(readYs[0]).not.toBe(readYs[1])
    expect(maxY).toBe(2)
  })

  test('maxRows caps the stack and flags truncation', () => {
    // Five reads all overlapping the same column would need 5 rows; cap at 3.
    const data = makePileupData({
      regionStart: 0,
      reads: [
        { start: 100, end: 400 },
        { start: 100, end: 400 },
        { start: 100, end: 400 },
        { start: 100, end: 400 },
        { start: 100, end: 400 },
      ],
    })
    const { readYs, maxY, truncated } = computeLayout(data, false, 3)
    expect(maxY).toBe(3)
    expect(truncated).toBe(true)
    // Overflow reads collapse to the sentinel row (=== maxRows), and no row
    // index exceeds it so the Uint16 store never wraps.
    for (const y of readYs) {
      expect(y).toBeLessThanOrEqual(3)
    }
    expect([...readYs].filter(y => y === 3).length).toBe(2)
  })

  test('maxRows leaves a fitting stack untruncated', () => {
    const data = makePileupData({
      regionStart: 0,
      reads: [
        { start: 100, end: 400 },
        { start: 100, end: 400 },
      ],
    })
    const { maxY, truncated } = computeLayout(data, false, 3)
    expect(maxY).toBe(2)
    expect(truncated).toBe(false)
  })
})

describe("computeLayout layoutOrder 'length'", () => {
  // A small read starts before a large one that overlaps it. Default (genomic
  // start) order puts the small read in row 0 and the large one in row 1;
  // largest-first flips that so the wide feature takes the lowest row.
  const data = () =>
    makePileupData({
      regionStart: 0,
      reads: [
        { start: 0, end: 10 }, // id0 small
        { start: 5, end: 100 }, // id1 large, overlaps id0
      ],
    })

  test('default order places the small read first (row 0)', () => {
    const { readYs, maxY } = computeLayout(data())
    expect(readYs[0]).toBe(0)
    expect(readYs[1]).toBe(1)
    expect(maxY).toBe(2)
  })

  test('largest-first places the wide read in the lowest row', () => {
    const { readYs, maxY } = computeLayout(data(), false, undefined, 'length')
    expect(readYs[1]).toBe(0) // large
    expect(readYs[0]).toBe(1) // small
    expect(maxY).toBe(2)
  })

  test('a small non-overlapping read fills the gap beside the wide read', () => {
    // Wide read [0,100] in row 0; two small reads to its "side" can't fit (they
    // overlap it) so they stack, but a read past its end shares row 0.
    const d = makePileupData({
      regionStart: 0,
      reads: [
        { start: 10, end: 20 }, // id0 small, overlaps wide
        { start: 0, end: 100 }, // id1 wide
        { start: 150, end: 200 }, // id2 small, past the wide read's end
      ],
    })
    const { readYs, maxY } = computeLayout(d, false, undefined, 'length')
    expect(readYs[1]).toBe(0) // wide read first, row 0
    expect(readYs[2]).toBe(0) // non-overlapping small fills row 0 gap
    expect(readYs[0]).toBe(1) // overlapping small stacks above
    expect(maxY).toBe(2)
  })
})

describe("computeLayout layoutOrder 'spliced'", () => {
  // An unspliced read starts before a spliced one that overlaps it. Start order
  // puts the unspliced read in row 0; spliced-first gives that row to the
  // spliced read and stacks the unspliced one above.
  const data = () =>
    makePileupData({
      regionStart: 0,
      reads: [
        { start: 0, end: 50 }, // id0 unspliced
        { start: 10, end: 200, skips: [[60, 150]] }, // id1 spliced
        { start: 300, end: 350 }, // id2 unspliced, clear of both
      ],
    })

  test('default order places the earlier unspliced read first', () => {
    const { readYs } = computeLayout(data())
    expect([...readYs]).toEqual([0, 1, 0])
  })

  test('spliced-first gives the spliced read the lowest row', () => {
    const { readYs, maxY } = computeLayout(data(), false, undefined, 'spliced')
    expect([...readYs]).toEqual([1, 0, 0])
    expect(maxY).toBe(2)
  })

  test('orders differently from length where the spliced read is narrow', () => {
    // The unspliced read is the wider one here, so largest-first puts it in
    // row 0.
    const d = makePileupData({
      regionStart: 0,
      reads: [
        { start: 0, end: 500 }, // id0 unspliced, wide
        { start: 10, end: 100, skips: [[40, 80]] }, // id1 spliced, narrow
      ],
    })
    expect([...computeLayout(d, false, undefined, 'length').readYs]).toEqual([
      0, 1,
    ])
    expect([...computeLayout(d, false, undefined, 'spliced').readYs]).toEqual([
      1, 0,
    ])
  })
})

describe("computeLayout layoutOrder 'split'", () => {
  // A read aligned whole starts before one aligned in pieces that overlaps it.
  // Start order gives the whole read row 0; split-first gives it to the read
  // aligned in pieces, which is the one a breakpoint's connector is drawn for.
  const data = (split: boolean) =>
    makePileupData({
      regionStart: 0,
      reads: [
        { start: 0, end: 50 }, // id0 whole
        { start: 10, end: 200, split }, // id1
        { start: 300, end: 350 }, // id2 whole, clear of both
      ],
    })

  test('default order places the earlier whole read first', () => {
    expect([...computeLayout(data(true)).readYs]).toEqual([0, 1, 0])
  })

  test('split-first gives the split read the lowest row', () => {
    const { readYs, maxY } = computeLayout(
      data(true),
      false,
      undefined,
      'split',
    )
    expect([...readYs]).toEqual([1, 0, 0])
    expect(maxY).toBe(2)
  })

  test('with no split read in the group, the order is by start', () => {
    expect([
      ...computeLayout(data(false), false, undefined, 'split').readYs,
    ]).toEqual([0, 1, 0])
  })
})

describe("computeLayout layoutOrder 'svSignal'", () => {
  // An aligner writes a deletion as a gap up to a size and as two pieces past
  // it, so the SV order lifts a read carrying one of structural-variant size
  // with the split reads. `split` lifts the split reads alone.
  const gapped = (deletion: [number, number]) =>
    makePileupData({
      regionStart: 0,
      reads: [
        { start: 0, end: 50 },
        { start: 10, end: 200, deletions: [deletion] },
        { start: 300, end: 350 },
      ],
    })

  test('a read carrying a 50 bp deletion takes the lowest row', () => {
    expect([
      ...computeLayout(gapped([60, 110]), false, undefined, 'svSignal').readYs,
    ]).toEqual([1, 0, 0])
    expect([
      ...computeLayout(gapped([60, 110]), false, undefined, 'split').readYs,
    ]).toEqual([0, 1, 0])
  })

  test('a shorter deletion lifts nothing', () => {
    expect([
      ...computeLayout(gapped([60, 109]), false, undefined, 'svSignal').readYs,
    ]).toEqual([0, 1, 0])
  })

  test('a split read lifts too', () => {
    const d = makePileupData({
      regionStart: 0,
      reads: [
        { start: 0, end: 50 },
        { start: 10, end: 200, split: true },
      ],
    })
    expect([...computeLayout(d, false, undefined, 'svSignal').readYs]).toEqual([
      1, 0,
    ])
  })

  // Every read overlaps every other, so each takes a row of its own and the
  // rows read off the order: in start order the discordant read would be on
  // top, so a single tier for all three buries the split read under it.
  const stacked = makePileupData({
    regionStart: 0,
    reads: [
      { start: 0, end: 300 }, // id0 plain
      { start: 5, end: 300, discordant: true }, // id1
      { start: 10, end: 300, insertions: [60] }, // id2
      { start: 15, end: 300, split: true }, // id3
    ],
  })

  test('lifts split reads, then SV-size indels, then discordant pairs', () => {
    expect([
      ...computeLayout(stacked, false, undefined, 'svSignal').readYs,
    ]).toEqual([3, 2, 1, 0])
  })

  test('a 49 bp insertion lifts nothing', () => {
    const d = makePileupData({
      regionStart: 0,
      reads: [
        { start: 0, end: 50 },
        { start: 10, end: 200, insertions: [49] },
      ],
    })
    expect([...computeLayout(d, false, undefined, 'svSignal').readYs]).toEqual([
      0, 1,
    ])
  })

  test('the multi-region layout lifts by the same tiers', () => {
    const { rowMap } = computeMultiRegionLayout({
      entries: [[0, stacked]],
      layoutOrder: 'svSignal',
    })
    expect(['id0', 'id1', 'id2', 'id3'].map(id => rowMap.get(id))).toEqual([
      3, 2, 1, 0,
    ])
  })
})

// Above LAYOUT_HEAP_MIN_READS, computeLayout switches from the placeRect
// row-scan to the interval-partitioning heaps. The two paths must produce an
// identical first-fit-lowest-row layout. The small-input tests above pin the
// row-scan; these tests pin the heap path independently: a valid layout
// (no two reads in one row overlap) packed optimally (maxY equals the peak
// number of simultaneously-overlapping reads, which first-fit achieves).
describe('computeLayout fast path (interval partitioning)', () => {
  // peak count of reads whose padded [start, end+2) intervals overlap a point;
  // an end frees its row when paddedEnd <= start, so process ends before starts
  // at an equal coordinate (delta -1 sorts before +1).
  function peakPaddedDepth(data: WorkerPileupData) {
    const n = data.readKeys.length
    const events: [number, number][] = []
    for (let i = 0; i < n; i++) {
      events.push([data.readPositions[i * 2]!, 1])
      events.push([data.readPositions[i * 2 + 1]! + 2, -1])
    }
    events.sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]))
    let depth = 0
    let peak = 0
    for (const [, delta] of events) {
      depth += delta
      peak = Math.max(peak, depth)
    }
    return peak
  }

  // deterministic start-sorted deep-coverage reads (mirrors the worker output
  // order: BAM is coordinate-sorted)
  function makeDeepReads(numReads: number, span: number, readLen: number) {
    let s = 99
    const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
    const starts = Array.from({ length: numReads }, () =>
      Math.floor(rnd() * span),
    ).sort((a, b) => a - b)
    return starts.map(start => ({
      start,
      end: start + readLen + Math.floor(rnd() * 40),
    }))
  }

  test('large start-sorted layout is valid and optimally packed', () => {
    const reads = makeDeepReads(25000, 5000, 150) // ~750x deep
    const data = makePileupData({ regionStart: 0, reads })
    const { readYs, maxY } = computeLayout(data)
    assertNonOverlappingLayout(data, readYs)
    expect(maxY).toBe(peakPaddedDepth(data))
  })

  test('large layout honors maxRows with the overflow sentinel', () => {
    const reads = makeDeepReads(25000, 5000, 150)
    const data = makePileupData({ regionStart: 0, reads })
    const cap = 50
    const uncapped = computeLayout(data)
    expect(uncapped.maxY).toBeGreaterThan(cap) // this region really overflows
    const { readYs, maxY, truncated } = computeLayout(data, false, cap)
    expect(maxY).toBe(cap)
    expect(truncated).toBe(true)
    for (const y of readYs) {
      expect(y).toBeLessThanOrEqual(cap)
    }
    // reads that fit (row < cap) keep the same row as the uncapped layout —
    // capping only pushes overflow reads to the sentinel, never reshuffles
    for (let i = 0; i < readYs.length; i++) {
      if (uncapped.readYs[i]! < cap) {
        expect(readYs[i]).toBe(uncapped.readYs[i])
      }
    }
  })

  test('non-monotone input above the threshold falls back and stays valid', () => {
    // worker output is normally start-sorted; if it ever isn't, the heap path
    // bails (start goes backwards) to the row-scan. Reverse the order to force
    // the fallback — the result must still be a valid layout. (first-fit isn't
    // guaranteed minimal-row for unsorted input, so maxY isn't asserted here.)
    const reads = makeDeepReads(25000, 5000, 150).reverse()
    const data = makePileupData({ regionStart: 0, reads })
    const { readYs } = computeLayout(data)
    assertNonOverlappingLayout(data, readYs)
  })

  // Independent first-fit-lowest-row reference over padded (end+2) intervals in
  // monotone start order. Deliberately does NOT use placeRect, so a shared bug
  // can't hide the divergence — this is the spec the heap path must match.
  // Placement order is part of the spec: a plain pileup places reads by genomic
  // span then read id, never by array position (see compareReadsCanonically).
  function canonicalOrder(data: WorkerPileupData) {
    const { readPositions, readKeys } = data
    return Array.from({ length: readKeys.length }, (_, i) => i).sort(
      (a, b) =>
        readPositions[a * 2]! - readPositions[b * 2]! ||
        readPositions[a * 2 + 1]! - readPositions[b * 2 + 1]! ||
        (readKeys[a]! < readKeys[b]!
          ? -1
          : readKeys[a]! > readKeys[b]!
            ? 1
            : 0),
    )
  }

  function refFirstFit(data: WorkerPileupData, maxRows: number) {
    const { readPositions } = data
    const n = data.readKeys.length
    const rowEnds: number[] = [] // rowEnds[r] = last padded end placed in row r
    const ys = new Uint16Array(n)
    let truncated = false
    for (const i of canonicalOrder(data)) {
      const start = readPositions[i * 2]!
      const paddedEnd = readPositions[i * 2 + 1]! + 2
      let placed = -1
      for (let r = 0; r < rowEnds.length; r++) {
        if (rowEnds[r]! <= start) {
          placed = r
          break
        }
      }
      if (placed >= 0) {
        ys[i] = placed
        rowEnds[placed] = paddedEnd
      } else if (rowEnds.length < maxRows) {
        ys[i] = rowEnds.length
        rowEnds.push(paddedEnd)
      } else {
        ys[i] = maxRows
        truncated = true
      }
    }
    return { ys, maxY: rowEnds.length, truncated }
  }

  // The whole premise of the fast path is byte-identical output to the row-scan.
  // Fuzz it against the independent reference across read shapes and caps; every
  // input here is ≥ LAYOUT_HEAP_MIN_READS so the heap path is the one exercised.
  test('fast path output is byte-identical to first-fit reference (fuzz)', () => {
    let s = 0xc0ffee
    const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
    const caps = [Number.POSITIVE_INFINITY, 1, 8, 50, 200]
    for (let trial = 0; trial < 40; trial++) {
      const numReads = 20000 + Math.floor(rnd() * 4000)
      const span = 1 + Math.floor(rnd() * 6000) // tiny spans force deep ties
      const readLen = 1 + Math.floor(rnd() * 250)
      const reads = makeDeepReads(numReads, span, readLen)
      const data = makePileupData({ regionStart: 0, reads })
      const cap = caps[trial % caps.length]!
      const got = computeLayout(data, false, cap)
      const ref = refFirstFit(data, cap)
      expect(got.maxY).toBe(ref.maxY)
      expect(got.truncated).toBe(ref.truncated)
      expect(Array.from(got.readYs)).toEqual(Array.from(ref.ys))
    }
  })
})

describe('computeSortedLayout', () => {
  const stacked = (fields: Partial<WorkerPileupData>) => ({
    ...makePileupData({
      regionStart: 0,
      reads: [
        { start: 400, end: 700 },
        { start: 300, end: 800 },
        { start: 450, end: 600 },
        { start: 420, end: 650 },
      ],
    }),
    ...fields,
  })

  test('a mapping-quality column puts the highest MAPQ on top, unavailable last', () => {
    const data = stacked({ readMapqs: Uint8Array.from([20, 255, 60, 0]) })
    const { readYs } = computeSortedLayout(data, makeSortColumn(500, 'mapq'))
    expect([...readYs]).toEqual([1, 3, 0, 2])
  })

  // pairOrientationToNum: 1 LR, 2 RL, 3 RR, 4 LL, 0 none
  test('a pair-orientation column lifts the abnormal orientations over LR, a read with none last', () => {
    const data = stacked({
      readPairOrientations: Uint8Array.from([1, 0, 4, 2]),
    })
    const { readYs } = computeSortedLayout(
      data,
      makeSortColumn(500, 'pairOrientation'),
    )
    expect([...readYs]).toEqual([2, 3, 1, 0])
  })

  test('a first-of-pair strand column puts forward fragments on top, a read2 counting opposite its own strand', () => {
    const data = stacked({
      readStrands: Int8Array.from([1, 1, -1, -1]),
      readFlags: Uint16Array.from([
        0,
        SAM_FLAG_SECOND_IN_PAIR,
        0,
        SAM_FLAG_SECOND_IN_PAIR,
      ]),
    })
    const { readYs } = computeSortedLayout(
      data,
      makeSortColumn(500, 'firstOfPairStrand'),
    )
    expect(Math.max(readYs[0]!, readYs[3]!)).toBeLessThan(
      Math.min(readYs[1]!, readYs[2]!),
    )
  })

  test('overlapping reads get distinct rows in base-sort order', () => {
    // All three reads straddle pos 500. Base codes: A=65, C=67, G=71.
    // Sorted-by-base ascending → row order A (read 2), C (read 0), G (read 1).
    const data = makePileupData({
      regionStart: 0,
      sortPos: 500,
      reads: [
        { start: 400, end: 700, baseAtSortPos: 'C' },
        { start: 300, end: 800, baseAtSortPos: 'G' },
        { start: 450, end: 600, baseAtSortPos: 'A' },
      ],
    })
    const { readYs, maxY } = computeSortedLayout(data, makeSortColumn(500))
    // Each overlapping read gets its own row
    expect(maxY).toBe(3)
    expect(readYs[2]).toBe(0) // A first
    expect(readYs[0]).toBe(1) // C second
    expect(readYs[1]).toBe(2) // G third
    assertNonOverlappingLayout(data, readYs)
  })

  test('non-overlapping read fits into gap of overlap row (gap-filling)', () => {
    // Overlap reads at sortPos=500 both have extents that leave a gap
    // before them. A non-overlap read with small start must find that gap.
    // The old levels-array approach would overwrite the row's right edge
    // and force this read onto a new row.
    const data = makePileupData({
      regionStart: 0,
      sortPos: 500,
      reads: [
        { start: 400, end: 700, baseAtSortPos: 'A' }, // overlap → row 0
        { start: 450, end: 800, baseAtSortPos: 'C' }, // overlap → row 1
        { start: 10, end: 100 }, // non-overlap before everything
      ],
    })
    const { readYs } = computeSortedLayout(data, makeSortColumn(500))
    // Non-overlap should fit in row 0 (gap [0, 400) is free)
    expect(readYs[2]).toBe(0)
    assertNonOverlappingLayout(data, readYs)
  })

  test('no overlaps in any row when reads arrive out of start order', () => {
    // Mix of overlap + non-overlap reads at varying starts. This is the
    // user-reported scenario: sort-by-base reorders processing, and the
    // end-array layout produces visually wrong results.
    const data = makePileupData({
      regionStart: 0,
      sortPos: 500,
      reads: [
        { start: 300, end: 600, baseAtSortPos: 'T' },
        { start: 400, end: 700, baseAtSortPos: 'A' },
        { start: 450, end: 800, baseAtSortPos: 'C' },
        { start: 50, end: 150 },
        { start: 200, end: 280 },
        { start: 750, end: 900 },
        { start: 820, end: 900 },
        { start: 10, end: 45 },
        { start: 160, end: 195 },
      ],
    })
    const { readYs } = computeSortedLayout(data, makeSortColumn(500))
    assertNonOverlappingLayout(data, readYs)
  })

  test('overlapping reads without baseAtSortPos sort after those with one', () => {
    // Reads with no mismatch at sortPos are placed AFTER reads with one
    // (sortOverlappingByIndex puts baseAtPos=0 last).
    const data = makePileupData({
      regionStart: 0,
      sortPos: 500,
      reads: [
        { start: 400, end: 600 }, // no base → last
        { start: 420, end: 620, baseAtSortPos: 'C' },
      ],
    })
    const { readYs } = computeSortedLayout(data, makeSortColumn(500))
    expect(readYs[1]).toBe(0)
    expect(readYs[0]).toBe(1)
  })

  test('a tag sort whose values never arrived places reads in start order', () => {
    const data = makePileupData({
      regionStart: 0,
      sortPos: 500,
      reads: [
        { start: 450, end: 600 },
        { start: 400, end: 650 },
        { start: 480, end: 700 },
      ],
    })
    const { readYs } = computeSortedLayout(data, makeSortColumn(500, 'tags.HP'))
    // no sortTagValues, so canonical order → read 1 (400), read 0 (450), read 2 (480)
    expect(readYs[1]).toBe(0)
    expect(readYs[0]).toBe(1)
    expect(readYs[2]).toBe(2)
  })

  test('no gaps at row ends: strictly stacked overlap rows', () => {
    const data = makePileupData({
      regionStart: 0,
      sortPos: 500,
      reads: [
        { start: 400, end: 700, baseAtSortPos: 'C' },
        { start: 300, end: 800, baseAtSortPos: 'G' },
        { start: 450, end: 600, baseAtSortPos: 'A' },
      ],
    })
    const { readYs, maxY } = computeSortedLayout(data, makeSortColumn(500))
    // Row indices 0,1,2 all used
    const rows = new Set([readYs[0], readYs[1], readYs[2]])
    expect(rows.size).toBe(3)
    expect(maxY).toBe(3)
  })

  // HP-tag phased-read sort: overlapping reads at sortPos are grouped by
  // haplotype (HP=1 above HP=0) before non-overlap reads fill rows. Numeric
  // tag values sort descending (Number(b) - Number(a)).
  test('tag sort (HP): HP=1 reads placed above HP=0 reads', () => {
    const data = makePileupData({
      regionStart: 0,
      sortPos: 500,
      reads: [
        { start: 400, end: 700, tagValue: '0' },
        { start: 420, end: 720, tagValue: '1' },
        { start: 440, end: 740, tagValue: '0' },
        { start: 460, end: 760, tagValue: '1' },
      ],
    })
    const { readYs, maxY } = computeSortedLayout(
      data,
      makeSortColumn(500, 'tags.HP'),
    )
    expect(maxY).toBe(4)
    const hp1Rows = [readYs[1]!, readYs[3]!].sort()
    const hp0Rows = [readYs[0]!, readYs[2]!].sort()
    expect(hp1Rows).toEqual([0, 1])
    expect(hp0Rows).toEqual([2, 3])
    assertNonOverlappingLayout(data, readYs)
  })

  test('tag sort (HP): reads without HP tag sort after tagged reads', () => {
    const data = makePileupData({
      regionStart: 0,
      sortPos: 500,
      reads: [
        { start: 400, end: 700, tagValue: '1' },
        { start: 420, end: 720 },
        { start: 440, end: 740, tagValue: '0' },
      ],
    })
    const { readYs } = computeSortedLayout(data, makeSortColumn(500, 'tags.HP'))
    expect([readYs[0], readYs[2], readYs[1]]).toEqual([0, 1, 2])
    assertNonOverlappingLayout(data, readYs)
  })

  // bowtie2's end-to-end AS is 0 at best and negative otherwise, so a missing
  // value read as 0 outranked every imperfect read
  test('tag sort (AS): an untagged read sorts below all-negative values', () => {
    const data = makePileupData({
      regionStart: 0,
      sortPos: 500,
      reads: [
        { start: 400, end: 700, tagValue: '-12' },
        { start: 420, end: 720 },
        { start: 440, end: 740, tagValue: '0' },
        { start: 460, end: 760, tagValue: '-3' },
      ],
    })
    const { readYs } = computeSortedLayout(data, makeSortColumn(500, 'tags.AS'))
    expect([readYs[2], readYs[3], readYs[0], readYs[1]]).toEqual([0, 1, 2, 3])
  })

  test('tag sort (HP): non-overlapping read gap-fills around tag-sorted block', () => {
    const data = makePileupData({
      regionStart: 0,
      sortPos: 500,
      reads: [
        { start: 400, end: 700, tagValue: '1' }, // overlap HP=1
        { start: 420, end: 720, tagValue: '0' }, // overlap HP=0
        { start: 10, end: 100 }, // non-overlap before
        { start: 800, end: 900 }, // non-overlap after
      ],
    })
    const { readYs, maxY } = computeSortedLayout(
      data,
      makeSortColumn(500, 'tags.HP'),
    )
    expect(readYs[0]).toBe(0)
    expect(readYs[1]).toBe(1)
    expect(maxY).toBe(2)
    assertNonOverlappingLayout(data, readYs)
  })

  test('tag sort with string values uses lexicographic descending order', () => {
    // For string tag values (e.g. RG=sampleA/sampleB), the comparator
    // falls back to localeCompare descending.
    const data = makePileupData({
      regionStart: 0,
      sortPos: 500,
      reads: [
        { start: 400, end: 700, tagValue: 'sampleA' },
        { start: 420, end: 720, tagValue: 'sampleB' },
      ],
    })
    const { readYs } = computeSortedLayout(data, makeSortColumn(500, 'tags.RG'))
    // 'sampleB' > 'sampleA' → sampleB gets row 0
    expect(readYs[1]).toBe(0)
    expect(readYs[0]).toBe(1)
  })

  test('tag sort with a numeric-looking first value but string rest stays lexicographic', () => {
    // A leading value that parses as a number must not switch the whole column
    // to numeric mode — the string tags would coerce to NaN and garble the
    // order. Mode is decided by scanning every value, not just the first.
    const data = makePileupData({
      regionStart: 0,
      sortPos: 500,
      reads: [
        { start: 400, end: 700, tagValue: '10' },
        { start: 420, end: 720, tagValue: 'barcodeB' },
        { start: 440, end: 740, tagValue: 'barcodeA' },
      ],
    })
    const { readYs } = computeSortedLayout(data, makeSortColumn(500, 'tags.BX'))
    // localeCompare descending: 'barcodeB' > 'barcodeA' > '10'
    expect(readYs[1]).toBe(0)
    expect(readYs[2]).toBe(1)
    expect(readYs[0]).toBe(2)
  })

  // The interbase sorts (soft clip / hard clip / insertion), reachable only from
  // the pileup's right-click menu. An interbase mark sits BETWEEN reference
  // bases, so a RIGHT-edge one is recorded at the read's exclusive end — which
  // the plain `end > sortPos` span test rejects. That put the clipped reads
  // BELOW the ones reading through the breakpoint, the exact inverse of what was
  // asked, while the track menu went on showing the sort as applied.
  describe('interbase sorts raise the marked reads from either edge', () => {
    // ids run z-last so a passing assertion can't be canonical order in disguise
    const breakpointReads = (clipPos: number, alignEnd: number): Read[] => [
      { start: 100, end: 300, id: 'aThrough1' },
      {
        start: 100,
        end: alignEnd,
        id: 'zClipShort',
        softclip: { pos: clipPos, length: 40 },
      },
      { start: 100, end: 300, id: 'bThrough2' },
      {
        start: 100,
        end: alignEnd,
        id: 'zClipLong',
        softclip: { pos: clipPos, length: 55 },
      },
    ]

    test('a right-edge clip, at the read end, still sorts to the top', () => {
      const data = makePileupData({
        regionStart: 0,
        reads: breakpointReads(200, 200),
      })
      const { readYs } = computeSortedLayout(
        data,
        makeSortColumn(200, 'softclip'),
      )
      // longest clip first, then the shorter, then the reads through the column
      expect(readYs[3]).toBe(0)
      expect(readYs[1]).toBe(1)
      expect([readYs[0], readYs[2]]).toEqual([2, 3])
    })

    test('a left-edge clip, on the read start, sorts to the top as before', () => {
      const data = makePileupData({
        regionStart: 0,
        reads: [
          { start: 100, end: 300, id: 'aThrough' },
          {
            start: 100,
            end: 300,
            id: 'zClip',
            softclip: { pos: 100, length: 40 },
          },
        ],
      })
      const { readYs } = computeSortedLayout(
        data,
        makeSortColumn(100, 'softclip'),
      )
      expect(readYs[1]).toBe(0)
      expect(readYs[0]).toBe(1)
    })

    test('a hard clip at the read end sorts by its own type', () => {
      const data = makePileupData({
        regionStart: 0,
        reads: [
          { start: 100, end: 300, id: 'aThrough' },
          {
            start: 100,
            end: 200,
            id: 'zClip',
            softclip: { pos: 200, length: 40, type: INTERBASE_HARDCLIP },
          },
        ],
      })
      const { readYs } = computeSortedLayout(
        data,
        makeSortColumn(200, 'hardclip'),
      )
      expect(readYs[1]).toBe(0)
      expect(readYs[0]).toBe(1)
    })

    test("an insertion at a read's 3' end sorts to the top", () => {
      const data = makePileupData({
        regionStart: 0,
        reads: [
          { start: 100, end: 300, id: 'aThrough' },
          {
            start: 100,
            end: 200,
            id: 'zIns',
            softclip: { pos: 200, length: 12, type: INTERBASE_INSERTION },
          },
        ],
      })
      const { readYs } = computeSortedLayout(
        data,
        makeSortColumn(200, 'insertion'),
      )
      expect(readYs[1]).toBe(0)
      expect(readYs[0]).toBe(1)
    })

    test('an insertion sort with within lifts insertions placed off the column', () => {
      const data = makePileupData({
        regionStart: 0,
        reads: [
          { start: 100, end: 300, id: 'aThrough' },
          {
            start: 100,
            end: 300,
            id: 'zInsNear',
            softclip: { pos: 230, length: 300, type: INTERBASE_INSERTION },
          },
          {
            start: 100,
            end: 300,
            id: 'zInsFar',
            softclip: { pos: 260, length: 400, type: INTERBASE_INSERTION },
          },
        ],
      })
      const at = (within?: number) =>
        computeSortedLayout(data, {
          ...makeSortColumn(200, 'insertion'),
          within,
        }).readYs
      expect(at()).toEqual(at(0))
      expect(at(40)[1]).toBe(0)
      expect(at(40)[2]).not.toBe(1)
      expect(at(60)[2]).toBe(0)
      expect(at(60)[1]).toBe(1)
    })

    // A read whose alignment neither covers nor is marked at the column keeps
    // gap-filling around the sorted ones, so widening membership doesn't drag
    // unrelated reads into the "one row each" pass.
    test('an unmarked read clear of the column still fills gaps', () => {
      const data = makePileupData({
        regionStart: 0,
        reads: [
          {
            start: 100,
            end: 200,
            id: 'aClip',
            softclip: { pos: 200, length: 40 },
          },
          { start: 400, end: 500, id: 'bElsewhere' },
        ],
      })
      const { readYs, maxY } = computeSortedLayout(
        data,
        makeSortColumn(200, 'softclip'),
      )
      expect(readYs[0]).toBe(0)
      expect(readYs[1]).toBe(0)
      expect(maxY).toBe(1)
    })
  })
})

describe('placeRect scale', () => {
  test('wide row: 2000 sequential reads all pack into row 0', () => {
    // Validates the binary-search path and the O(1) append fast-path.
    const reads: Read[] = []
    for (let i = 0; i < 2000; i++) {
      reads.push({ start: i * 200, end: i * 200 + 150 })
    }
    const data = makePileupData({ regionStart: 0, reads })
    const { readYs, maxY } = computeLayout(data)
    expect(maxY).toBe(1)
    for (let i = 0; i < 2000; i++) {
      expect(readYs[i]).toBe(0)
    }
    assertNonOverlappingLayout(data, readYs)
  })

  test('wide row gap-fill: many start-sorted reads, then inserts land in middle-row gaps', () => {
    // Lay down 1000 reads at even positions (row 0 full of gaps at odd
    // positions), then insert 500 reads that must splice into gaps.
    // Exercises the binary-search insertion-point lookup.
    const reads: Read[] = []
    for (let i = 0; i < 1000; i++) {
      reads.push({ start: i * 100, end: i * 100 + 40 })
    }
    // Out-of-order gap-fillers that each fit in an even-position gap
    for (let i = 0; i < 500; i++) {
      const slot = 1000 - i - 1 // iterate from the end to force mid-row splice
      reads.push({ start: slot * 100 + 50, end: slot * 100 + 80 })
    }
    const data = makePileupData({ regionStart: 0, reads })
    const { readYs, maxY } = computeLayout(data)
    // All reads fit in one row (each pair of [0..40] and [50..80] in
    // the same 100bp slot is non-overlapping)
    expect(maxY).toBe(1)
    assertNonOverlappingLayout(data, readYs)
  })

  test('wide row collision: mid-row insertion collides, falls through to new row', () => {
    // Row 0 has 500 intervals. A new read's range overlaps one of the
    // middle ones. Binary search must find the correct collision
    // candidate, not just the first one.
    const reads: Read[] = []
    for (let i = 0; i < 500; i++) {
      reads.push({ start: i * 100, end: i * 100 + 80 })
    }
    // Overlaps read #250: read#250 is at [25000, 25080], collider is [25050, 25150]
    reads.push({ start: 25050, end: 25150 })
    const data = makePileupData({ regionStart: 0, reads })
    const { readYs, maxY } = computeLayout(data)
    expect(maxY).toBe(2)
    expect(readYs[500]).toBe(1)
    assertNonOverlappingLayout(data, readYs)
  })
})

describe('computeMultiRegionLayout', () => {
  test('dedupes reads by featureId across regions', () => {
    const r1 = makePileupData({
      regionStart: 0,
      reads: [{ start: 100, end: 200 }],
    })
    const r2 = makePileupData({
      regionStart: 300,
      reads: [{ start: 350, end: 400 }],
    })
    const { rowMap, maxY } = computeMultiRegionLayout({
      entries: [
        [0, r1],
        [1, r2],
      ],
    })
    // Both reads have the same featureId 'id0' so the second collapses
    expect(rowMap.size).toBe(1)
    expect(maxY).toBe(1)
  })

  const chr1 = (start: number, end: number) => ({
    refName: 'chr1',
    start,
    end,
  })

  test('sorts reads at the sort position when all regions share a refName', () => {
    // exon-1 region has an unrelated read; exon-2 region has three reads
    // overlapping the sort position with bases T/A/C (collapse-introns case).
    const exon1 = makePileupData({
      regionStart: 0,
      reads: [{ start: 10, end: 50 }],
    })
    const exon2 = makePileupData({
      regionStart: 200,
      sortPos: 250,
      idPrefix: 'b',
      reads: [
        { start: 240, end: 260, baseAtSortPos: 'T' },
        { start: 245, end: 265, baseAtSortPos: 'A' },
        { start: 248, end: 268, baseAtSortPos: 'C' },
      ],
    })
    const { rowMap } = computeMultiRegionLayout({
      entries: [
        [0, exon1],
        [1, exon2],
      ],
      regions: new Map([
        [0, chr1(0, 100)],
        [1, chr1(200, 300)],
      ]),
      sortColumn: {
        field: 'base',
        pos: 250,
        refName: 'chr1',
      },
    })
    // ascending base order A < C < T, each on its own row (all collide at 250)
    expect(rowMap.get('b1')).toBeLessThan(rowMap.get('b2')!)
    expect(rowMap.get('b2')).toBeLessThan(rowMap.get('b0')!)
  })

  // The right-edge interbase rule is `partitionBySort`'s, shared with the
  // single-region path, so this path can't drift back to the bare span test.
  test('a right-edge clip sorts to the top here too', () => {
    const exon = makePileupData({
      regionStart: 200,
      idPrefix: 'b',
      reads: [
        { start: 240, end: 300, id: 'bThrough' },
        {
          start: 240,
          end: 260,
          id: 'zClip',
          softclip: { pos: 260, length: 40 },
        },
      ],
    })
    const { rowMap } = computeMultiRegionLayout({
      entries: [
        [
          0,
          makePileupData({ regionStart: 0, reads: [{ start: 10, end: 50 }] }),
        ],
        [1, exon],
      ],
      regions: new Map([
        [0, chr1(0, 100)],
        [1, chr1(200, 300)],
      ]),
      sortColumn: {
        field: 'softclip',
        pos: 260,
        refName: 'chr1',
      },
    })
    expect(rowMap.get('zClip')).toBeLessThan(rowMap.get('bThrough')!)
  })

  test("layoutOrder 'length' orders by unioned extent across regions", () => {
    // A wide boundary-spanning read (id0, present in both regions) plus a small
    // read in region 0 that starts earlier. Largest-first must place the wide
    // read's row below the small one despite the small one's earlier start.
    const r1 = makePileupData({
      regionStart: 0,
      reads: [
        { start: 0, end: 100 }, // id0 wide, spans into r2
        { start: 5, end: 15 }, // id1 small, overlaps id0
      ],
    })
    const r2 = makePileupData({
      regionStart: 100,
      reads: [{ start: 100, end: 200 }], // id0 again (same featureId)
    })
    const { rowMap } = computeMultiRegionLayout({
      entries: [
        [0, r1],
        [1, r2],
      ],
      layoutOrder: 'length',
    })
    expect(rowMap.get('id0')).toBe(0)
    expect(rowMap.get('id1')).toBe(1)
  })

  test("layoutOrder 'spliced' partitions on any region's copy of the read", () => {
    // id0 spans both regions and only region 1's copy carries the skip; it
    // still takes the lowest row over the earlier unspliced id1.
    const r1 = makePileupData({
      regionStart: 0,
      reads: [
        { start: 5, end: 100 }, // id0, spliced in r2
        { start: 0, end: 20 }, // id1 unspliced, earlier start
      ],
    })
    const r2 = makePileupData({
      regionStart: 100,
      reads: [{ start: 100, end: 200, skips: [[120, 180]] }], // id0 again
    })
    const { rowMap } = computeMultiRegionLayout({
      entries: [
        [0, r1],
        [1, r2],
      ],
      layoutOrder: 'spliced',
    })
    expect(rowMap.get('id0')).toBe(0)
    expect(rowMap.get('id1')).toBe(1)
  })

  test("layoutOrder 'split' partitions on any region's copy of the read", () => {
    // id0 spans both regions and only region 2's copy says it is split
    const r1 = makePileupData({
      regionStart: 0,
      reads: [
        { start: 5, end: 100 }, // id0, split in r2
        { start: 0, end: 20 }, // id1 whole, earlier start
      ],
    })
    const r2 = makePileupData({
      regionStart: 100,
      reads: [{ start: 100, end: 200, split: true }], // id0 again
    })
    const { rowMap } = computeMultiRegionLayout({
      entries: [
        [0, r1],
        [1, r2],
      ],
      layoutOrder: 'split',
    })
    expect(rowMap.get('id0')).toBe(0)
    expect(rowMap.get('id1')).toBe(1)
  })

  test("an active position sort wins over layoutOrder 'length'", () => {
    // Both set: the basePair sort at 250 orders the overlapping reads, and the
    // layout order is ignored (see buildLaidOutPileupMap precedence).
    const exon = makePileupData({
      regionStart: 200,
      sortPos: 250,
      reads: [
        { start: 240, end: 400, baseAtSortPos: 'T' }, // widest, but sorts last
        { start: 245, end: 265, baseAtSortPos: 'A' },
        { start: 248, end: 268, baseAtSortPos: 'C' },
      ],
    })
    const { rowMap } = computeMultiRegionLayout({
      entries: [[0, exon]],
      regions: new Map([[0, chr1(200, 300)]]),
      sortColumn: {
        field: 'base',
        pos: 250,
        refName: 'chr1',
      },
      layoutOrder: 'length',
    })
    // ascending base order A < C < T — the wide 'T' read still sorts last,
    // proving the position sort took precedence over extent order.
    expect(rowMap.get('id1')).toBeLessThan(rowMap.get('id2')!)
    expect(rowMap.get('id2')).toBeLessThan(rowMap.get('id0')!)
  })

  test('expands read extents by soft clips across regions', () => {
    const exon1 = makePileupData({
      regionStart: 0,
      reads: [{ start: 10, end: 20 }],
    })
    // b1's left soft clip expands it to [220,290], overlapping b0 [235,245];
    // without expansion the two sit 35bp apart and share a row.
    const exon2 = () =>
      makePileupData({
        regionStart: 200,
        idPrefix: 'b',
        reads: [
          { start: 235, end: 245 },
          { start: 280, end: 290, softclip: { pos: 280, length: 60 } },
        ],
      })
    const regions = new Map([
      [0, chr1(0, 100)],
      [1, chr1(200, 300)],
    ])
    const off = computeMultiRegionLayout({
      entries: [
        [0, exon1],
        [1, exon2()],
      ],
      regions,
    })
    const on = computeMultiRegionLayout({
      entries: [
        [0, exon1],
        [1, exon2()],
      ],
      regions,
      showSoftClips: true,
    })
    expect(off.rowMap.get('b0')).toBe(off.rowMap.get('b1'))
    expect(on.rowMap.get('b0')).not.toBe(on.rowMap.get('b1'))
  })

  test('does not sort when regions span different refNames', () => {
    const args = (sortColumn?: SortColumn) =>
      computeMultiRegionLayout({
        entries: [
          [
            0,
            makePileupData({
              regionStart: 0,
              sortPos: 50,
              reads: [
                { start: 40, end: 60, baseAtSortPos: 'T' },
                { start: 45, end: 65, baseAtSortPos: 'A' },
              ],
            }),
          ],
          [
            1,
            makePileupData({
              regionStart: 200,
              idPrefix: 'b',
              reads: [{ start: 240, end: 260 }],
            }),
          ],
        ],
        regions: new Map([
          [0, { refName: 'chr1', start: 0, end: 100 }],
          [1, { refName: 'chr2', start: 200, end: 300 }],
        ]),
        sortColumn,
      })
    // mixed refNames → sort is skipped, so layout matches the unsorted result
    const sorted = args({
      field: 'base',
      pos: 50,
      refName: 'chr1',
    })
    const unsorted = args(undefined)
    expect([...sorted.rowMap]).toEqual([...unsorted.rowMap])
  })

  test('reads on different refNames do not collide on the placement axis', () => {
    // ctgA:1-1000 and ctgB:1-1000 share the genomic coordinate axis, so a naive
    // single-axis placement stacks ctgB's reads *below* ctgA's — each ctgB read
    // pushed down past every ctgA read covering the same bp, leaving the top
    // rows of ctgB empty (the read_cloud figure's whitespace).
    const ctgAReads = makePileupData({
      regionStart: 0,
      idPrefix: 'a',
      reads: [
        { start: 100, end: 200 },
        { start: 110, end: 210 },
        { start: 120, end: 220 },
      ],
    })
    const ctgBReads = makePileupData({
      regionStart: 0,
      idPrefix: 'b',
      reads: [{ start: 100, end: 200 }],
    })
    const { rowMap, maxY } = computeMultiRegionLayout({
      entries: [
        [0, ctgAReads],
        [1, ctgBReads],
      ],
      regions: new Map([
        [0, { refName: 'ctgA', start: 0, end: 1000 }],
        [1, { refName: 'ctgB', start: 0, end: 1000 }],
      ]),
    })
    // ctgA's three mutually-overlapping reads need rows 0,1,2. ctgB's lone read
    // shares no screen space with any of them, so it belongs on row 0.
    expect(rowMap.get('a0')).toBe(0)
    expect(rowMap.get('a1')).toBe(1)
    expect(rowMap.get('a2')).toBe(2)
    expect(rowMap.get('b0')).toBe(0)
    expect(maxY).toBe(3)
  })
})

// Pileup layout must be a pure function of the read SET, not of the order the
// reads arrive in. First-fit-lowest-row placement is arrival-order-sensitive by
// construction, and JS sort is stable, so any comparator with a tie class hands
// the tie to input-array position. Reversal is asserted rather than a specific
// layout, so these stay meaningful if the placement rule itself changes.
//
// The identity permutation takes buildCanonicalOrder's already-in-order fast
// bail and the reversed one takes its sort, so asserting the two agree also
// pins those two paths equivalent.
describe('layout is independent of read arrival order', () => {
  // Reads with heavily-tied sort keys: many share a start, and strand/tag take
  // few distinct values, so ordering among equals is decided by array position.
  // Ids are explicit and stable so permuting the array moves each read's
  // identity with it — mirroring real reads, whose ids don't depend on the order
  // the worker emitted them. Two reads share a full span (r4/r5) so the
  // id tiebreak itself is exercised.
  const tiedReads: Read[] = [
    {
      id: 'r0',
      start: 100,
      end: 200,
      strand: 1,
      tagValue: 'x',
      baseAtSortPos: 'A',
      // r0 and r2 both expand to the same left edge (70), so the soft-clip
      // order has a tie of its own to resolve.
      softclip: { pos: 100, length: 30 },
    },
    {
      id: 'r1',
      start: 100,
      end: 250,
      strand: -1,
      tagValue: 'y',
      baseAtSortPos: 'C',
    },
    {
      id: 'r2',
      start: 100,
      end: 180,
      strand: 1,
      tagValue: 'x',
      baseAtSortPos: 'A',
      softclip: { pos: 100, length: 30 },
    },
    {
      id: 'r3',
      start: 150,
      end: 400,
      strand: -1,
      tagValue: 'y',
      baseAtSortPos: 'C',
    },
    {
      id: 'r4',
      start: 150,
      end: 300,
      strand: 1,
      tagValue: 'x',
      baseAtSortPos: 'G',
    },
    {
      id: 'r5',
      start: 150,
      end: 300,
      strand: -1,
      tagValue: 'y',
      baseAtSortPos: 'G',
    },
    {
      id: 'r6',
      start: 220,
      end: 500,
      strand: 1,
      tagValue: 'x',
      baseAtSortPos: 'T',
    },
    {
      id: 'r7',
      start: 220,
      end: 320,
      strand: -1,
      tagValue: 'y',
      baseAtSortPos: 'T',
    },
  ]

  // Layout `reads` presented in `order`, returned keyed by each read's identity
  // in the ORIGINAL array so two different presentation orders are comparable.
  function rowsByOriginalIndex(
    order: number[],
    layout: (data: WorkerPileupData) => Uint16Array,
    sortPos?: number,
  ) {
    const data = makePileupData({
      regionStart: 0,
      reads: order.map(i => tiedReads[i]!),
      sortPos,
    })
    const readYs = layout(data)
    return new Map(order.map((original, slot) => [original, readYs[slot]!]))
  }

  // Reversal is the harshest permutation for a stable sort: it flips the
  // relative order of every tied pair at once.
  const reversed = [...tiedReads.keys()].reverse()
  const identity = [...tiedReads.keys()]

  it('plain pileup places tied-start reads the same either way', () => {
    const layout = (d: WorkerPileupData) => computeLayout(d).readYs
    expect(rowsByOriginalIndex(reversed, layout)).toEqual(
      rowsByOriginalIndex(identity, layout),
    )
  })

  it('largest-features-first is order-independent', () => {
    const layout = (d: WorkerPileupData) =>
      computeLayout(d, false, Number.POSITIVE_INFINITY, 'length').readYs
    expect(rowsByOriginalIndex(reversed, layout)).toEqual(
      rowsByOriginalIndex(identity, layout),
    )
  })

  it('soft-clip order is order-independent', () => {
    const layout = (d: WorkerPileupData) => computeLayout(d, true).readYs
    expect(rowsByOriginalIndex(reversed, layout)).toEqual(
      rowsByOriginalIndex(identity, layout),
    )
  })

  it('multi-region layout is order-independent', () => {
    // Same reads, presented to computeMultiRegionLayout in two different array
    // orders. Row assignment keys on the read id, so the two must agree.
    const rowsFor = (order: number[]) =>
      computeMultiRegionLayout({
        entries: [
          [
            0,
            makePileupData({
              regionStart: 0,
              reads: order.map(i => tiedReads[i]!),
            }),
          ],
        ],
      }).rowMap

    expect(rowsFor([...tiedReads.keys()].reverse())).toEqual(
      rowsFor([...tiedReads.keys()]),
    )
  })

  it.each([
    ['strand', { field: 'strand', pos: 160 }],
    ['firstOfPairStrand', { field: 'firstOfPairStrand', pos: 160 }],
    ['position', { field: 'position', pos: 160 }],
    ['base', { field: 'base', pos: 160 }],
    ['tag', { field: 'tags.HP', pos: 160 }],
    // `sortColumn.field` is a bare string, so an unknown value must still lay out
    // deterministically rather than falling back to arrival order.
    ['an unrecognized field', { field: 'not-a-sort-field', pos: 160 }],
  ] as [string, SortColumn][])(
    'sort by %s is order-independent',
    (_name, sortColumn) => {
      const layout = (d: WorkerPileupData) =>
        computeSortedLayout(d, sortColumn).readYs
      expect(rowsByOriginalIndex(reversed, layout, sortColumn.pos)).toEqual(
        rowsByOriginalIndex(identity, layout, sortColumn.pos),
      )
    },
  )
})

// `sortColumn` names a genomic COLUMN — a refName as well as a position — and the
// multi-region path gates on it (`commonRefName === sortColumn.refName`). The
// single-region path is the ordinary one and has to gate the same way: the slot
// is config, so a sort committed on one contig is still set after the view
// navigates to another, and a position number means something different there.
describe('the pileup sort is gated on refName in the single-region path too', () => {
  // Three reads mutually overlapping at position 50, carrying T/A/C. Sorted
  // ascending by base that is A(1) < C(2) < T(0), so the sort is visible as
  // rows [2, 0, 1] against the unsorted [0, 1, 2].
  const readsAtSortPos = () =>
    makePileupData({
      regionStart: 0,
      sortPos: 50,
      reads: [
        { start: 40, end: 60, baseAtSortPos: 'T' },
        { start: 42, end: 62, baseAtSortPos: 'A' },
        { start: 44, end: 64, baseAtSortPos: 'C' },
      ],
    })

  function rowsFor(regionRefName: string, sortRefName: string) {
    const out = buildLaidOutPileupMap({
      dataMap: new Map([[0, readsAtSortPos()]]),
      sortColumn: {
        field: 'base',
        pos: 50,
        refName: sortRefName,
      },
      showSoftClips: false,
      regions: new Map([[0, { refName: regionRefName, start: 0, end: 100 }]]),
    })
    return [...out.get(0)!.readYs]
  }

  test('sorts when the region is the one the sort names', () => {
    expect(rowsFor('chr1', 'chr1')).toEqual([2, 0, 1])
  })

  test('leaves another contig unsorted rather than sorting at the same number', () => {
    expect(rowsFor('chr2', 'chr1')).toEqual([0, 1, 2])
  })

  // The gate needs region bounds to check against. Without them the sort is the
  // only thing the caller asked for, so it still applies — this is the shape
  // every `computeSortedLayout` unit test in this file uses.
  test('applies when the caller supplies no regions to check against', () => {
    const out = buildLaidOutPileupMap({
      dataMap: new Map([[0, readsAtSortPos()]]),
      sortColumn: {
        field: 'base',
        pos: 50,
        refName: 'chr1',
      },
      showSoftClips: false,
    })
    expect([...out.get(0)!.readYs]).toEqual([2, 0, 1])
  })
})

// The rest of this file lays out the string branch of `readKeys` — the form a
// SAM or PAF-backed display carries. BAM and CRAM ship a Float64Array of record
// ids instead (alignments-core/src/readIdentity.ts), which changes what the canonical
// tiebreak compares: a numeric compare where it used to be a lexicographic one.
// Both are arbitrary total orders and either satisfies the invariant the
// tiebreak exists for, but this is the branch every real deep pileup takes, so
// it gets its own coverage.
describe('numeric read keys', () => {
  // Two reads sharing a full span, so only the key decides which takes row 0 —
  // and keys where the two orders disagree: numerically 3 < 20, lexically
  // '20' < '3'.
  const tiedSpan = (keys: number[]) => ({
    ...makePileupData({
      regionStart: 100,
      reads: keys.map(() => ({ start: 100, end: 200 })),
    }),
    readKeys: new Float64Array(keys),
  })

  test('the canonical tiebreak orders keys numerically', () => {
    const { readYs } = computeLayout(tiedSpan([20, 3]))
    // key 3 first, so the read at index 1 takes row 0
    expect([...readYs]).toEqual([1, 0])
  })

  test('layout stays a function of the read set, not its arrival order', () => {
    const forward = computeLayout(tiedSpan([3, 20]))
    const reversed = computeLayout(tiedSpan([20, 3]))
    expect([...forward.readYs]).toEqual([0, 1])
    expect([...reversed.readYs]).toEqual([1, 0])
  })

  // A read spanning a region boundary arrives in both regions' fetches carrying
  // the same record id, which is the whole reason the multi-region layout
  // dedupes on the key rather than on array position.
  test('multi-region layout dedupes a boundary-spanning read by key', () => {
    const region = (starts: number[], keys: number[]) => ({
      ...makePileupData({
        regionStart: starts[0]!,
        reads: starts.map(s => ({ start: s, end: s + 100 })),
      }),
      readKeys: new Float64Array(keys),
    })
    const { rowMap, maxY } = computeMultiRegionLayout({
      entries: [
        [0, region([100, 300], [7, 9])],
        [1, region([100, 500], [7, 11])],
      ],
    })
    // three distinct reads, and key 7 placed once
    expect(maxY).toBe(1)
    expect([...rowMap.keys()].sort((a, b) => Number(a) - Number(b))).toEqual([
      7, 9, 11,
    ])
  })
})

describe('secondary alignments lay out below the other reads', () => {
  const secondary = { flags: SAM_FLAG_SECONDARY }
  const rowsOf = (
    reads: Read[],
    readYs: Uint16Array,
    pick: (r: Read) => boolean,
  ) => reads.flatMap((r, i) => (pick(r) ? [readYs[i]!] : []))
  const isSecondary = (r: Read) => r.flags === SAM_FLAG_SECONDARY

  test('a secondary that would fit beside a primary still takes a row under it', () => {
    const reads = [
      { start: 0, end: 100, ...secondary },
      { start: 50, end: 150 },
      { start: 1000, end: 1100, ...secondary },
      { start: 2000, end: 2100 },
    ]
    const { readYs, maxY } = computeLayout(
      makePileupData({ regionStart: 0, reads }),
    )
    expect([...readYs]).toEqual([1, 0, 1, 0])
    expect(maxY).toBe(2)
  })

  test('the primaries keep the rows they have without the secondaries', () => {
    const reads = [
      { start: 0, end: 100 },
      { start: 20, end: 120, ...secondary },
      { start: 40, end: 140 },
      { start: 60, end: 160, flags: SAM_FLAG_SUPPLEMENTARY },
      { start: 80, end: 180, ...secondary },
    ]
    const withSecondaries = computeLayout(
      makePileupData({ regionStart: 0, reads }),
    )
    const primaries = reads.filter(r => !isSecondary(r))
    const alone = computeLayout(
      makePileupData({ regionStart: 0, reads: primaries }),
    )
    expect(rowsOf(reads, withSecondaries.readYs, r => !isSecondary(r))).toEqual(
      [...alone.readYs],
    )
    expect(rowsOf(reads, withSecondaries.readYs, isSecondary)).toEqual([3, 4])
  })

  test('a supplementary record is no secondary', () => {
    const reads = [
      { start: 0, end: 100, flags: SAM_FLAG_SUPPLEMENTARY },
      { start: 50, end: 150 },
      { start: 200, end: 300, flags: SAM_FLAG_SUPPLEMENTARY },
    ]
    const flagged = computeLayout(makePileupData({ regionStart: 0, reads }))
    const plain = computeLayout(
      makePileupData({
        regionStart: 0,
        reads: reads.map(({ start, end }) => ({ start, end })),
      }),
    )
    expect([...flagged.readYs]).toEqual([...plain.readYs])
  })

  test('the interval-partitioning path keeps them below at depth', () => {
    let s = 7
    const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
    const reads = Array.from({ length: 25000 }, () => Math.floor(rnd() * 5000))
      .sort((a, b) => a - b)
      .map((start, i) => ({
        id: `r${String(i).padStart(5, '0')}`,
        start,
        end: start + 150,
        ...(i % 3 === 0 ? secondary : {}),
      }))
    const data = makePileupData({ regionStart: 0, reads })
    const { readYs, maxY } = computeLayout(data)
    assertNonOverlappingLayout(data, readYs)
    const primaries = reads.filter(r => !isSecondary(r))
    const secondaries = reads.filter(isSecondary)
    const alone = computeLayout(
      makePileupData({ regionStart: 0, reads: primaries }),
    )
    const below = computeLayout(
      makePileupData({ regionStart: 0, reads: secondaries }),
    )
    expect(rowsOf(reads, readYs, r => !isSecondary(r))).toEqual([
      ...alone.readYs,
    ])
    expect(rowsOf(reads, readYs, isSecondary)).toEqual(
      [...below.readYs].map(y => y + alone.maxY),
    )
    expect(maxY).toBe(alone.maxY + below.maxY)
  })

  test('a column sort ranks each block on its own', () => {
    const reads = [
      { start: 240, end: 260, baseAtSortPos: 'T' },
      { start: 245, end: 265, baseAtSortPos: 'A', ...secondary },
      { start: 248, end: 268, baseAtSortPos: 'C' },
      { start: 250, end: 270, baseAtSortPos: 'G', ...secondary },
    ]
    const { readYs } = computeSortedLayout(
      makePileupData({ regionStart: 200, sortPos: 250, reads }),
      makeSortColumn(250),
    )
    expect([...readYs]).toEqual([1, 2, 0, 3])
  })

  test('the row cap leaves the secondaries what the primaries did not use', () => {
    const reads = [
      { start: 0, end: 100 },
      { start: 10, end: 110, ...secondary },
      { start: 20, end: 120, ...secondary },
    ]
    const { readYs, maxY, truncated } = computeLayout(
      makePileupData({ regionStart: 0, reads }),
      false,
      2,
    )
    expect([...readYs]).toEqual([0, 1, 2])
    expect(maxY).toBe(2)
    expect(truncated).toBe(true)
  })

  test('primaries filling the cap park every secondary on the overflow row', () => {
    const reads = [
      { start: 0, end: 100 },
      { start: 10, end: 110 },
      { start: 5000, end: 5100, ...secondary },
    ]
    const { readYs, maxY, truncated } = computeLayout(
      makePileupData({ regionStart: 0, reads }),
      false,
      2,
    )
    expect([...readYs]).toEqual([0, 1, 2])
    expect(maxY).toBe(2)
    expect(truncated).toBe(true)
  })

  test("several regions place a secondary below every region's primaries", () => {
    const left = makePileupData({
      regionStart: 0,
      idPrefix: 'a',
      reads: [
        { start: 10, end: 60, ...secondary },
        { start: 20, end: 70 },
      ],
    })
    const right = makePileupData({
      regionStart: 1000,
      idPrefix: 'b',
      reads: [
        { start: 1010, end: 1060 },
        { start: 1020, end: 1070 },
        { start: 1500, end: 1560, ...secondary },
      ],
    })
    const { rowMap, maxY } = computeMultiRegionLayout({
      entries: [
        [0, left],
        [1, right],
      ],
    })
    expect(['a0', 'a1', 'b0', 'b1', 'b2'].map(id => rowMap.get(id))).toEqual([
      2, 0, 0, 1, 2,
    ])
    expect(maxY).toBe(3)
  })
})
