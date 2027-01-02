import {
  LINK_ELSEWHERE,
  LINK_NO_REGION,
  linkFeet,
} from '@jbrowse/render-core/marks'

import {
  createLinkOwners,
  mateRegionsOf,
  withMateRegions,
} from './linkOwners.ts'

import type { MarkRegionData } from './markList.ts'

const A = { refName: 'ctgA', start: 0, end: 50_000, assemblyName: 'volvox' }
const B = { refName: 'ctgB', start: 0, end: 6000, assemblyName: 'volvox' }

const ALIASES: Record<string, string> = { chrA: 'ctgA', chrB: 'ctgB' }
const canonical = (_assembly: string, name: string) => ALIASES[name] ?? name

function payload(
  links: { x: number; x2: number; ref: string; region: number }[],
): MarkRegionData {
  const refs = [...new Set(links.map(l => l.ref))]
  return {
    layers: [
      {
        count: links.length,
        skipped: 0,
        x: Uint32Array.from(links, l => l.x),
        x2: Uint32Array.from(links, l => l.x2),
        x2Ref: Uint32Array.from(links, l => refs.indexOf(l.ref)),
        x2RefNames: refs,
        x2CanonicalRefNames: refs.map(name => canonical('volvox', name)),
        x2Region: Uint32Array.from(links, l => l.region),
        color: new Uint32Array(links.length),
        featureIndex: Uint32Array.from(links, (_, i) => i),
        yMin: Infinity,
        yMax: -Infinity,
      },
    ],
  }
}

const lane = (map: ReadonlyMap<number, MarkRegionData>, key: number) => [
  ...map.get(key)!.layers[0]!.x2Region!,
]

test('a pair whose two ends both have records draws from one region', () => {
  const owners = createLinkOwners()
  const out = owners(
    new Map([
      [0, payload([{ x: 21681, x2: 1982, ref: 'ctgB', region: 1 }])],
      [1, payload([{ x: 1982, x2: 21681, ref: 'ctgA', region: 0 }])],
    ]),
    [A, B],
  )
  expect(lane(out, 0)).toEqual([1])
  expect(lane(out, 1)).toEqual([LINK_ELSEWHERE])
})

test('a region arriving later pairs with the ones already keyed, and a moved region keys again', () => {
  const owners = createLinkOwners()
  const a = payload([{ x: 100, x2: 200, ref: 'ctgB', region: 1 }])
  const b = payload([{ x: 200, x2: 100, ref: 'ctgA', region: 0 }])
  expect(lane(owners(new Map([[0, a]]), [A, B]), 0)).toEqual([1])
  const both = new Map([
    [0, a],
    [1, b],
  ])
  const out = owners(both, [A, B])
  expect([lane(out, 0), lane(out, 1)]).toEqual([[1], [LINK_ELSEWHERE]])
  // region 0 no longer holds its foot, so the copy in region 1 draws
  const moved = owners(both, [{ ...A, start: 5000 }, B])
  expect([lane(moved, 0), lane(moved, 1)]).toEqual([[LINK_ELSEWHERE], [0]])
})

test('the two halves pair through the assembly aliases', () => {
  const out = createLinkOwners()(
    new Map([
      [0, payload([{ x: 100, x2: 200, ref: 'chrB', region: 1 }])],
      [1, payload([{ x: 200, x2: 100, ref: 'ctgA', region: 0 }])],
    ]),
    [A, B],
  )
  expect([lane(out, 0), lane(out, 1)]).toEqual([[1], [LINK_ELSEWHERE]])
})

test('a pair spelt through an alias inside one region draws once', () => {
  const out = createLinkOwners()(
    new Map([
      [
        0,
        payload([
          { x: 100, x2: 200, ref: 'chrA', region: 0 },
          { x: 200, x2: 100, ref: 'ctgA', region: 0 },
          { x: 300, x2: 400, ref: 'ctgA', region: 0 },
        ]),
      ],
    ]),
    [A],
  )
  expect(lane(out, 0)).toEqual([0, LINK_ELSEWHERE, 0])
})

test('a record with no partner draws whole from its own region, the far one loaded or not', () => {
  const out = createLinkOwners()(
    new Map([
      [0, payload([{ x: 100, x2: 3000, ref: 'ctgB', region: 1 }])],
      [1, payload([])],
    ]),
    [A, B],
  )
  expect(lane(out, 0)).toEqual([1])
  const alone = createLinkOwners()(
    new Map([
      [1, payload([{ x: 3000, x2: 5, ref: 'ctgC', region: LINK_NO_REGION }])],
    ]),
    [A, B],
  )
  expect(lane(alone, 1)).toEqual([LINK_NO_REGION])
})

test('one record fetched into two regions draws from the region holding its foot', () => {
  const left = { ...A, end: 1000 }
  const right = { ...A, start: 1000, end: 2000 }
  const del = { x: 500, x2: 1500, ref: 'ctgA' }
  const out = createLinkOwners()(
    new Map([
      [1, payload([{ ...del, region: 1 }])],
      [0, payload([{ ...del, region: 1 }])],
    ]),
    [left, right],
  )
  expect([lane(out, 0), lane(out, 1)]).toEqual([[1], [LINK_ELSEWHERE]])
})

test('the same feet on two assemblies are two curves, and both draw', () => {
  const hg38 = { ...A, refName: 'chr1', assemblyName: 'hg38' }
  const hs1 = { ...hg38, assemblyName: 'hs1' }
  const out = createLinkOwners()(
    new Map([
      [0, payload([{ x: 100, x2: 900, ref: 'chr1', region: 0 }])],
      [1, payload([{ x: 100, x2: 900, ref: 'chr1', region: 1 }])],
    ]),
    [hg38, hs1],
  )
  expect([lane(out, 0), lane(out, 1)]).toEqual([[0], [1]])
})

test('a pair across two assemblies draws from one region', () => {
  const hg38 = { ...A, refName: 'chr1', assemblyName: 'hg38' }
  const hs1 = { ...hg38, assemblyName: 'hs1' }
  const out = createLinkOwners()(
    new Map([
      [0, payload([{ x: 100, x2: 900, ref: 'chr1', region: 1 }])],
      [1, payload([{ x: 900, x2: 100, ref: 'chr1', region: 0 }])],
    ]),
    [hg38, hs1],
  )
  expect([lane(out, 0), lane(out, 1)]).toEqual([[1], [LINK_ELSEWHERE]])
})

test('a pair across two assemblies that spell a contig differently draws once', () => {
  const q = { refName: '1', start: 0, end: 1000, assemblyName: 'Q' }
  const p1 = { refName: 'chr1', start: 0, end: 1000, assemblyName: 'P' }
  const p2 = { refName: 'chr2', start: 0, end: 1000, assemblyName: 'P' }
  const out = createLinkOwners()(
    new Map([
      [0, payload([{ x: 500, x2: 100, ref: 'chr2', region: 2 }])],
      [1, payload([{ x: 500, x2: 100, ref: 'chr2', region: 2 }])],
      [2, payload([{ x: 100, x2: 500, ref: 'chr1', region: 0 }])],
    ]),
    [q, p1, p2],
  )
  expect([lane(out, 0), lane(out, 1), lane(out, 2)]).toEqual([
    [2],
    [2],
    [LINK_ELSEWHERE],
  ])
})

test('a region whose drawn set did not move keeps its payload', () => {
  const owners = createLinkOwners()
  const a = payload([{ x: 100, x2: 3000, ref: 'ctgB', region: 1 }])
  const first = owners(new Map([[0, a]]), [A, B])
  const second = owners(
    new Map([
      [0, a],
      [1, payload([{ x: 5000, x2: 7, ref: 'ctgB', region: 1 }])],
    ]),
    [A, B],
  )
  expect(second.get(0)).toBe(first.get(0))
})

test('the same feet in two rows are two curves, and both draw', () => {
  const data = payload([
    { x: 100, x2: 900, ref: 'ctgA', region: 0 },
    { x: 100, x2: 900, ref: 'ctgA', region: 0 },
    { x: 100, x2: 900, ref: 'ctgA', region: 0 },
  ])
  data.layers[0]!.row = Uint32Array.of(0, 1, 1)
  const out = createLinkOwners()(new Map([[0, data]]), [A])
  expect(lane(out, 0)).toEqual([0, 0, LINK_ELSEWHERE])
})

test('raw aliased feet read through withMateRegions pair across two regions and draw once inside one', () => {
  const regions = [
    { ...A, index: 0 },
    { ...B, index: 1 },
  ]
  const raw = (
    links: { x: number; x2: number; ref: string }[],
    index: number,
  ) => {
    const { x2CanonicalRefNames: _names, ...layer } = payload(
      links.map(l => ({ ...l, region: 0 })),
    ).layers[0]!
    return withMateRegions({ layers: [layer] }, regions, canonical, index)
  }
  const across = createLinkOwners()(
    new Map([
      [0, raw([{ x: 100, x2: 200, ref: 'chrB' }], 0)],
      [1, raw([{ x: 200, x2: 100, ref: 'chrA' }], 1)],
    ]),
    [A, B],
  )
  expect([lane(across, 0), lane(across, 1)]).toEqual([[1], [LINK_ELSEWHERE]])
  const inside = createLinkOwners()(
    new Map([
      [
        0,
        raw(
          [
            { x: 100, x2: 200, ref: 'chrA' },
            { x: 200, x2: 100, ref: 'ctgA' },
          ],
          0,
        ),
      ],
    ]),
    [A],
  )
  expect(lane(inside, 0)).toEqual([0, LINK_ELSEWHERE])
})

test("a far foot past its own region's edge stays on the track's assembly when another assembly shows its contig there", () => {
  const displayed = [
    { refName: 'chr1', start: 80, end: 1000, assemblyName: 'hg38' },
    { refName: 'chr1', start: 0, end: 1000, assemblyName: 'hs1' },
  ]
  const { x2CanonicalRefNames: _names, ...layer } = payload([
    { x: 100, x2: 50, ref: 'chr1', region: 0 },
  ]).layers[0]!
  const placed = withMateRegions(
    { layers: [layer] },
    mateRegionsOf(displayed, assemblyName => assemblyName === 'hg38'),
    canonical,
    0,
  ).layers[0]!
  expect([...placed.x2Region!]).toEqual([0])
  expect(placed.x2CanonicalRefNames).toEqual(['chr1'])
})

type Stretch = [refName: string, start: number, end: number]
type Joined = [ref: string, x: number, ref2: string, x2: number]

// The curves a view of `stretches` draws, each its two feet as region:bp,
// every region fetching the records that overlap it: one record a junction,
// from its lower foot where both are on one contig, or one at each foot.
function curvesOver(
  stretches: Stretch[],
  joined: Joined[],
  records: 'one' | 'both' = 'one',
) {
  const regions = stretches.map(([refName, start, end]) => ({
    refName,
    start,
    end,
    assemblyName: 'volvox',
  }))
  const rows = joined.flatMap(([ref, x, ref2, x2]) => {
    const to = ref === ref2 && records === 'one' ? x2 : x + 1
    return [
      { on: ref, from: x, to, x, x2, ref: ref2, region: 0 },
      ...(records === 'both'
        ? [{ on: ref2, from: x2, to: x2 + 1, x: x2, x2: x, ref, region: 0 }]
        : []),
    ]
  })
  const mates = mateRegionsOf(regions, () => true)
  const mated = new Map(
    regions.map((region, index) => {
      const fetched = rows.filter(
        r =>
          r.on === region.refName && r.from < region.end && r.to > region.start,
      )
      return [
        index,
        withMateRegions(payload(fetched), mates, canonical, index),
      ] as const
    }),
  )
  const curves: string[] = []
  for (const [index, data] of createLinkOwners()(mated, regions)) {
    const { x, x2, x2Region, count } = data.layers[0]!
    for (let i = 0; i < count; i++) {
      const far = x2Region![i]!
      if (far !== LINK_ELSEWHERE) {
        curves.push(
          [`${index}:${x[i]}`, `${far === LINK_NO_REGION ? '-' : far}:${x2[i]}`]
            .sort()
            .join(' '),
        )
      }
    }
  }
  return curves.sort()
}

test('a stretch shown twice draws its links in both, a pair by its two records or by one', () => {
  const twice: Stretch[] = [
    ['ctgA', 0, 1000],
    ['ctgA', 0, 1000],
  ]
  for (const records of ['one', 'both'] as const) {
    expect(curvesOver(twice, [['ctgA', 100, 'ctgA', 900]], records)).toEqual([
      '0:100 0:900',
      '1:100 1:900',
    ])
  }
})

test('overlapping regions each draw from the feet they hold, whichever foot the record starts at', () => {
  const overlap: Stretch[] = [
    ['ctgA', 0, 1000],
    ['ctgA', 500, 1500],
  ]
  for (const records of ['one', 'both'] as const) {
    const at = (x: number, x2: number) =>
      curvesOver(overlap, [['ctgA', x, 'ctgA', x2]], records)
    expect(at(600, 900)).toEqual(['0:600 0:900', '1:600 1:900'])
    // each region's shared foot at 700, and the foot one region alone holds
    expect(at(700, 1200)).toEqual(['0:700 1:1200', '1:1200 1:700'])
    expect(at(300, 700)).toEqual(['0:300 0:700', '0:300 1:700'])
    expect(at(100, 200)).toEqual(['0:100 0:200'])
  }
})

test('a circular genome shown for more than one turn joins each foot to the nearest place its mate is shown', () => {
  // an 8 kb circle from 5,000, once round and then its first 3 kb again
  expect(
    curvesOver(
      [
        ['ctgA', 5000, 8000],
        ['ctgA', 0, 5000],
        ['ctgA', 5000, 8000],
      ],
      [
        ['ctgA', 100, 'ctgA', 6000],
        ['ctgA', 5500, 'ctgA', 7500],
      ],
    ),
  ).toEqual(['0:5500 0:7500', '0:6000 1:100', '1:100 2:6000', '2:5500 2:7500'])
  expect(
    curvesOver(
      [
        ['ctgA', 5000, 8000],
        ['ctgA', 0, 5000],
        ['ctgA', 5000, 8000],
        ['ctgA', 0, 5000],
      ],
      [['ctgA', 100, 'ctgA', 6000]],
    ),
  ).toEqual(['0:6000 1:100', '1:100 2:6000', '2:6000 3:100'])
})

test('a contig shown on both sides of its mate draws from both', () => {
  expect(
    curvesOver(
      [
        ['ctgA', 0, 1000],
        ['ctgB', 0, 1000],
        ['ctgA', 0, 1000],
      ],
      [['ctgA', 100, 'ctgB', 900]],
      'both',
    ),
  ).toEqual(['0:100 1:900', '1:900 2:100'])
})

test('a stretch shown twice draws a link running off either side of it in both', () => {
  const half: Stretch[] = [
    ['ctgA', 500, 1000],
    ['ctgA', 500, 1000],
  ]
  for (const records of ['one', 'both'] as const) {
    const at = (x: number, x2: number) =>
      curvesOver(half, [['ctgA', x, 'ctgA', x2]], records)
    expect(at(100, 700)).toEqual(['0:100 0:700', '1:100 1:700'])
    expect(at(700, 1400)).toEqual(['0:1400 0:700', '1:1400 1:700'])
  }
})

test('a copy whose region holds neither foot draws only where no other does', () => {
  expect(
    curvesOver(
      [
        ['ctgA', 500, 1000],
        ['ctgA', 500, 1000],
      ],
      [['ctgA', 100, 'ctgA', 1400]],
    ),
  ).toEqual(['0:100 0:1400'])
  expect(
    curvesOver(
      [
        ['ctgA', 0, 1000],
        ['ctgA', 1000, 2000],
        ['ctgA', 2000, 3000],
      ],
      [['ctgA', 500, 'ctgA', 2500]],
    ),
  ).toEqual(['0:500 2:2500'])
})

test('a record a region holds by its far foot alone turns to stand on it, its breakend feet with it', () => {
  const regions = [
    { ...A, start: 1000, end: 2000 },
    { ...A, end: 1000 },
  ]
  const data = payload([
    { x: 500, x2: 1500, ref: 'ctgA', region: 0 },
    { x: 1200, x2: 1800, ref: 'ctgA', region: 0 },
  ])
  data.layers[0]!.feet = Uint8Array.of(linkFeet(1, -1), linkFeet(1, 0))
  const { x, x2, x2Region, feet } = withMateRegions(
    data,
    mateRegionsOf(regions, () => true),
    canonical,
    0,
  ).layers[0]!
  expect([[...x], [...x2], [...x2Region!]]).toEqual([
    [1500, 1200],
    [500, 1800],
    [1, 0],
  ])
  expect([...feet!]).toEqual([linkFeet(-1, 1), linkFeet(1, 0)])
  expect([...data.layers[0]!.x]).toEqual([500, 1200])
})

describe('in a view of more regions than the link shader places', () => {
  const many = Array.from({ length: 1000 }, (_, i) => ({
    refName: `ctg${i}`,
    start: 0,
    end: 1000,
    assemblyName: 'volvox',
  }))
  const drawn = (a: number, b: number) => {
    const out = createLinkOwners()(
      new Map([
        [a, payload([{ x: 10, x2: 20, ref: `ctg${b}`, region: b }])],
        [b, payload([{ x: 20, x2: 10, ref: `ctg${a}`, region: a }])],
      ]),
      many,
    )
    return [lane(out, a)[0], lane(out, b)[0]]
  }

  test('a pair draws from the region that reaches the other', () => {
    expect(drawn(0, 600)).toEqual([LINK_ELSEWHERE, 0])
    expect(drawn(0, 5)).toEqual([5, LINK_ELSEWHERE])
    expect(drawn(600, 601)).toEqual([601, LINK_ELSEWHERE])
  })

  test('a pair neither reaches keeps a stem at each foot', () => {
    expect(drawn(200, 600)).toEqual([600, 200])
  })
})
