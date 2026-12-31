import SyntenyFeature from './SyntenyFeature.ts'
import { clipFeatureToRegion } from './clipFeatureToRegion.ts'

import type { Feature, SimpleFeatureSerialized } from '@jbrowse/core/util'

// own axis 400 bp (M100 D50 M100 M150), mate axis 400 bp (M100 M100 I50 M150):
// D advances the record's own axis only, I the mate's only
const CIGAR = '100M50D100M50I150M'

function record(extra: Partial<SimpleFeatureSerialized> = {}) {
  return new SyntenyFeature({
    uniqueId: 'r1',
    refName: 'chr1',
    assemblyName: 'anchor',
    start: 1000,
    end: 1400,
    strand: 1,
    syntenyId: 7,
    identity: 0.98,
    numMatches: 350,
    mate: { refName: 'mchr1', assemblyName: 'mate', start: 5000, end: 5400 },
    ...extra,
  })
}

function mateOf(f: Feature) {
  return f.get('mate') as { start: number; end: number; refName: string }
}

function extents(f: Feature) {
  const mate = mateOf(f)
  return [f.get('start'), f.get('end'), mate.start, mate.end]
}

test('+ strand: a deletion straddling the window start is trimmed, an insertion at the window end is kept', () => {
  const inner = clipFeatureToRegion(record({ CIGAR }), {
    start: 1120,
    end: 1300,
  })[0]!
  expect(extents(inner)).toEqual([1120, 1300, 5100, 5300])
  const atInsertion = clipFeatureToRegion(record({ CIGAR }), {
    start: 1120,
    end: 1250,
  })[0]!
  expect(extents(atInsertion)).toEqual([1120, 1250, 5100, 5250])
})

test('keepAlignment hands each piece its own stretch of the alignment', () => {
  const unpack = (f: Feature) =>
    [...(f.get('alignmentOps') as Uint32Array)].map(
      w => `${w >>> 4}${'MIDNSHP=X'[w & 0xf]}`,
    )
  const [piece] = clipFeatureToRegion(
    record({ CIGAR }),
    { start: 1120, end: 1300 },
    undefined,
    true,
  )
  expect(extents(piece!)).toEqual([1120, 1300, 5100, 5300])
  expect(unpack(piece!)).toEqual(['30D', '100M', '50I', '50M'])
  expect(piece!.get('CIGAR')).toBeUndefined()
  const whole = clipFeatureToRegion(record({ CIGAR }), { start: 0, end: 9000 })
  expect(whole[0]!.get('alignmentOps')).toBeUndefined()
})

test('− strand: the mate runs from its far end', () => {
  const plus = clipFeatureToRegion(record({ CIGAR }), {
    start: 1000,
    end: 1120,
  })[0]!
  expect(extents(plus)).toEqual([1000, 1120, 5000, 5100])
  const minus = clipFeatureToRegion(record({ CIGAR, strand: -1 }), {
    start: 1000,
    end: 1120,
  })[0]!
  expect(extents(minus)).toEqual([1000, 1120, 5300, 5400])
})

test('a coarse fold clips in proportion along its run', () => {
  const f = clipFeatureToRegion(
    record({
      start: 0,
      end: 1000,
      coarseCigar: '1000:2000M',
      mate: { refName: 'mchr1', assemblyName: 'mate', start: 0, end: 2000 },
    }),
    { start: 250, end: 500 },
  )[0]!
  expect(extents(f)).toEqual([250, 500, 500, 1000])
})

test('no alignment string: linear interpolation of the mate interval, strand honoured', () => {
  const mate = {
    refName: 'mchr1',
    assemblyName: 'mate',
    start: 10000,
    end: 12000,
  }
  const plus = clipFeatureToRegion(record({ start: 0, end: 1000, mate }), {
    start: 250,
    end: 500,
  })[0]!
  expect(extents(plus)).toEqual([250, 500, 10500, 11000])
  const minus = clipFeatureToRegion(
    record({ start: 0, end: 1000, mate, strand: -1 }),
    { start: 250, end: 500 },
  )[0]!
  expect(extents(minus)).toEqual([250, 500, 11000, 11500])
})

test('a record outside the window is dropped', () => {
  expect(
    clipFeatureToRegion(record({ CIGAR }), { start: 2000, end: 3000 }),
  ).toEqual([])
  expect(clipFeatureToRegion(record(), { start: 2000, end: 3000 })).toEqual([])
})

test('the piece keeps every field but the alignment strings, and a cut piece names the window in its ids', () => {
  const f = clipFeatureToRegion(record({ CIGAR, cs: ':100*ac' }), {
    start: 1120,
    end: 1300,
  })[0]!
  expect(f.id()).toBe('r1:1120-1300')
  expect(f.get('syntenyId')).toBe('7:1120-1300')
  expect(f.get('CIGAR')).toBeUndefined()
  expect(f.get('cs')).toBeUndefined()
  expect(f.get('identity')).toBe(0.98)
  expect(f.get('numMatches')).toBe(350)
  expect(f.get('strand')).toBe(1)
  expect(mateOf(f).refName).toBe('mchr1')
  const inside = clipFeatureToRegion(record({ CIGAR }), {
    start: 0,
    end: 5000,
  })[0]!
  expect(extents(inside)).toEqual([1000, 1400, 5000, 5400])
  expect(inside.id()).toBe('r1')
  expect(inside.get('CIGAR')).toBeUndefined()
})

// a display keys its click and its selection on these ids, and every pan past
// a fetch boundary asks for a different window
test('a record every window holds whole is one feature in all of them', () => {
  for (const splitAtGapBp of [undefined, 10_000]) {
    const pieces = [
      { start: 0, end: 5000 },
      { start: 500, end: 12_000 },
    ].map(window =>
      clipFeatureToRegion(record({ CIGAR }), window, splitAtGapBp),
    )
    expect(pieces.map(p => p.map(f => [f.id(), f.get('syntenyId')]))).toEqual([
      [['r1', '7']],
      [['r1', '7']],
    ])
  }
})

test('a feature with no mate is not a pairwise record and passes through', () => {
  const f = new SyntenyFeature({
    uniqueId: 'g',
    refName: 'chr1',
    start: 0,
    end: 10,
  })
  expect(clipFeatureToRegion(f, { start: 2, end: 4 })).toEqual([f])
})

test('an array record pairs no base with its mate and passes through whole, whatever the window and options', () => {
  const array = record({ type: 'array', hapWalks: 2.8, refWalks: 1 })
  for (const window of [
    { start: 1100, end: 1300 },
    { start: 900, end: 1200 },
  ]) {
    expect(clipFeatureToRegion(array, window)).toEqual([array])
    expect(clipFeatureToRegion(array, window, 10_000, true)).toEqual([array])
  }
})

// own axis 1000 + 25000 + 1000 + 200 + 500 bp, mate axis 1000 + 1000 + 500:
// one deletion past the 10 kb bound and one well under it
const GAPPED = '1000M25000D1000M200D500M'

function gapped(extra: Partial<SimpleFeatureSerialized> = {}) {
  return record({
    start: 100_000,
    end: 127_700,
    mate: { refName: 'mchr1', assemblyName: 'mate', start: 5000, end: 7500 },
    CIGAR: GAPPED,
    ...extra,
  })
}

test('splitAtGapBp: a record inside the window is cut at its large indel into runs numbered after its own id', () => {
  const window = { start: 0, end: 1_000_000 }
  const runs = clipFeatureToRegion(gapped(), window, 10_000)
  expect(runs.map(extents)).toEqual([
    [100_000, 101_000, 5000, 6000],
    [126_000, 127_700, 6000, 7500],
  ])
  expect(runs.map(f => f.id())).toEqual(['r1/0', 'r1/1'])
  expect(runs.map(f => f.get('syntenyId'))).toEqual(['7/0', '7/1'])
  expect(runs.map(f => f.get('recordId'))).toEqual(['r1', 'r1'])
  expect(runs.map(f => f.get('recordBp'))).toEqual([27_700, 27_700])
  expect(runs.map(f => f.get('recordCut'))).toEqual([undefined, undefined])
  expect(runs.every(f => f.get('CIGAR') === undefined)).toBe(true)
  expect(runs.every(f => f.get('identity') === 0.98)).toBe(true)
})

test('splitAtGapBp: a window over one run yields that run alone, still numbered by its place in the record, and the bound decides what is a gap', () => {
  const [first, ...rest] = clipFeatureToRegion(
    gapped(),
    { start: 100_500, end: 110_000 },
    10_000,
  )
  expect(rest).toEqual([])
  expect(extents(first!)).toEqual([100_500, 101_000, 5500, 6000])
  expect(first!.id()).toBe('r1:100500-110000/0')

  const unsplit = clipFeatureToRegion(
    gapped(),
    { start: 0, end: 1_000_000 },
    30_000,
  )
  expect(unsplit.map(extents)).toEqual([[100_000, 127_700, 5000, 7500]])
  expect(unsplit[0]!.id()).toBe('r1')
})

test('splitAtGapBp: a run the window holds whole says that its record goes on past it', () => {
  for (const window of [
    { start: 0, end: 110_000 },
    { start: 110_000, end: 1_000_000 },
  ]) {
    const [run, ...rest] = clipFeatureToRegion(gapped(), window, 10_000)
    expect(rest).toEqual([])
    expect(run!.get('recordCut')).toBe(true)
  }
})

test('splitAtGapBp: - strand runs walk the mate from its far end', () => {
  const runs = clipFeatureToRegion(
    gapped({ strand: -1 }),
    { start: 0, end: 1_000_000 },
    10_000,
  )
  expect(runs.map(extents)).toEqual([
    [100_000, 101_000, 6500, 7500],
    [126_000, 127_700, 5000, 6500],
  ])
  expect(runs.every(f => f.get('strand') === -1)).toBe(true)
})

test('splitAtGapBp: a window inside a deletion yields the deletion alone, on both axes, marked spansWindow', () => {
  const window = { start: 105_000, end: 120_000 }
  const [gap, ...rest] = clipFeatureToRegion(gapped(), window, 10_000)
  expect(rest).toEqual([])
  expect(extents(gap!)).toEqual([101_000, 126_000, 6000, 6000])
  expect(gap!.get('spansWindow')).toBe(true)
  expect(gap!.get('recordId')).toBe('r1')
  const [reversed] = clipFeatureToRegion(gapped({ strand: -1 }), window, 10_000)
  expect(extents(reversed!)).toEqual([101_000, 126_000, 6500, 6500])
})

test('splitAtGapBp: a window inside a deletion under the bound yields the whole deletion too', () => {
  const small = (extra: Partial<SimpleFeatureSerialized> = {}) =>
    record({ end: 6700, CIGAR: '100M5000D3I100M200D300M', ...extra })
  const cut = (feature: Feature, start: number, end: number) =>
    clipFeatureToRegion(feature, { start, end }, 10_000, true)
  const [gap, ...rest] = cut(small(), 2000, 3000)
  expect(rest).toEqual([])
  expect(gap!.get('spansWindow')).toBe(true)
  expect(gap!.get('alignmentOps')).toBeUndefined()
  expect(extents(gap!)).toEqual([1100, 6100, 5100, 5103])
  expect(gap!.id()).toBe('r1:2000-3000/spanned')
  expect(extents(cut(small({ strand: -1 }), 1100, 6100)[0]!)).toEqual([
    1100, 6100, 5297, 5300,
  ])
  // one paired base in the window is a placement, not a deletion across it
  const [piece] = cut(small(), 1099, 3000)
  expect(piece!.get('spansWindow')).toBeUndefined()
  // past the record's last base there is no deletion to state
  expect(cut(small(), 6800, 6900)).toEqual([])
})

test('splitAtGapBp with keepAlignment: a gap over the window’s edge stays on the piece beside it, up to the edge', () => {
  const unpack = (f: Feature) =>
    [...(f.get('alignmentOps') as Uint32Array)]
      .map(w => `${w >>> 4}${'MIDNSHP=X'[w & 0xf]}`)
      .join('')
  const over = (start: number, end: number, strand = 1) =>
    clipFeatureToRegion(
      gapped({
        strand,
        end: 127_500,
        CIGAR: '1000M200I25000D1500M',
        mate: {
          refName: 'mchr1',
          assemblyName: 'mate',
          start: 5000,
          end: 7700,
        },
      }),
      { start, end },
      10_000,
      true,
    ).map(f => [f.id(), ...extents(f), unpack(f)])
  expect(over(0, 110_000)).toEqual([
    ['r1/0', 100_000, 110_000, 5000, 6200, '1000M200I9000D'],
  ])
  expect(over(0, 110_000, -1)).toEqual([
    ['r1/0', 100_000, 110_000, 6500, 7700, '1000M200I9000D'],
  ])
  expect(over(110_000, 1_000_000)).toEqual([
    ['r1/1', 110_000, 127_500, 6200, 7700, '16000D1500M'],
  ])
  // the gap between two pieces is on both
  expect(over(0, 1_000_000).map(piece => piece.at(-1))).toEqual([
    '1000M200I25000D',
    '200I25000D1500M',
  ])
  // an insertion on the edge two windows share is the second's
  expect(over(0, 101_000)).toEqual([
    ['r1/0', 100_000, 101_000, 5000, 6000, '1000M'],
  ])
  expect(over(0, 101_000, -1)).toEqual([
    ['r1/0', 100_000, 101_000, 6700, 7700, '1000M'],
  ])
})

test('splitAtGapBp with keepAlignment: the gap beside a coarse run, a match with a length on each axis, is as beside any other', () => {
  const pieces = (strand: number) =>
    clipFeatureToRegion(
      new SyntenyFeature({
        uniqueId: 'r1',
        refName: 'chr1',
        assemblyName: 'query',
        start: 0,
        end: 27_000,
        strand,
        coarseCigar: '1000:900M20I25000D1000:1100M',
        mate: { refName: 'm', assemblyName: 'mate', start: 0, end: 2020 },
      }),
      { start: 0, end: 27_000 },
      10_000,
      true,
    ).map(extents)
  expect(pieces(1)).toEqual([
    [0, 26_000, 0, 920],
    [1000, 27_000, 900, 2020],
  ])
  expect(pieces(-1)).toEqual([
    [0, 26_000, 1100, 2020],
    [1000, 27_000, 0, 1120],
  ])
})

test('splitAtGapBp: a record with no alignment string is one run', () => {
  expect(
    clipFeatureToRegion(record(), { start: 0, end: 5000 }, 10_000).map(extents),
  ).toEqual([[1000, 1400, 5000, 5400]])
})

test('a recordId the source already carries stays', () => {
  const [piece] = clipFeatureToRegion(record({ recordId: 919 }), {
    start: 1000,
    end: 1400,
  })
  expect(piece!.get('recordId')).toBe(919)
})

test('a record already marked spansWindow passes through whole', () => {
  const gap = record({ spansWindow: true })
  expect(
    clipFeatureToRegion(gap, { start: 1100, end: 1200 }, 10_000, true),
  ).toEqual([gap])
})
