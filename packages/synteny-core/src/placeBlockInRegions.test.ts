import { parseCigar2Typed, parseCoarseCigar } from '@jbrowse/cigar-utils'

import { buildBpRegionIndex } from './bpRegionIndex.ts'
import { placeBlockInRegions } from './placeBlockInRegions.ts'

const region = (refName: string, start: number, end: number) => ({
  assemblyName: 'a',
  refName,
  start,
  end,
})
const index = (...displayedRegions: ReturnType<typeof region>[]) =>
  buildBpRegionIndex({ bpPerPx: 1, displayedRegions })

// what the ops walk on each axis, which has to be the spans they are drawn over
function walked(ops: Uint32Array) {
  let own = 0
  let mate = 0
  for (const packed of ops) {
    const len = packed >>> 4
    const op = 'MIDN'[packed & 0xf]
    if (op !== 'I') {
      own += len
    }
    if (op === 'M' || op === 'I') {
      mate += len
    }
  }
  return { own, mate }
}

// 100 kb of deletion near one end, so the straight line between the corners is
// far off the alignment over most of the block
const CIGAR = '10000M100000D90000M'
const BLOCK = { start: 0, end: 200000, mateStart: 0, mateEnd: 100000 }

function place({
  own,
  mate,
  cigar = CIGAR,
  strand = 1,
  block = BLOCK,
}: {
  own: ReturnType<typeof region>[]
  mate: ReturnType<typeof region>[]
  cigar?: string
  strand?: number
  block?: typeof BLOCK
}) {
  return placeBlockInRegions({
    ownIndex: index(...own),
    mateIndex: index(...mate),
    refName: 'q',
    mateRefName: 't',
    strand,
    getOps: () => parseCigar2Typed(cigar),
    ...block,
  })
}

const spans = ({ start, end, mateStart, mateEnd }: typeof BLOCK) => ({
  start,
  end,
  mateStart,
  mateEnd,
})

test('a block both regions hold is left alone and its CIGAR unread', () => {
  const getOps = jest.fn()
  const placed = placeBlockInRegions({
    ownIndex: index(region('q', 0, 200000)),
    mateIndex: index(region('t', 0, 100000)),
    refName: 'q',
    mateRefName: 't',
    strand: 1,
    getOps,
    ...BLOCK,
  })
  expect(placed).toMatchObject(BLOCK)
  expect(placed.entries).toBeDefined()
  expect(placed.ops).toBeUndefined()
  expect(getOps).not.toHaveBeenCalled()
})

test('two regions the CIGAR pairs draw the block where it pairs them', () => {
  // proportion puts q:120000-130000 at t:60000-65000, off the mate region
  const placed = place({
    own: [region('q', 120000, 130000)],
    mate: [region('t', 20000, 30000)],
  })
  expect(placed.entries).toBeDefined()
  expect(spans(placed)).toEqual({
    start: 120000,
    end: 130000,
    mateStart: 20000,
    mateEnd: 30000,
  })
  expect(walked(placed.ops!)).toEqual({ own: 10000, mate: 10000 })
})

test('two regions only proportion pairs draw nothing', () => {
  const placed = place({
    own: [region('q', 120000, 130000)],
    mate: [region('t', 60000, 65000)],
  })
  expect(placed.entries).toBeUndefined()
  // where the shown part really goes, for the off-screen mark
  expect(placed).toMatchObject({ mateStart: 20000, mateEnd: 30000 })
})

test('the mate region cuts the block where the own region does not', () => {
  const placed = place({
    own: [region('q', 0, 200000)],
    mate: [region('t', 20000, 30000)],
  })
  expect(spans(placed)).toEqual({
    start: 120000,
    end: 130000,
    mateStart: 20000,
    mateEnd: 30000,
  })
})

test('a reverse-strand block is cut on its own pairing', () => {
  // the walk enters the mate at its end: q:120000 is t:80000
  const placed = place({
    own: [region('q', 120000, 130000)],
    mate: [region('t', 72000, 90000)],
    strand: -1,
  })
  expect(spans(placed)).toEqual({
    start: 120000,
    end: 128000,
    mateStart: 72000,
    mateEnd: 80000,
  })
  expect(walked(placed.ops!)).toEqual({ own: 8000, mate: 8000 })
})

test('an insertion crossing the mate region edge keeps the part inside', () => {
  const placed = place({
    own: [region('q', 0, 2000)],
    mate: [region('t', 0, 1500)],
    cigar: '1000M5000I1000M',
    block: { start: 0, end: 2000, mateStart: 0, mateEnd: 7000 },
  })
  expect(spans(placed)).toEqual({
    start: 0,
    end: 1000,
    mateStart: 0,
    mateEnd: 1500,
  })
  expect(walked(placed.ops!)).toEqual({ own: 1000, mate: 1500 })
})

test('the mate region is the one the shown part aligns to', () => {
  // t:40000-100000 overlaps the whole mate span most, and q:0-5000 is not there
  const placed = place({
    own: [region('q', 0, 5000)],
    mate: [region('t', 40000, 100000), region('t', 0, 20000)],
  })
  expect(placed.entries?.mate.index).toBe(1)
  expect(spans(placed)).toEqual({
    start: 0,
    end: 5000,
    mateStart: 0,
    mateEnd: 5000,
  })
})

test('a coarse fold is cut within its runs', () => {
  const placed = placeBlockInRegions({
    ownIndex: index(region('q', 0, 1000)),
    mateIndex: index(region('t', 100, 250)),
    refName: 'q',
    mateRefName: 't',
    strand: 1,
    getOps: () => parseCoarseCigar('1000:500M'),
    start: 0,
    end: 1000,
    mateStart: 0,
    mateEnd: 500,
  })
  expect(spans(placed)).toEqual({
    start: 200,
    end: 500,
    mateStart: 100,
    mateEnd: 250,
  })
})

test('a block with no alignment string is trimmed in proportion', () => {
  const placed = place({
    own: [region('q', 100000, 200000)],
    mate: [region('t', 0, 100000)],
    cigar: '',
  })
  expect(spans(placed)).toEqual({
    start: 100000,
    end: 200000,
    mateStart: 50000,
    mateEnd: 100000,
  })
  expect(placed.ops).toHaveLength(0)
})
