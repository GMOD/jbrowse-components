import { parseCigar2Typed, parseCoarseCigar } from '@jbrowse/cigar-utils'

import { buildBpRegionIndex } from './bpRegionIndex.ts'
import { placeBlockInRegions } from './placeBlockInRegions.ts'

import type { Region } from '@jbrowse/core/util'

const region = (refName: string, start: number, end: number) => ({
  assemblyName: 'a',
  refName,
  start,
  end,
})
const index = (...displayedRegions: Region[]) =>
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

const EVERYWHERE = { lo: 0, hi: Infinity }

interface PlaceArgs {
  own: Region[]
  mate: Region[]
  cigar?: string
  strand?: number
  block?: typeof BLOCK
  window?: { lo: number; hi: number }
}

function placeAll({
  own,
  mate,
  cigar = CIGAR,
  strand = 1,
  block = BLOCK,
  window = EVERYWHERE,
}: PlaceArgs) {
  return placeBlockInRegions({
    ownIndex: index(...own),
    mateIndex: index(...mate),
    refName: 'q',
    mateRefName: 't',
    strand,
    window,
    getOps: () => parseCigar2Typed(cigar),
    ...block,
  })
}

function place(args: PlaceArgs) {
  const placed = placeAll(args)
  expect(placed).toHaveLength(1)
  return placed[0]!
}

const spans = ({ start, end, mateStart, mateEnd }: typeof BLOCK) => ({
  start,
  end,
  mateStart,
  mateEnd,
})

test('a block both regions hold is left alone and its CIGAR unread', () => {
  const getOps = jest.fn()
  const [placed] = placeBlockInRegions({
    ownIndex: index(region('q', 0, 200000)),
    mateIndex: index(region('t', 0, 100000)),
    refName: 'q',
    mateRefName: 't',
    strand: 1,
    window: EVERYWHERE,
    getOps,
    ...BLOCK,
  })
  expect(placed).toMatchObject(BLOCK)
  expect(placed!.entries).toBeDefined()
  expect(placed!.ops).toBeUndefined()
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
  const [placed] = placeBlockInRegions({
    ownIndex: index(region('q', 0, 1000)),
    mateIndex: index(region('t', 100, 250)),
    refName: 'q',
    mateRefName: 't',
    strand: 1,
    window: EVERYWHERE,
    getOps: () => parseCoarseCigar('1000:500M'),
    start: 0,
    end: 1000,
    mateStart: 0,
    mateEnd: 500,
  })
  expect(spans(placed!)).toEqual({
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

describe('a block over several regions', () => {
  // own span, mate span, and the displayed region each is drawn in
  const parts = (args: PlaceArgs) =>
    placeAll(args).map(p => [
      [p.start, p.end, p.entries?.own.index],
      [p.mateStart, p.mateEnd, p.entries?.mate.index],
    ])

  test('draws once per pair of regions the CIGAR connects', () => {
    expect(
      parts({
        own: [
          region('q', 0, 5000),
          region('q', 50000, 60000),
          region('q', 120000, 130000),
        ],
        // the first is met by both outer slices, the second by neither
        mate: [region('t', 1000, 25000), region('t', 60000, 65000)],
      }),
    ).toEqual([
      [
        [1000, 5000, 0],
        [1000, 5000, 0],
      ],
      // inside the deletion: the block passes over it and aligns nothing
      [
        [50000, 60000, 1],
        [10000, 10000, 0],
      ],
      [
        [120000, 125000, 2],
        [20000, 25000, 0],
      ],
    ])
  })

  test('answers a slice whose mate no region shows with no entries', () => {
    expect(
      parts({
        own: [region('q', 0, 5000), region('q', 120000, 130000)],
        mate: [region('t', 0, 5000)],
      }),
    ).toEqual([
      [
        [0, 5000, 0],
        [0, 5000, 0],
      ],
      [
        [120000, 130000, undefined],
        [20000, 30000, undefined],
      ],
    ])
  })

  test('draws a locus displayed twice in both', () => {
    expect(
      parts({
        own: [region('q', 0, 200000), region('q', 1000, 2000)],
        mate: [region('t', 0, 100000)],
      }),
    ).toEqual([
      [
        [0, 200000, 0],
        [0, 100000, 0],
      ],
      [
        [1000, 2000, 1],
        [1000, 2000, 0],
      ],
    ])
  })

  test('with no alignment string, draws each pair its straight line crosses', () => {
    expect(
      parts({
        own: [region('q', 0, 20000), region('q', 100000, 150000)],
        // the line leaves t:0-10000 where q leaves its first slice
        mate: [region('t', 0, 10000), region('t', 10000, 62500)],
        cigar: '',
      }),
    ).toEqual([
      [
        [0, 20000, 0],
        [0, 10000, 0],
      ],
      [
        [100000, 125000, 1],
        [50000, 62500, 1],
      ],
    ])
  })
})

describe('a block many times wider than the window', () => {
  const CHAIN = { start: 0, end: 300000, mateStart: 0, mateEnd: 300000 }
  const inWindow = (
    own: Region[],
    lo: number,
    hi: number,
    block: Partial<PlaceArgs> = {},
  ) =>
    placeAll({
      own,
      mate: [region('t', 0, 300000)],
      cigar: '300000M',
      block: CHAIN,
      window: { lo, hi },
      ...block,
    }).map(p => [p.start, p.end])

  test('is cut to it', () => {
    expect(inWindow([region('q', 0, 300000)], 1000, 1100)).toEqual([
      [1000, 1100],
    ])
  })

  test('is cut on the mirrored bp of a reversed region', () => {
    expect(
      inWindow([{ ...region('q', 0, 300000), reversed: true }], 1000, 1100),
    ).toEqual([[298900, 299000]])
  })

  test('is cut in each region the window spans, and leaves out the others', () => {
    const own = [
      region('q', 0, 1000),
      region('q', 200000, 201000),
      region('q', 250000, 251000),
    ]
    expect(inWindow(own, 1400, 1500)).toEqual([[200400, 200500]])
    expect(inWindow(own, 900, 1500)).toEqual([
      [900, 1000],
      [200000, 200500],
    ])
  })

  // fetched from the mate axis, so nothing on this one bounds it
  test('keeps its regions where the window shows none of it', () => {
    expect(inWindow([region('q', 0, 1000)], 50000, 50100)).toEqual([[0, 1000]])
  })

  test('widens a sub-bp sliver of a region to a bp', () => {
    expect(inWindow([region('q', 0, 1000)], 999.6, 1500)).toEqual([[999, 1000]])
  })

  test('is cut through a coarse run, its mate in proportion', () => {
    const [placed] = placeBlockInRegions({
      ownIndex: index(region('q', 0, 300000)),
      mateIndex: index(region('t', 0, 150000)),
      refName: 'q',
      mateRefName: 't',
      strand: 1,
      window: { lo: 1000, hi: 1100 },
      getOps: () => parseCoarseCigar('300000:150000M'),
      ...CHAIN,
      mateEnd: 150000,
    })
    expect(spans(placed!)).toEqual({
      start: 1000,
      end: 1100,
      mateStart: 500,
      mateEnd: 550,
    })
  })
})
