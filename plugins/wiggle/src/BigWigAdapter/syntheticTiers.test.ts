import { BigWig } from '@gmod/bbi'

import BigWigAdapter from './BigWigAdapter.ts'
import configSchema from './configSchema.ts'
import {
  binAlignedExtent,
  binRawRegion,
  sampledReductionLevels,
  syntheticBinBp,
  syntheticCandidateLevels,
} from './syntheticTiers.ts'
import { tierSpanRange } from './tierSpanRange.ts'

interface Rec {
  start: number
  end: number
  score: number
}

function bin(
  records: Rec[],
  regionStart: number,
  regionEnd: number,
  b: number,
) {
  const out = binRawRegion(
    Int32Array.from(records, r => r.start),
    Int32Array.from(records, r => r.end),
    Float32Array.from(records, r => r.score),
    0,
    records.length,
    regionStart,
    regionEnd,
    b,
  )
  return Array.from({ length: out.count }, (_, i) => ({
    start: out.starts[i]!,
    end: out.ends[i]!,
    score: out.scores[i]!,
    min: out.summary?.minScores[i],
    max: out.summary?.maxScores[i],
  }))
}

// Every base as its own sample: the mean over covered bases, the extremes, and
// the covered extent per bin, then identical neighbours merged and the rows
// outside the region dropped.
function perBaseOracle(
  records: Rec[],
  regionStart: number,
  regionEnd: number,
  b: number,
) {
  const extent = binAlignedExtent(regionStart, regionEnd, b)
  const rows: {
    start: number
    end: number
    score: number
    min: number
    max: number
  }[] = []
  let lo = 0
  for (let bs = extent.start; bs < extent.end; bs += b) {
    while (lo < records.length && records[lo]!.end <= bs) {
      lo++
    }
    let sum = 0
    let count = 0
    let min = Infinity
    let max = -Infinity
    let first = -1
    let last = -1
    for (let i = lo; i < records.length && records[i]!.start < bs + b; i++) {
      const r = records[i]!
      if (Number.isNaN(r.score)) {
        continue
      }
      for (let p = Math.max(r.start, bs); p < Math.min(r.end, bs + b); p++) {
        sum += r.score
        count++
        min = Math.min(min, r.score)
        max = Math.max(max, r.score)
        first = first < 0 ? p : first
        last = p
      }
    }
    if (count) {
      const row = {
        start: first,
        end: last + 1,
        score: Math.fround(min === max ? min : sum / count),
        min,
        max,
      }
      const prev = rows.at(-1)
      if (
        prev?.end === row.start &&
        prev.score === row.score &&
        prev.min === row.min &&
        prev.max === row.max
      ) {
        prev.end = row.end
      } else {
        rows.push(row)
      }
    }
  }
  return rows.filter(r => r.end > regionStart && r.start < regionEnd)
}

function randomRecords(seed: number, count: number, maxSpan: number) {
  let state = seed
  const rand = () => {
    state = (state * 1103515245 + 12345) % 2 ** 31
    return state / 2 ** 31
  }
  const records: Rec[] = []
  let pos = Math.floor(rand() * 20)
  for (let i = 0; i < count; i++) {
    const start = pos + (rand() < 0.3 ? Math.floor(rand() * 30) : 0)
    const end = start + 1 + Math.floor(rand() * maxSpan)
    records.push({ start, end, score: Math.floor(rand() * 6) - 2 })
    pos = end
  }
  return records
}

describe('syntheticCandidateLevels', () => {
  test('two power-of-two tiers under the first level, coarsest at or above a quarter of it', () => {
    expect(syntheticCandidateLevels([640, 2560])).toEqual([64, 256])
    expect(syntheticCandidateLevels([304, 1216])).toEqual([32, 128])
    expect(syntheticCandidateLevels([3478, 13912])).toEqual([256, 1024])
    expect(syntheticCandidateLevels([1024])).toEqual([64, 256])
    expect(syntheticCandidateLevels([40, 160])).toEqual([4, 16])
  })

  test('no bin under 2bp, and none for a file without zoom levels', () => {
    expect(syntheticCandidateLevels([10, 40])).toEqual([4])
    expect(syntheticCandidateLevels([8])).toEqual([2])
    expect(syntheticCandidateLevels([4])).toEqual([])
    expect(syntheticCandidateLevels([])).toEqual([])
  })

  test('the zoom ranges tile from 0 to infinity, every tier holding at most two bins a pixel', () => {
    for (const fileLevels of [
      [640, 2560, 10240],
      [304, 1216],
      [10, 40, 160],
      [3478, 13912, 55648],
      [1584, 6336],
      [8, 32],
      [4, 16],
    ]) {
      const candidates = syntheticCandidateLevels(fileLevels)
      // all of them, or the coarse end where the fine bins save nothing
      for (const kept of [candidates, candidates.slice(1), []]) {
        const levels = [...kept, ...fileLevels]
        const first = fileLevels[0]!
        const ranges = new Map<number, [number, number]>()
        for (
          let basesPerSpan = 0.01;
          basesPerSpan < 1e6;
          basesPerSpan *= 1.01
        ) {
          const [lo, hi] = tierSpanRange(levels, basesPerSpan)
          expect(lo).toBeLessThanOrEqual(basesPerSpan)
          expect(basesPerSpan).toBeLessThan(hi)
          ranges.set(lo, [lo, hi])
          const b = syntheticBinBp(lo, first)
          if (b !== undefined) {
            expect(hi / b).toBeLessThanOrEqual(2)
            expect(b).toBeLessThan(first)
          }
        }
        const sorted = [...ranges.values()].sort((a, c) => a[0] - c[0])
        expect(sorted[0]![0]).toBe(0)
        expect(sorted.at(-1)![1]).toBe(Infinity)
        for (let i = 1; i < sorted.length; i++) {
          expect(sorted[i]![0]).toBe(sorted[i - 1]![1])
        }
        expect(sorted).toHaveLength(levels.length + 1)
      }
    }
  })

  test('a file level is never mistaken for a synthetic one', () => {
    expect(syntheticBinBp(0, 640)).toBeUndefined()
    expect(syntheticBinBp(128, 640)).toBe(256)
    expect(syntheticBinBp(320, 640)).toBeUndefined()
    expect(syntheticBinBp(0, Infinity)).toBeUndefined()
  })
})

describe('binRawRegion', () => {
  test('a row in every bin of the extent fills it, and still bins', () => {
    const records = Array.from({ length: 10 }, (_, i) => ({
      start: i * 10 + 1,
      end: i * 10 + 2,
      score: i,
    }))
    expect(bin(records, 0, 100, 10)).toEqual(
      records.map(r => ({ ...r, min: r.score, max: r.score })),
    )
  })

  test('a record crossing a boundary counts in each bin by its overlapping bases', () => {
    const records = [
      { start: 5, end: 15, score: 1 },
      { start: 15, end: 20, score: 3 },
      { start: 20, end: 21, score: 0 },
      { start: 21, end: 22, score: 0 },
      { start: 22, end: 23, score: 0 },
      { start: 23, end: 24, score: 0 },
    ]
    expect(bin(records, 0, 30, 10)).toEqual([
      { start: 5, end: 10, score: 1, min: 1, max: 1 },
      { start: 10, end: 20, score: 2, min: 1, max: 3 },
      { start: 20, end: 24, score: 0, min: 0, max: 0 },
    ])
  })

  test('the mean is over covered bases, so a sparse bin is not diluted', () => {
    const records = [
      { start: 0, end: 1, score: 4 },
      { start: 8, end: 9, score: 2 },
      { start: 29, end: 30, score: 7 },
      { start: 30, end: 31, score: 7 },
    ]
    expect(bin(records, 0, 40, 16)).toEqual([
      { start: 0, end: 9, score: 3, min: 2, max: 4 },
      { start: 29, end: 31, score: 7, min: 7, max: 7 },
    ])
  })

  test('a bin holding one record reproduces it, and empty bins emit nothing', () => {
    const records = [
      { start: 3, end: 5, score: 0.1 },
      { start: 5, end: 6, score: 0.2 },
      { start: 6, end: 7, score: 0.2 },
      { start: 7, end: 8, score: 0.2 },
      { start: 70, end: 71, score: 0.3 },
      { start: 200, end: 207, score: -0.7 },
    ]
    const rows = bin(records, 0, 256, 16)
    expect(rows).toEqual([
      {
        start: 3,
        end: 8,
        score: expect.any(Number),
        min: Math.fround(0.1),
        max: Math.fround(0.2),
      },
      {
        start: 70,
        end: 71,
        score: Math.fround(0.3),
        min: Math.fround(0.3),
        max: Math.fround(0.3),
      },
      {
        start: 200,
        end: 207,
        score: Math.fround(-0.7),
        min: Math.fround(-0.7),
        max: Math.fround(-0.7),
      },
    ])
    expect(rows[0]!.score).toBeCloseTo((0.1 * 2 + 0.2 * 3) / 5, 6)
  })

  test('NaN records cover nothing', () => {
    const records = [
      { start: 0, end: 4, score: Number.NaN },
      { start: 4, end: 8, score: 2 },
      { start: 16, end: 32, score: Number.NaN },
      { start: 40, end: 41, score: 1 },
      { start: 41, end: 42, score: 1 },
    ]
    expect(bin(records, 0, 64, 16)).toEqual([
      { start: 4, end: 8, score: 2, min: 2, max: 2 },
      { start: 40, end: 42, score: 1, min: 1, max: 1 },
    ])
  })

  test('records past 2^31 bin as the same records below it do, in the wrapped positions bbi uses', () => {
    const at = 2_500_000_000 - (2_500_000_000 % 64)
    const records = randomRecords(3, 200, 20)
    const end = records.at(-1)!.end
    const far = records.map(r => ({
      ...r,
      start: r.start + at,
      end: r.end + at,
    }))
    const near = bin(records, 37, end - 53, 32)
    expect(near.length).toBeGreaterThan(10)
    expect(
      bin(far, at + 37, at + end - 53, 32).map(r => ({
        ...r,
        start: (r.start >>> 0) - at,
        end: (r.end >>> 0) - at,
      })),
    ).toEqual(near)
  })

  test('a long record stays one row across the bins it fills', () => {
    const records = [
      { start: 0, end: 1, score: 1 },
      { start: 1, end: 2, score: 2 },
      { start: 2, end: 3, score: 1 },
      { start: 3, end: 4, score: 2 },
      { start: 150, end: 350, score: 5 },
      { start: 400, end: 401, score: 1 },
      { start: 401, end: 402, score: 3 },
      { start: 402, end: 403, score: 1 },
      { start: 403, end: 404, score: 3 },
    ]
    expect(bin(records, 0, 500, 100)).toEqual([
      { start: 0, end: 4, score: 1.5, min: 1, max: 2 },
      { start: 150, end: 350, score: 5, min: 5, max: 5 },
      { start: 400, end: 404, score: 2, min: 1, max: 3 },
    ])
  })

  // sampledReductionLevels keeps a bin this fine off 50bp records; handed
  // one anyway, the rows are still exact, only more of them
  test('records coarser than the bin still bin exactly, whole bins as runs', () => {
    const records = Array.from({ length: 4 }, (_, i) => ({
      start: i * 50,
      end: i * 50 + 50,
      score: i,
    }))
    expect(bin(records, 0, 200, 32)).toEqual([
      { start: 0, end: 32, score: 0, min: 0, max: 0 },
      { start: 32, end: 64, score: Math.fround(14 / 32), min: 0, max: 1 },
      { start: 64, end: 96, score: 1, min: 1, max: 1 },
      { start: 96, end: 128, score: Math.fround(60 / 32), min: 1, max: 2 },
      { start: 128, end: 160, score: Math.fround(74 / 32), min: 2, max: 3 },
      { start: 160, end: 200, score: 3, min: 3, max: 3 },
    ])
  })

  test("an edge bin's data outside the region is dropped, and a row reaching into it keeps the whole bin's values", () => {
    const records = [
      { start: 2, end: 3, score: 9 },
      { start: 4, end: 5, score: 1 },
      { start: 20, end: 21, score: 4 },
      { start: 38, end: 39, score: 5 },
      { start: 45, end: 46, score: 7 },
    ]
    expect(bin(records, 15, 40, 16)).toEqual([
      { start: 20, end: 21, score: 4, min: 4, max: 4 },
      { start: 38, end: 46, score: 6, min: 5, max: 7 },
    ])
    expect(bin(records, 4, 30, 16)).toEqual([
      { start: 2, end: 5, score: 5, min: 1, max: 9 },
      { start: 20, end: 21, score: 4, min: 4, max: 4 },
    ])
    expect(bin(records, 6, 12, 16)).toEqual([])
  })

  test('matches a per-base oracle on random records of mixed spans', () => {
    let binned = 0
    for (let seed = 1; seed < 60; seed++) {
      const records = randomRecords(seed, 300, seed % 3 === 0 ? 40 : 4)
      const end = records.at(-1)!.end
      for (const b of [2, 8, 32, 128]) {
        for (const [rs, re] of [
          [0, end],
          [37, end - 53],
        ] as const) {
          const extent = binAlignedExtent(rs, re, b)
          const fetched = records.filter(
            r => r.end > extent.start && r.start < extent.end,
          )
          const rows = bin(fetched, rs, re, b)
          binned++
          expect(rows).toEqual(perBaseOracle(records, rs, re, b))
        }
      }
    }
    expect(binned).toBeGreaterThan(100)
  })

  test("an edge bin's row doesn't depend on where the region starts", () => {
    const records = randomRecords(7, 400, 3)
    const end = records.at(-1)!.end
    const whole = bin(records, 0, end, 32)
    const inner = bin(records, 101, end - 99, 32)
    expect(inner.length).toBeGreaterThan(10)
    const key = (r: (typeof whole)[number]) => JSON.stringify(r)
    const wholeKeys = new Set(whole.map(key))
    for (const row of inner.slice(1, -1)) {
      expect(wholeKeys.has(key(row))).toBe(true)
    }
    expect(key(inner[0]!)).toBe(key(whole.find(r => r.start >= 96)!))
  })

  test('1bp records binned at 2bp keep the base mean at the finest synthetic tier', () => {
    const records = Array.from({ length: 64 }, (_, i) => ({
      start: i,
      end: i + 1,
      score: Math.fround(Math.sin(i)),
    }))
    const rows = bin(records, 0, 64, 2)
    expect(rows).toHaveLength(32)
    rows.forEach((row, k) => {
      expect(row.start).toBe(k * 2)
      expect(row.score).toBeCloseTo(
        (records[k * 2]!.score + records[k * 2 + 1]!.score) / 2,
        6,
      )
    })
  })
})

interface FakeBlock {
  refId: number
  records: Rec[]
}

const NODE_ITEMS = 256
const LEAF_BYTES = 4 + NODE_ITEMS * 32
const INDEX_START = 1000

function rangeOf(blocks: FakeBlock[]) {
  const first = blocks[0]!
  const last = blocks.at(-1)!
  return [
    first.refId,
    first.records[0]!.start,
    last.refId,
    last.records.at(-1)!.end,
  ]
}

// A raw index over `blocks` as UCSC's tools lay one out: `itemsPerNode` to a
// node, each level's nodes in a row after the level above, a node taking the
// room of `blockSize` items however few it holds. The bbi over it answers a
// region from the records, and only a query that picks the raw section.
function fakeSource({
  blocks,
  refNames = ['chr1'],
  fileLevels,
  blockSize = NODE_ITEMS,
  itemsPerNode = blockSize,
  blockBytes = 5000,
  indexStart = INDEX_START,
}: {
  blocks: FakeBlock[]
  refNames?: string[]
  fileLevels: number[]
  blockSize?: number
  itemsPerNode?: number
  blockBytes?: number
  indexStart?: number
}) {
  const levels: FakeBlock[][][] = [blocks.map(b => [b])]
  while (levels[0]!.length > itemsPerNode || levels.length === 1) {
    const below = levels[0]!
    levels.unshift(
      Array.from({ length: Math.ceil(below.length / itemsPerNode) }, (_, i) =>
        below.slice(i * itemsPerNode, (i + 1) * itemsPerNode).flat(),
      ),
    )
    if (levels[0]!.length === 1) {
      break
    }
  }
  if (levels[0]!.length > 1) {
    levels.unshift([blocks])
  }
  const nodeLevels = levels.slice(0, -1)
  const nodeBytesAt = (depth: number) =>
    4 + blockSize * (depth === nodeLevels.length - 1 ? 32 : 24)
  const index = new Uint8Array(
    nodeLevels.reduce((n, l, depth) => n + l.length * nodeBytesAt(depth), 48),
  )
  const view = new DataView(index.buffer)
  view.setUint32(0, 0x2468ace0, true)
  view.setUint32(4, blockSize, true)
  let nodeAt = 48
  nodeLevels.forEach((level, depth) => {
    const isLeaf = depth === nodeLevels.length - 1
    const below = levels[depth + 1]!
    const belowAt = nodeAt + level.length * nodeBytesAt(depth)
    level.forEach((_, i) => {
      const items = below.slice(i * itemsPerNode, (i + 1) * itemsPerNode)
      view.setUint8(nodeAt, isLeaf ? 1 : 0)
      view.setUint16(nodeAt + 2, items.length, true)
      items.forEach((item, j) => {
        const p = nodeAt + 4 + j * (isLeaf ? 32 : 24)
        const nth = i * itemsPerNode + j
        rangeOf(item).forEach((n, k) => {
          view.setUint32(p + k * 4, n, true)
        })
        const offset = isLeaf
          ? nth * blockBytes
          : indexStart + belowAt + nth * nodeBytesAt(depth + 1)
        view.setUint32(p + 16, offset % 2 ** 32, true)
        view.setUint32(p + 20, Math.floor(offset / 2 ** 32), true)
        if (isLeaf) {
          view.setUint32(p + 24, blockBytes, true)
        }
      })
      nodeAt += nodeBytesAt(depth)
    })
  })

  const firstLevel = Math.min(...fileLevels)
  const indexReads: number[] = []
  const queries: { refName: string; start: number; end: number }[][] = []
  const source: Parameters<typeof sampledReductionLevels>[0] = {
    fileLevels,
    firstLevel,
    filehandle: {
      read: async (length, position, opts) => {
        opts?.signal?.throwIfAborted()
        indexReads.push(length)
        return index.slice(
          position - indexStart,
          position - indexStart + length,
        )
      },
    },
    header: {
      unzoomedIndexOffset: indexStart,
      refsByNumber: refNames.map((name, id) => ({ name, id, length: 2 ** 32 })),
    },
    bigwig: {
      getFeaturesAsArraysMulti: async (regions, opts) => {
        opts?.signal?.throwIfAborted()
        if (2 * (opts?.basesPerSpan ?? 0) >= firstLevel) {
          throw new Error('the sample read a zoom level')
        }
        queries.push(regions)
        const found = regions.map(({ refName, start, end }) =>
          blocks
            .filter(b => refNames[b.refId] === refName)
            .flatMap(b => b.records)
            .filter(r => r.start < end && r.end > start),
        )
        const records = found.flat()
        const regionOffsets = [0]
        for (const f of found) {
          regionOffsets.push(regionOffsets.at(-1)! + f.length)
        }
        return {
          starts: Int32Array.from(records, r => r.start),
          ends: Int32Array.from(records, r => r.end),
          scores: Float32Array.from(records, r => r.score),
          regionOffsets,
          isSummary: false,
        }
      },
    },
  }
  return { source, indexReads, queries }
}

// `count` contiguous records from `from`, no two neighbours alike
function contiguous(count: number, span: number, from = 0): Rec[] {
  return Array.from({ length: count }, (_, i) => ({
    start: from + i * span,
    end: from + (i + 1) * span,
    score: Math.sin(i),
  }))
}

function blocksOf(count: number, perBlock: number, span: number): FakeBlock[] {
  return Array.from({ length: count }, (_, i) => ({
    refId: 0,
    records: contiguous(perBlock, span, i * perBlock * span),
  }))
}

describe('sampledReductionLevels', () => {
  test.each([
    { fileLevels: [640, 2560], span: 1, kept: [64, 256] },
    { fileLevels: [304, 1216], span: 29, kept: [128] },
    { fileLevels: [1584, 6336], span: 100, kept: [512] },
    { fileLevels: [3478, 13912], span: 100, kept: [256, 1024] },
    { fileLevels: [15728], span: 980, kept: [4096] },
    { fileLevels: [640], span: 200, kept: [] },
  ])(
    '$span bp records under a $fileLevels.0 bp level keep the bins that halve them: $kept',
    async ({ fileLevels, span, kept }) => {
      const { source } = fakeSource({
        blocks: blocksOf(4, 1000, span),
        fileLevels,
      })
      expect(await sampledReductionLevels(source)).toEqual(kept)
    },
  )

  test.each([
    { from: 0, count: 100, refs: 1 },
    { from: 16, count: 100, refs: 1 },
    { from: 32, count: 101, refs: 1 },
    { from: 48, count: 101, refs: 1 },
    { from: 48, count: 100, refs: 2 },
  ])(
    'a bin of exactly two records is kept over $count of them from $from bp on $refs refs',
    async ({ from, count, refs }) => {
      const refNames = ['chr1', 'chr2'].slice(0, refs)
      const { source } = fakeSource({
        blocks: refNames.map((_, refId) => ({
          refId,
          records: contiguous(count, 32, from),
        })),
        refNames,
        fileLevels: [640],
      })
      expect(await sampledReductionLevels(source)).toEqual([64, 256])
    },
  )

  // ENCFF826FLP.bw: the mean span read 10,775bp where the file's is 115, and a
  // 1500px view shipped 19,188 rows for 602
  test('a record spanning a centromere leaves the bins its neighbours fill', async () => {
    const gap = { start: 0, end: 16_102_262, score: 0 }
    const { source } = fakeSource({
      blocks: [{ refId: 0, records: [gap, ...contiguous(1000, 50, gap.end)] }],
      fileLevels: [1346],
    })
    expect(await sampledReductionLevels(source)).toEqual([128, 512])
  })

  test('records with gaps between them keep no bin that saves no rows', async () => {
    const { source } = fakeSource({
      blocks: [
        {
          refId: 0,
          records: Array.from({ length: 500 }, (_, i) => ({
            start: i * 400,
            end: i * 400 + 1,
            score: i,
          })),
        },
      ],
      fileLevels: [640],
    })
    expect(await sampledReductionLevels(source)).toEqual([])
  })

  test("a leaf in the index's first bytes costs one index read, and its blocks one data read of 64 KiB", async () => {
    // five leaves, three of them in the first 32 KiB: the middle one of those,
    // from its middle block, 13 blocks of 5000 bytes
    const { source, indexReads, queries } = fakeSource({
      blocks: blocksOf(5 * NODE_ITEMS, 10, 1),
      fileLevels: [640],
    })
    expect(await sampledReductionLevels(source)).toEqual([64, 256])
    const from = (NODE_ITEMS + NODE_ITEMS / 2) * 10
    expect(indexReads).toEqual([32 * 1024])
    expect(queries).toEqual([
      [{ refName: 'chr1', start: from, end: from + 13 * 10 }],
    ])
  })

  test("a small file is sampled whole, not from its middle block's small contig on", async () => {
    const { source, queries } = fakeSource({
      blocks: [
        { refId: 0, records: contiguous(500, 100) },
        { refId: 1, records: contiguous(20, 100) },
      ],
      refNames: ['ctgA', 'ctgB'],
      fileLevels: [1584],
    })
    expect(await sampledReductionLevels(source)).toEqual([512])
    expect(queries).toEqual([
      [
        { refName: 'ctgA', start: 0, end: 50_000 },
        { refName: 'ctgB', start: 0, end: 2000 },
      ],
    ])
  })

  test('a deeper index past 4 GB reads the one leaf it descends to', async () => {
    // the root and five of its ten children, over 50 leaves: the twenty-fifth
    const { source, indexReads, queries } = fakeSource({
      blocks: blocksOf(1000, 100, 1),
      fileLevels: [640],
      itemsPerNode: 10,
      indexStart: 5_000_000_000,
    })
    expect(await sampledReductionLevels(source)).toEqual([64, 256])
    expect(indexReads).toEqual([32 * 1024, LEAF_BYTES])
    expect(queries).toEqual([[{ refName: 'chr1', start: 24_000, end: 25_000 }]])
  })

  // bedGraphToBigWig fills leaves in order, so a file of 257 blocks has a leaf
  // of 256 and a leaf of one
  test.each([
    { level: 'leaf', blocks: 256, itemsPerNode: 256, blockSize: 256 },
    { level: 'inner node', blocks: 100, itemsPerNode: 10, blockSize: 256 },
    {
      level: 'leaf not held',
      blocks: 1024,
      itemsPerNode: 1024,
      blockSize: 1024,
    },
  ])(
    'the last $level, holding only a trailing scaffold, is not the sample',
    async ({ blocks, itemsPerNode, blockSize }) => {
      const { source, queries } = fakeSource({
        blocks: [
          ...blocksOf(blocks, 100, 1),
          { refId: 1, records: contiguous(20, 1000) },
        ],
        refNames: ['chr1', 'chrUn'],
        fileLevels: [640],
        itemsPerNode,
        blockSize,
      })
      expect(await sampledReductionLevels(source)).toEqual([64, 256])
      expect(queries[0]!.map(r => r.refName)).toEqual(['chr1'])
    },
  )

  test('scaffolds of one record each keep no bin, since binning saves no row', async () => {
    const refNames = Array.from({ length: 200 }, (_, i) => `scaffold${i}`)
    const { source } = fakeSource({
      blocks: refNames.map((_, refId) => ({
        refId,
        records: [{ start: 0, end: 10, score: refId }],
      })),
      refNames,
      fileLevels: [640],
      blockBytes: 100,
    })
    expect(await sampledReductionLevels(source)).toEqual([])
  })

  test('data past 2^31 is sampled as data below it is', async () => {
    const { source } = fakeSource({
      blocks: [{ refId: 0, records: contiguous(1000, 100, 2_500_000_000) }],
      fileLevels: [1584],
    })
    expect(await sampledReductionLevels(source)).toEqual([512])
  })

  test('an abort stops it before the index, the leaf and the data', async () => {
    const abortedAfter = async (reads: number) => {
      const controller = new AbortController()
      const { source, indexReads, queries } = fakeSource({
        blocks: blocksOf(1000, 100, 1),
        fileLevels: [640],
        itemsPerNode: 10,
      })
      const { read } = source.filehandle
      source.filehandle.read = async (...args) => {
        const bytes = await read(...args)
        if (indexReads.length === reads) {
          controller.abort()
        }
        return bytes
      }
      if (reads === 0) {
        controller.abort()
      }
      await expect(
        sampledReductionLevels(source, { signal: controller.signal }),
      ).rejects.toThrow(/abort/i)
      return [indexReads.length, queries.length]
    }
    expect(await abortedAfter(0)).toEqual([0, 0])
    expect(await abortedAfter(1)).toEqual([1, 0])
    expect(await abortedAfter(2)).toEqual([2, 0])
  })

  test('scaffolds too small to sample alone are sampled together', async () => {
    const refNames = Array.from({ length: 40 }, (_, i) => `scaffold${i}`)
    const { source, queries } = fakeSource({
      blocks: refNames.map((_, refId) => ({
        refId,
        records: contiguous(20, 10),
      })),
      refNames,
      fileLevels: [640],
      blockBytes: 100,
    })
    expect(await sampledReductionLevels(source)).toEqual([64, 256])
    expect(queries[0]!.map(r => r.refName)).toEqual(refNames)
  })

  test('too few records, no blocks or no index keep no bin', async () => {
    const few = fakeSource({ blocks: blocksOf(1, 63, 1), fileLevels: [640] })
    expect(await sampledReductionLevels(few.source)).toEqual([])
    const { source, queries } = fakeSource({
      blocks: blocksOf(1, 100, 1),
      fileLevels: [640],
    })
    const empty = new Uint8Array(100)
    source.filehandle.read = async () => empty
    expect(await sampledReductionLevels(source)).toEqual([])
    new DataView(empty.buffer).setUint32(0, 0x2468ace0, true)
    expect(await sampledReductionLevels(source)).toEqual([])
    expect(queries).toEqual([])
  })
})

const COVERAGE =
  require.resolve('../../../../test_data/volvox/volvox-sorted.bam.coverage.bw')

describe('against a real file', () => {
  // Contiguous 1bp coverage summarised at 40bp: shift the records so bbi's
  // data-anchored summary bins land on 40bp boundaries, and each full summary
  // record is the bin binRawRegion computes.
  test("binning reproduces bbi's first zoom level wherever their bins coincide", async () => {
    const bw = new BigWig({ path: COVERAGE })
    const raw = await bw.getFeaturesAsArrays('ctgA', 0, 50001, {
      basesPerSpan: 1,
    })
    const zoom = await bw.getFeaturesAsArrays('ctgA', 0, 50001, {
      basesPerSpan: 20,
    })
    if (raw.isSummary || !zoom.isSummary) {
      throw new Error('expected the raw section and the 40bp level')
    }
    const offset = raw.starts[0]!
    const shifted = binRawRegion(
      raw.starts.map(s => s - offset),
      raw.ends.map(e => e - offset),
      raw.scores,
      0,
      raw.starts.length,
      0,
      raw.ends.at(-1)! - offset,
      40,
    )
    const byStart = new Map<number, number>()
    for (let i = 0; i < shifted.count; i++) {
      byStart.set(shifted.starts[i]! + offset, i)
    }
    let compared = 0
    for (let i = 0; i < zoom.starts.length; i++) {
      const j = byStart.get(zoom.starts[i]!)
      if (j === undefined || shifted.ends[j]! + offset !== zoom.ends[i]) {
        continue
      }
      expect(shifted.summary!.minScores[j]).toBe(zoom.minScores[i])
      expect(shifted.summary!.maxScores[j]).toBe(zoom.maxScores[i])
      expect(shifted.scores[j]).toBeCloseTo(zoom.scores[i]!, 4)
      compared++
    }
    expect(compared).toBeGreaterThan(1000)
  })

  test('the tiers either side of the first level carry the same signal and extremes', async () => {
    const adapter = new BigWigAdapter(
      configSchema.create({
        bigWigLocation: {
          localPath: COVERAGE,
          locationType: 'LocalPathLocation',
        },
      }),
    )
    const region = {
      refName: 'ctgA',
      start: 4000,
      end: 36000,
      assemblyName: 'v',
    }
    const [raw] = await adapter.getFeatureArrays([region], { bpPerPx: 1 })
    const [synthetic] = await adapter.getFeatureArrays([region], {
      bpPerPx: 19,
    })
    const [file] = await adapter.getFeatureArrays([region], {
      bpPerPx: 20,
    })
    expect(raw!.summary).toBeUndefined()
    expect(synthetic!.summary).toBeDefined()
    expect(synthetic!.count).toBeLessThan(raw!.count / 10)

    const integral = (a: typeof raw, lo: number, hi: number) => {
      let total = 0
      for (let i = 0; i < a!.count; i++) {
        const s = Math.max(a!.starts[i]!, lo)
        const e = Math.min(a!.ends[i]!, hi)
        total += e > s ? a!.scores[i]! * (e - s) : 0
      }
      return total
    }
    const extremes = (a: typeof raw, lo: number, hi: number) => {
      let min = Infinity
      let max = -Infinity
      for (let i = 0; i < a!.count; i++) {
        if (a!.ends[i]! > lo && a!.starts[i]! < hi) {
          min = Math.min(min, a!.summary?.minScores[i] ?? a!.scores[i]!)
          max = Math.max(max, a!.summary?.maxScores[i] ?? a!.scores[i]!)
        }
      }
      return [min, max]
    }
    // Whole 16bp bins and whole 40bp summary records, so each side counts
    // exactly the bases the raw section does
    const lo = 8002
    const hi = 32002
    const exact = integral(raw, lo, hi)
    expect(
      integral(synthetic, 8000, 32000) / integral(raw, 8000, 32000),
    ).toBeCloseTo(1, 5)
    expect(integral(file, lo, hi) / exact).toBeCloseTo(1, 5)
    expect(extremes(synthetic, 8000, 32000)).toEqual(extremes(raw, 8000, 32000))
    expect(extremes(file, lo, hi)).toEqual(extremes(raw, lo, hi))
  })

  test('two extents over one locus at one zoom read the same bins, and the same values where a merged row is cut', async () => {
    const adapter = new BigWigAdapter(
      configSchema.create({
        bigWigLocation: {
          localPath: COVERAGE,
          locationType: 'LocalPathLocation',
        },
      }),
    )
    const rowsAt = async (start: number, end: number, bpPerPx = 19) => {
      const [r] = await adapter.getFeatureArrays(
        [{ refName: 'ctgA', start, end, assemblyName: 'v' }],
        { bpPerPx },
      )
      return Array.from({ length: r!.count }, (_, i) => [
        r!.starts[i],
        r!.ends[i],
        r!.scores[i],
        r!.summary?.minScores[i],
        r!.summary?.maxScores[i],
      ])
    }
    const wide = await rowsAt(0, 20000)
    const narrow = await rowsAt(8003, 8005)
    const wholeRecord = await rowsAt(100, 101)
    expect(narrow).toHaveLength(1)
    expect(narrow[0]![3]).toBeDefined()
    expect(wide).toContainEqual(narrow[0])
    expect(wholeRecord).toHaveLength(1)
    expect(wide).toContainEqual(wholeRecord[0])

    // 4bp bins: identical bins over 20-40 merge into one row, which a fetch
    // extent starting at 28 cuts. Bins past the extent aren't known, so the
    // row bounds follow the fetch; the value at every base does not
    const merged = await rowsAt(0, 20000, 5)
    const cut = await rowsAt(30, 2000, 5)
    expect(merged).toContainEqual([20, 40, 5, 5, 5])
    expect(cut[0]).toEqual([28, 40, 5, 5, 5])
    const valueAt = (rows: typeof merged, base: number) =>
      rows.find(r => r[0]! <= base && base < r[1]!)?.slice(2)
    for (let base = 30; base < 2000; base++) {
      expect(valueAt(cut, base)).toEqual(valueAt(merged, base))
    }
  })

  test('the sample keeps a bin off data as coarse as it', async () => {
    const posneg = new BigWigAdapter(
      configSchema.create({
        bigWigLocation: {
          localPath:
            require.resolve('../../../../test_data/volvox/posneg_rw1.bw'),
          locationType: 'LocalPathLocation',
        },
      }),
    )
    const { fileLevels } = await posneg.setup()
    expect(fileLevels[0]).toBe(1584)
    expect(await sampledReductionLevels(await posneg.setup())).toEqual([512])
    expect(await posneg.getZoomRange({ bpPerPx: 100 })).toEqual({
      minBpPerPx: 0,
      maxBpPerPx: 256,
    })
    const [raw] = await posneg.getFeatureArrays(
      [{ refName: 'ctgA', start: 0, end: 50000, assemblyName: 'v' }],
      { bpPerPx: 100 },
    )
    expect(raw!.summary).toBeUndefined()
    expect(await posneg.getZoomRange({ bpPerPx: 300 })).toEqual({
      minBpPerPx: 256,
      maxBpPerPx: 792,
    })
  })

  test('a synthetic fetch declares the range its bins serve', async () => {
    const adapter = new BigWigAdapter(
      configSchema.create({
        bigWigLocation: {
          localPath: COVERAGE,
          locationType: 'LocalPathLocation',
        },
      }),
    )
    expect(await adapter.getZoomRange({ bpPerPx: 1 })).toEqual({
      minBpPerPx: 0,
      maxBpPerPx: 2,
    })
    expect(await adapter.getZoomRange({ bpPerPx: 5 })).toEqual({
      minBpPerPx: 2,
      maxBpPerPx: 8,
    })
    expect(await adapter.getZoomRange({ bpPerPx: 19 })).toEqual({
      minBpPerPx: 8,
      maxBpPerPx: 20,
    })
    expect(await adapter.getZoomRange({ bpPerPx: 10, resolution: 2 })).toEqual({
      minBpPerPx: 4,
      maxBpPerPx: 16,
    })
  })
})

// synthetic_tiers_a.bw backs the BigWig Tracks browser tests, drawn 1268px
// wide: ctgA:1001-17000 and ctgA:8001-13000
describe('the browser-test fixture', () => {
  const adapter = () =>
    new BigWigAdapter(
      configSchema.create({
        bigWigLocation: {
          localPath:
            require.resolve('../../../../test_data/volvox/synthetic_tiers_a.bw'),
          locationType: 'LocalPathLocation',
        },
      }),
    )

  test('1bp records under a 34bp first level keep both tiers', async () => {
    const bw = adapter()
    const source = await bw.setup()
    expect(source.fileLevels[0]).toBe(34)
    expect(await sampledReductionLevels(source)).toEqual([4, 16])
  })

  test.each([
    { start: 1000, end: 17000, bin: 16, range: [8, 17] },
    { start: 8000, end: 13000, bin: 4, range: [2, 8] },
  ])(
    'ctgA:$start-$end reads $bin bp bins',
    async ({ start, end, bin, range }) => {
      const bw = adapter()
      const bpPerPx = (end - start) / 1268
      expect(await bw.getZoomRange({ bpPerPx })).toEqual({
        minBpPerPx: range[0],
        maxBpPerPx: range[1],
      })
      const [rows] = await bw.getFeatureArrays(
        [{ refName: 'ctgA', start, end, assemblyName: 'volvox' }],
        { bpPerPx },
      )
      const { starts, ends, scores, summary, count } = rows!
      expect(count).toBeGreaterThan(0)
      // the data runs 1000-17000, off the 16bp grid at both ends
      const spans = Array.from(starts, (s, i) => ends[i]! - s).slice(1, -1)
      expect(starts.slice(1).every(s => s % bin === 0)).toBe(true)
      expect(spans.every(s => s % bin === 0)).toBe(true)
      expect(spans.filter(s => s === bin).length).toBeGreaterThan(count * 0.9)
      expect(Math.max(...summary!.maxScores)).toBe(120)
      expect(Math.min(...summary!.minScores)).toBe(-110)
      expect(Math.max(...scores)).toBeLessThan(120)
      expect(Math.min(...scores)).toBeGreaterThan(-110)
    },
  )
})
