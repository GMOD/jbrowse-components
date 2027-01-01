import {
  keptUnderLaneSpecs,
  keptUnderSpecKeys,
  landLaneFetch,
  laneFetchAwaits,
  laneGenesFetchSpecsOf,
  laneGroupsFetchSpecsOf,
  laneLinksFetchSpecsOf,
  lanePairsOf,
  regionKey,
  unheldLanePairsOf,
} from './laneFetch.ts'

import type { LaneWindow } from './laneFetch.ts'
import type { TrackConfigEntry } from '@jbrowse/core/configuration'

function windowOn(assemblyName: string): LaneWindow {
  const regions = [{ assemblyName, refName: 'chr1', start: 0, end: 100 }]
  return { regions, stripRegions: regions, spanBp: 100, bpPerPx: 1 }
}

const windows = new Map([
  ['anchor', windowOn('anchor')],
  ['a', windowOn('a')],
  ['b', windowOn('b')],
  ['c', windowOn('c')],
])
const pairs = [
  { upper: 'a', lower: 'b', key: 'a|b', row: 1 },
  { upper: 'b', lower: 'c', key: 'b|c', row: 2 },
]

describe('laneLinksFetchSpecsOf', () => {
  const inputs = {
    adapterConfig: { type: 'PAFAdapter' },
    pairs,
    windows,
    rowFrames: new Map([
      ['a', {}],
      ['b', {}],
      ['c', {}],
    ]),
    anchor: 'anchor',
    onAnchor: false,
    lodTier: 'fine' as const,
    nearViewport: () => true,
  }

  test('a pair reads the upper lane’s window and keys on the tier', () => {
    const [spec] = laneLinksFetchSpecsOf(inputs)
    expect(spec).toMatchObject({
      lane: 'a|b',
      assemblyName: 'a',
      lowerAssembly: 'b',
      onAnchor: false,
      key: expect.stringMatching(
        `@${regionKey(windows.get('a')!.regions[0]!)}\\|fine$`,
      ),
    })
  })

  test('a pair whose gutter is off screen has no spec', () => {
    const specs = laneLinksFetchSpecsOf({
      ...inputs,
      nearViewport: upperRow => upperRow === 2,
    })
    expect(specs.map(s => s.lane)).toEqual(['b|c'])
  })

  test('a pair with a lane that has no window has no spec', () => {
    const missing = new Map(windows)
    missing.delete('b')
    expect(laneLinksFetchSpecsOf({ ...inputs, windows: missing })).toEqual([])
  })

  test('on the anchor, the anchor’s window serves the pair once both rows are framed', () => {
    const onAnchor = { ...inputs, onAnchor: true }
    const [spec] = laneLinksFetchSpecsOf(onAnchor)
    expect(spec!.regions).toEqual(windows.get('anchor')!.regions)
    expect(
      laneLinksFetchSpecsOf({ ...onAnchor, rowFrames: new Map([['a', {}]]) }),
    ).toEqual([])
  })
})

test('the synteny file is keyed once however many lanes read it', () => {
  const readsOf = (lanes: readonly string[]) => {
    let reads = 0
    const adapterConfig = {
      get type() {
        reads += 1
        return 'PAFAdapter'
      },
    }
    const over = new Map(lanes.map(lane => [lane, windowOn(lane)]))
    laneGroupsFetchSpecsOf(adapterConfig, lanes, over, 'fine')
    laneLinksFetchSpecsOf({
      adapterConfig,
      pairs: lanePairsOf(lanes, 'anchor'),
      windows: over,
      rowFrames: new Map(),
      anchor: 'anchor',
      onAnchor: false,
      lodTier: 'fine',
      nearViewport: () => true,
    })
    return reads
  }
  const many = Array.from({ length: 50 }, (_, i) => `lane${i}`)
  expect(readsOf(many)).toBe(readsOf(many.slice(0, 2)))
})

describe('lanePairsOf', () => {
  test('pairs each two adjacent mate lanes by the upper one’s stack row', () => {
    expect(lanePairsOf(['anchor', 'a', 'b'], 'anchor')).toEqual([
      { upper: 'a', lower: 'b', key: 'a|b', row: 1 },
    ])
  })

  test('the gutters either side of an anchor in the middle pair nothing', () => {
    expect(
      lanePairsOf(['a', 'b', 'anchor', 'c'], 'anchor').map(p => [p.key, p.row]),
    ).toEqual([['a|b', 0]])
  })
})

describe('laneGroupsFetchSpecsOf', () => {
  test('each lane with a window reads it', () => {
    const specs = laneGroupsFetchSpecsOf(
      { type: 'PAFAdapter' },
      ['a', 'x', 'c'],
      windows,
      'coarse',
    )
    expect(specs.map(s => [s.lane, s.lodTier])).toEqual([
      ['a', 'coarse'],
      ['c', 'coarse'],
    ])
  })

  test('a copy lane reads its genome', () => {
    const copies = new Map([['{a}chr9', windowOn('a')]])
    expect(
      laneGroupsFetchSpecsOf(
        { type: 'PAFAdapter' },
        ['{a}chr9'],
        copies,
        'fine',
      ).map(s => [s.lane, s.assemblyName]),
    ).toEqual([['{a}chr9', 'a']])
  })
})

describe('laneGenesFetchSpecsOf', () => {
  const adapter = { type: 'Gff3TabixAdapter' }

  test('a lane without an adapter has no spec', () => {
    expect(
      laneGenesFetchSpecsOf({
        windows,
        adapters: new Map([['a', adapter]]),
        tracks: new Map(),
      }).map(s => s.lane),
    ).toEqual(['a'])
  })

  test('a new file refetches, whether a track or a description names it', () => {
    const keyOf = (uri: string, tracks: Map<string, TrackConfigEntry>) =>
      laneGenesFetchSpecsOf({
        windows,
        adapters: new Map([['a', { ...adapter, gffGzLocation: { uri } }]]),
        tracks,
      })[0]!.key
    const named = new Map([['a', { trackId: 'genes', type: 'FeatureTrack' }]])
    expect(keyOf('v2.gff.gz', named)).not.toBe(keyOf('v1.gff.gz', named))
    expect(keyOf('v1.gff.gz', named)).toBe(keyOf('v1.gff.gz', named))
    expect(keyOf('v2.gff.gz', new Map())).not.toBe(
      keyOf('v1.gff.gz', new Map()),
    )
  })

  test("a lane reads its gene track's filter, and a new filter refetches", () => {
    const specsWith = (filter: unknown[]) =>
      laneGenesFetchSpecsOf({
        windows,
        adapters: new Map([['a', adapter]]),
        tracks: new Map([
          [
            'a',
            {
              trackId: 'genes',
              type: 'FeatureTrack',
              displays: [{ type: 'LinearBasicDisplay', filter }],
            },
          ],
        ]),
      })[0]!
    const coding = ["jexl:get(feature,'gene_biotype')=='protein_coding'"]
    expect(specsWith(coding).filter).toEqual([
      { field: coding[0], equal: true },
    ])
    expect(specsWith(coding).key).not.toBe(specsWith([]).key)
    const biotype = { field: 'gene_biotype', equal: 'protein_coding' }
    expect(specsWith([biotype]).filter).toEqual([biotype])
    expect(specsWith([biotype]).key).not.toBe(specsWith([]).key)
    expect(specsWith(['geneLike', biotype]).filter).toEqual([biotype])
    expect(
      specsWith([{ field: 'geneLike', equal: false }, biotype]).filter,
    ).toEqual([biotype])
  })
})

test("a new container type on a lane's gene track refetches", () => {
  const keyOf = (display: Record<string, unknown>) =>
    laneGenesFetchSpecsOf({
      windows,
      adapters: new Map([['a', { type: 'Gff3TabixAdapter' }]]),
      tracks: new Map([
        [
          'a',
          {
            trackId: 'genes',
            type: 'FeatureTrack',
            displays: [{ type: 'LinearBasicDisplay', ...display }],
          },
        ],
      ]),
    })[0]!.key
  expect(keyOf({ containers: { types: ['locus'] } })).not.toBe(keyOf({}))
})

describe('unheldLanePairsOf', () => {
  const placed = new Map([
    ['a', true],
    ['b', true],
    ['c', true],
  ])
  const missingB = (name: string) => name === 'b'

  test('names the missing genome on each placed pair that needs it', () => {
    expect(
      unheldLanePairsOf({
        pairs,
        rowFrames: placed,
        onAnchor: false,
        isMissing: missingB,
      }),
    ).toEqual([
      { row: 1, missing: ['b'] },
      { row: 2, missing: ['b'] },
    ])
  })

  test('a pair read on the anchor needs neither lane held', () => {
    expect(
      unheldLanePairsOf({
        pairs,
        rowFrames: placed,
        onAnchor: true,
        isMissing: missingB,
      }),
    ).toEqual([])
  })

  test('a pair with an unplaced lane draws nothing anyway', () => {
    expect(
      unheldLanePairsOf({
        pairs,
        rowFrames: new Map([
          ['a', true],
          ['b', true],
        ]),
        onAnchor: false,
        isMissing: missingB,
      }),
    ).toEqual([{ row: 1, missing: ['b'] }])
  })
})

describe('an empty landing', () => {
  const state = {
    held: new Map([
      ['a|b', { key: 'w1' }],
      ['b|c', { key: 'w1' }],
    ]),
    landed: true,
    landedFor: 'anchor',
  }

  test('drops every held lane, a pair held under a current key included', () => {
    expect(landLaneFetch(state, new Map(), [], 'anchor').held.size).toBe(0)
  })

  test('keeps the anchor it landed for, so nothing is awaited or claimed', () => {
    const landed = landLaneFetch(state, new Map(), [], 'other')
    expect(landed).toMatchObject({ landed: true, landedFor: 'anchor' })
    expect(laneFetchAwaits(landed, [], 'anchor', false)).toBe(false)
  })

  test('is not this: a pair scrolled out while another is asked for stays held', () => {
    const asked = [{ lane: 'b|c', key: 'w1', assemblyName: 'b' }]
    expect([
      ...landLaneFetch(
        state,
        new Map(),
        asked,
        'anchor',
        keptUnderSpecKeys(asked),
      ).held.keys(),
    ]).toEqual(['a|b', 'b|c'])
  })
})

describe('a landing', () => {
  const asked = [
    { lane: 'a', key: 'k', assemblyName: 'a' },
    { lane: 'b', key: 'k', assemblyName: 'b' },
  ]
  const state = {
    held: new Map([
      ['a', { key: 'k' }],
      ['b', { key: 'k' }],
    ]),
    landed: true,
    landedFor: 'anchor',
    answeredFor: 'anchor',
  }

  test('that changes nothing returns the state it was given', () => {
    expect(landLaneFetch(state, new Map(), asked, 'anchor')).toBe(state)
  })

  test('for a window the view has left keeps the answer held for this one', () => {
    const left = new Map([['a', { key: 'left' }]])
    expect(landLaneFetch(state, left, asked, 'anchor')).toBe(state)
    const neither = { ...state, held: new Map([['a', { key: 'older' }]]) }
    expect(landLaneFetch(neither, left, asked, 'anchor').held).toEqual(left)
    const again = new Map([['a', { key: 'k', error: new Error('retried') }]])
    expect(landLaneFetch(state, again, asked, 'anchor').held.get('a')).toBe(
      again.get('a'),
    )
  })

  test('lands a lane scrolled off since it was asked for, where its window still wants it', () => {
    const fetched = new Map([['c', { key: 'k' }]])
    const wanted = keptUnderLaneSpecs([
      { lane: 'c', key: 'k', assemblyName: 'c' },
    ])
    expect(
      landLaneFetch(state, fetched, asked, 'anchor', wanted).held.get('c'),
    ).toBe(fetched.get('c'))
  })

  test('keeps a gene lane only where its own lane asks for that key', () => {
    const [onA] = asked
    expect([
      ...landLaneFetch(
        state,
        new Map(),
        [],
        'anchor',
        keptUnderLaneSpecs([onA!]),
      ).held.keys(),
    ]).toEqual(['a'])
    expect([
      ...landLaneFetch(
        state,
        new Map(),
        [],
        'anchor',
        keptUnderSpecKeys([onA!]),
      ).held.keys(),
    ]).toEqual(['a', 'b'])
  })
})
