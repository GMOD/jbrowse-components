import { parseCigar2 } from '@jbrowse/cigar-utils'
import { SimpleFeature } from '@jbrowse/core/util'

import { groupFeatures, laneIndelsOf } from './layoutMultiWay.ts'
import { chainLength, laneProfiles, structureOrder } from './structureOrder.ts'

import type { AlignmentOpsById } from './alignmentOps.ts'

const chr1 = (start: number, end: number) => ({ refName: 'chr1', start, end })

/** the lanes' profiles over `shown`, or the whole stretch `features` reach over */
function profilesOf(
  features: SimpleFeature[],
  ops: AlignmentOpsById,
  shown = [
    {
      refName: features[0]!.get('refName'),
      start: Math.min(...features.map(f => f.get('start'))),
      end: Math.max(...features.map(f => f.get('end'))),
    },
  ],
) {
  return laneProfiles(features, groupFeatures(features), ops, { shown })
}

// three structures over chr1:0-12,000: the anchor's, a 4 kb deletion, and a
// 20 kb insertion at 6 kb
const shapes = {
  same: '12000=',
  deletion: '4000=4000D4000=',
  insertion: '6000=20000I6000=',
}

function stack(lanes: [string, keyof typeof shapes][]) {
  const features = lanes.map(
    ([lane]) =>
      new SimpleFeature({
        uniqueId: lane,
        refName: 'chr1',
        start: 0,
        end: 12_000,
        strand: 1,
        mate: { assemblyName: lane, refName: 'c', start: 0, end: 32_000 },
      }),
  )
  const ops = new Map(
    lanes.map(([lane, shape]) => [
      lane,
      Uint32Array.from(parseCigar2(shapes[shape])),
    ]),
  )
  return profilesOf(features, ops)
}

test('lanes of one structure sit together, the anchor-like ones first', () => {
  const order = structureOrder(
    stack([
      ['a', 'insertion'],
      ['b', 'deletion'],
      ['c', 'same'],
      ['d', 'insertion'],
      ['e', 'deletion'],
      ['f', 'same'],
    ]),
  )
  const shapeOf = { a: 'i', b: 'd', c: 's', d: 'i', e: 'd', f: 's' }
  const runs = order
    .map(l => shapeOf[l as keyof typeof shapeOf])
    .join('')
    .replaceAll(/(.)\1+/g, '$1')
  expect(runs).toHaveLength(3)
  expect(runs[0]).toBe('s')
})

test('of two lanes, the anchor-like one sits first', () => {
  expect(
    structureOrder(
      stack([
        ['a', 'deletion'],
        ['b', 'same'],
      ]),
    ),
  ).toEqual(['b', 'a'])
})

test('an insertion that split its record weighs what one inside a record does', () => {
  const piece = (
    id: string,
    start: number,
    end: number,
    mate: [number, number],
  ) =>
    new SimpleFeature({
      uniqueId: id,
      refName: 'chr1',
      start,
      end,
      strand: 1,
      mate: {
        assemblyName: 'split',
        refName: 'c',
        start: mate[0],
        end: mate[1],
      },
    })
  const split = profilesOf(
    [
      piece('l', 0, 6000, [0, 6000]),
      piece('r', 6000, 12_000, [26_000, 32_000]),
    ],
    new Map(),
  ).get('split')!
  const whole = stack([['whole', 'insertion']]).get('whole')!
  expect([...split]).toEqual([...whole])
})

test('a reversed piece inside an insertion leaves it stating nothing, so it weighs nothing', () => {
  const piece = (
    id: string,
    start: number,
    end: number,
    mate: [number, number],
    strand = 1,
  ) =>
    new SimpleFeature({
      uniqueId: id,
      refName: 'chr1',
      start,
      end,
      strand,
      mate: {
        assemblyName: 'lane',
        refName: 'c',
        start: mate[0],
        end: mate[1],
      },
    })
  const insertionOf = (features: SimpleFeature[]) => {
    const profile = profilesOf(features, new Map()).get('lane')!
    return [...profile.slice((2 * profile.length) / 3)]
  }
  const flanks = [
    piece('l', 0, 6000, [0, 6000]),
    piece('r', 6000, 12_000, [26_000, 32_000]),
  ]
  const withCopy = insertionOf([
    ...flanks,
    piece('copy', 0, 2000, [10_000, 12_000], -1),
  ])
  expect(withCopy.every(bin => bin === 0)).toBe(true)
  expect(insertionOf(flanks).some(bin => bin > 0)).toBe(true)
})

const insertedBp = (profile: Float64Array, binBp: number) =>
  profile.slice((2 * profile.length) / 3).reduce((sum, bins) => sum + bins, 0) *
  binBp

test('a lane gap the anchor spans alike carries the lane side, and nothing across two fetch windows', () => {
  const piece = (id: string, start: number, end: number, clipWindow: string) =>
    new SimpleFeature({
      uniqueId: id,
      refName: 'chr1',
      start,
      end,
      strand: 1,
      clipWindow,
      mate: { assemblyName: 'apart', refName: 'c', start, end },
    })
  const oneWindow = [
    piece('l', 0, 10_000, '0-50000'),
    piece('r', 40_000, 50_000, '0-50000'),
  ]
  expect(
    laneIndelsOf(groupFeatures(oneWindow))
      .changes('apart', 'c')
      .map(c => [c.kind, c.anchorBp, c.laneBp]),
  ).toEqual([['unstated', 30_000, 30_000]])
  expect(
    insertedBp(profilesOf(oneWindow, new Map()).get('apart')!, 50_000 / 120),
  ).toBeCloseTo(30_000)
  const twoWindows = [
    piece('l', 0, 10_000, '0-10000'),
    piece('r', 40_000, 50_000, '40000-50000'),
  ]
  expect(
    insertedBp(profilesOf(twoWindows, new Map()).get('apart')!, 50_000 / 120),
  ).toBe(0)
})

test('a lane with pieces on both strands carries its own sequence between two of either', () => {
  // HG01960#1 at TBC1D3: 37 kb against 54 kb between its reversed pieces
  const rows: [number, number, number, number, number][] = [
    [38_088_871, 38_126_163, 12_822_791, 12_860_061, 1],
    [38_044_769, 38_070_363, 12_860_095, 12_885_663, -1],
    [37_944_212, 37_990_833, 12_922_903, 12_969_514, -1],
    [38_054_281, 38_141_006, 12_974_424, 13_061_695, 1],
  ]
  const profile = profilesOf(
    rows.map(
      ([start, end, mateStart, mateEnd, strand], i) =>
        new SimpleFeature({
          uniqueId: `r${i}`,
          refName: 'chr17',
          start,
          end,
          strand,
          mate: {
            assemblyName: 'HG01960.1',
            refName: 'JBHIHM010000033.1',
            start: mateStart,
            end: mateEnd,
          },
        }),
    ),
    new Map(),
  ).get('HG01960.1')!
  expect(insertedBp(profile, (38_141_006 - 37_944_212) / 120)).toBeCloseTo(
    37_240,
  )
})

test('an array record aligns nothing and states no sequence the anchor lacks', () => {
  // HG00126#1 at the chrY palindrome: a reversed array between forward pieces
  const rows: [string, number, number, number, number, number][] = [
    ['match', -1, 18_328_672, 18_339_374, 17_933_687, 17_944_389],
    ['match', 1, 18_328_672, 18_346_436, 18_695_745, 18_713_509],
    ['match', 1, 18_354_591, 18_452_944, 18_721_666, 18_820_022],
    ['array', -1, 18_452_944, 18_847_408, 18_822_920, 19_217_599],
    ['array', 1, 18_452_944, 18_847_408, 19_220_306, 19_233_868],
    ['match', -1, 18_450_877, 18_452_944, 19_234_557, 19_236_624],
  ]
  const profile = profilesOf(
    rows.map(
      ([type, strand, start, end, mateStart, mateEnd], i) =>
        new SimpleFeature({
          uniqueId: `r${i}`,
          recordId: `record-${i}`,
          refName: 'chrY',
          start,
          end,
          strand,
          ...(type === 'array' ? { type } : {}),
          mate: {
            assemblyName: 'HG00126.1',
            refName: 'JBHIKU010000040.1',
            start: mateStart,
            end: mateEnd,
          },
        }),
    ),
    new Map(),
  ).get('HG00126.1')!
  const bins = profile.length / 3
  expect(Math.max(...profile.slice(2 * bins))).toBe(0)
  expect(
    Math.max(
      ...profile.slice(bins / 2, bins),
      ...profile.slice(bins + bins / 2, 2 * bins),
    ),
  ).toBe(0)
})

test('a profile reads a deletion as uncovered bins and an insertion as carried sequence', () => {
  const profiles = stack([
    ['del', 'deletion'],
    ['ins', 'insertion'],
  ])
  const del = profiles.get('del')!
  const ins = profiles.get('ins')!
  const bins = del.length / 3
  expect(del[bins / 2]).toBe(0)
  expect(del[0]).toBe(1)
  expect(Math.max(...del.slice(bins))).toBe(0)
  // 20 kb in a 12 kb window, which counts for the window's worth
  expect(Math.max(...ins.slice(2 * bins))).toBe(bins)
})

test('an inversion carrier sits at an end, and a lane reversed whole sits with the collinear ones', () => {
  const run = (lane: string, start: number, end: number, strand: number) =>
    new SimpleFeature({
      uniqueId: `${lane}:${start}`,
      refName: 'chr1',
      start,
      end,
      strand,
      mate: { assemblyName: lane, refName: 'c', start, end },
    })
  const collinear = (lane: string) => [run(lane, 0, 12_000, 1)]
  const order = structureOrder(
    profilesOf(
      [
        ...collinear('a'),
        ...collinear('b'),
        ...collinear('c'),
        run('i', 0, 4000, 1),
        run('i', 4000, 8000, -1),
        run('i', 8000, 12_000, 1),
        run('r', 0, 12_000, -1),
      ],
      new Map(),
    ),
  )
  expect(order.at(-1)).toBe('i')
  expect(order.slice(0, 4).toSorted()).toEqual(['a', 'b', 'c', 'r'])
})

const placed = (
  lane: string,
  [start, end]: [number, number],
  mateStart = start,
) =>
  new SimpleFeature({
    uniqueId: `${lane}:${start}:${mateStart}`,
    refName: 'chr1',
    start,
    end,
    strand: 1,
    mate: {
      assemblyName: lane,
      refName: 'c',
      start: mateStart,
      end: mateStart + end - start,
    },
  })

test('a run over the whole window covers every bin once, whatever the bins round to', () => {
  for (const end of [20_000, 49_999, 12_345]) {
    const profile = profilesOf([placed('a', [0, end])], new Map()).get('a')!
    const covered = [...profile.slice(0, profile.length / 3)]
    expect(Math.min(...covered)).toBeCloseTo(1)
    expect(Math.max(...covered)).toBeCloseTo(1)
  }
})

test('sequence off the stretches shown changes no profile', () => {
  const lanes = (off: boolean) =>
    profilesOf(
      [
        placed('a', [0, 100_000]),
        placed('b', [off ? 0 : 50_000, 60_000]),
        placed('b', [70_000, off ? 100_000 : 80_000]),
      ],
      new Map(),
      [chr1(50_000, 80_000)],
    ).get('b')!
  expect([...lanes(true)]).toEqual([...lanes(false)])
})

test('two regions of one contig bin apart from the stretch between them', () => {
  const shown = [chr1(0, 12_000), chr1(40_000_000, 40_012_000)]
  const profiles = profilesOf(
    [
      placed('both', [0, 12_000]),
      placed('both', [40_000_000, 40_012_000]),
      placed('left', [0, 12_000]),
      placed('part', [0, 6000]),
      placed('part', [40_000_000, 40_012_000]),
    ],
    new Map(),
    shown,
  )
  const covered = (lane: string) =>
    profiles
      .get(lane)!
      .slice(0, 120)
      .reduce((bins, share) => bins + share, 0)
  expect(covered('both')).toBeCloseTo(120)
  expect(covered('left')).toBeCloseTo(60)
  expect(covered('part')).toBeCloseTo(90)
})

test('a stack that draws some of the lanes chains those alone, and one that grows moves none of them', () => {
  // the chain of all six cuts to a, b, c, which leaves a window more unjoined
  const spans: Record<string, [number, number]> = {
    a: [10_000, 100_000],
    b: [70_000, 80_000],
    c: [0, 70_000],
    x: [20_000, 50_000],
    y: [40_000, 90_000],
    z: [0, 30_000],
  }
  const profiles = profilesOf(
    Object.entries(spans).map(([lane, span]) => placed(lane, span)),
    new Map(),
    [chr1(0, 100_000)],
  )
  const cut = (order: string[], lanes: string) =>
    order.filter(lane => lanes.includes(lane)).join('')
  const drawn = (lanes: string) => (lane: string) => lanes.includes(lane)
  const own = structureOrder(
    new Map([...profiles].filter(([lane]) => drawn('abc')(lane))),
  ).join('')
  expect(cut(structureOrder(profiles), 'abc')).not.toBe(own)
  const order = structureOrder(profiles, drawn('abc'))
  expect(cut(order, 'abc')).toBe(own)
  expect(order.toSorted().join('')).toBe('abcxyz')
  const lengthOf = (lanes: string[]) => chainLength(profiles, lanes)
  const grown = cut(order, 'abcz').split('')
  for (const at of [0, 1, 2, 3]) {
    expect(lengthOf(grown)).toBeLessThanOrEqual(
      lengthOf(own.split('').toSpliced(at, 0, 'z')) + 1e-9,
    )
  }
})

test('a lane empty on screen goes to the foot, not between two that share sequence', () => {
  const order = structureOrder(
    profilesOf(
      [
        placed('a', [0, 60_000]),
        placed('empty', [200_000, 300_000]),
        placed('b', [40_000, 100_000]),
      ],
      new Map(),
      [chr1(0, 100_000)],
    ),
  )
  expect(order).toEqual(['a', 'b', 'empty'])
})

test('insertions longer than the window weigh alike, so a deletion on screen parts the lanes', () => {
  const lane = (name: string, insertion: number, deleted: boolean) => [
    placed(name, [0, 5000]),
    ...(deleted
      ? [
          placed(name, [5000, 8000], 5000 + insertion),
          placed(name, [16_000, 20_000], 8000 + insertion),
        ]
      : [placed(name, [5000, 20_000], 5000 + insertion)]),
  ]
  const order = structureOrder(
    profilesOf(
      [0, 1, 2, 3, 4, 5].flatMap(i =>
        lane(
          `${i % 2 ? 'del' : 'whole'}${i}`,
          1_000_000 + i * 10_000,
          i % 2 > 0,
        ),
      ),
      new Map(),
    ),
  )
  expect(order.map(name => name.slice(0, -1))).toEqual([
    'whole',
    'whole',
    'whole',
    'del',
    'del',
    'del',
  ])
})

test('lanes alike keep the order they are listed in', () => {
  const order = structureOrder(
    profilesOf(
      ['z', 'm', 'b', 'q'].map(lane => placed(lane, [0, 1000])),
      new Map(),
    ),
  )
  expect(order).toEqual(['z', 'm', 'b', 'q'])
})
