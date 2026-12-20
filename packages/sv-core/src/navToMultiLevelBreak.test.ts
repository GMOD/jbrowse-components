import { SimpleFeature } from '@jbrowse/core/util'

import {
  mergeStopsWithin,
  navToMultiLevelBreak,
} from './navToMultiLevelBreak.ts'
import * as openSplitView from './openSplitView.ts'

import type {
  AbstractViewContainer,
  AssemblyHost,
  Region,
} from '@jbrowse/core/util'

// der(3)'s route: out of chr3, 199 bp on chr10, 183 bp on chr12, back into
// chr3 457 bp from where it left. Each junction's two ends, in read order.
const ends = [
  { refName: 'chr3', pos: 25_359_568 },
  { refName: 'chr10', pos: 58_717_464 },
  { refName: 'chr10', pos: 58_717_663 },
  { refName: 'chr12', pos: 72_273_295 },
  { refName: 'chr12', pos: 72_273_112 },
  { refName: 'chr3', pos: 25_359_111 },
]

test('ends a window apart on one contig share a panel, in route order', () => {
  expect(mergeStopsWithin(ends, 5000)).toEqual([
    { refName: 'chr3', pos: 25_359_340 },
    { refName: 'chr10', pos: 58_717_564 },
    { refName: 'chr12', pos: 72_273_204 },
  ])
})

test('a flip folded into an earlier panel still turns the panels after it', () => {
  // + - + + split read on chr1 then chr2: the two inversions cancel, so chr2
  // faces the way chr1 does
  const stops = mergeStopsWithin(
    [
      { refName: 'chr1', pos: 2000 },
      { refName: 'chr1', pos: 21_000, flip: true },
      { refName: 'chr1', pos: 20_000 },
      { refName: 'chr1', pos: 2100, flip: true },
      { refName: 'chr1', pos: 3000 },
      { refName: 'chr2', pos: 10_000, flip: false },
    ],
    5000,
  )
  expect(stops.map(s => s.refName)).toEqual(['chr1', 'chr1', 'chr2'])
  // chr1 forward, the far chr1 panel turned, chr2 turned back against it
  expect(stops.map(s => s.flip)).toEqual([undefined, true, true])
})

test('stops that carry no flip merge without one', () => {
  expect(mergeStopsWithin([{ refName: 'chr1', pos: 1 }], 10)).toEqual([
    { refName: 'chr1', pos: 1 },
  ])
})

test('ends further apart than the window keep their own panels', () => {
  expect(mergeStopsWithin(ends, 190)).toHaveLength(5)
  expect(mergeStopsWithin(ends, 0).map(s => s.refName)).toEqual([
    'chr3',
    'chr10',
    'chr10',
    'chr12',
    'chr12',
    'chr3',
  ])
})

test('every end a merged panel holds lies within the window of its centre', () => {
  const evenlySpaced = [0, 4000, 8000, 12_000].map(pos => ({
    refName: 'chr1',
    pos,
  }))
  const panels = mergeStopsWithin(evenlySpaced, 5000)
  expect(
    evenlySpaced.every(end =>
      panels.some(p => Math.abs(p.pos - end.pos) <= 5000),
    ),
  ).toBe(true)
  expect(panels).toEqual([
    { refName: 'chr1', pos: 4000 },
    { refName: 'chr1', pos: 12_000 },
  ])
})

test('a launch with no stop the assembly has names each missing contig once', async () => {
  const assembly = {
    regions: [],
    getCanonicalRefName2: (refName: string) => refName,
    getRegionForRefName: () => undefined,
  }
  const session = {
    assemblyManager: { waitForAssembly: async () => assembly },
  } as unknown as AbstractViewContainer & AssemblyHost
  await expect(
    navToMultiLevelBreak({
      session,
      feature: new SimpleFeature({
        uniqueId: 'r',
        refName: 'decoy',
        start: 0,
        end: 1,
      }),
      assemblyName: 'hg38',
      stops: [
        { refName: 'decoy', pos: 10 },
        { refName: 'chrEBV', pos: 20 },
        { refName: 'decoy', pos: 900 },
      ],
    }),
  ).rejects.toThrow('regions decoy, chrEBV not found in assembly hg38')
})

describe('the panel an inversion lands on is turned', () => {
  const regions = Object.fromEntries(
    ['chr1', 'chr2'].map(refName => [
      refName,
      { refName, start: 0, end: 1_000_000, assemblyName: 'hg38' },
    ]),
  )
  const assembly = {
    regions: Object.values(regions),
    getCanonicalRefName2: (refName: string) => refName,
    getRegionForRefName: (refName: string) => regions[refName],
  }
  const session = {
    assemblyManager: { waitForAssembly: async () => assembly },
  } as unknown as AbstractViewContainer & AssemblyHost

  // What each launched panel was given: the region list it displays, and the
  // track order `mirror` chose.
  async function launch(
    args: Partial<Parameters<typeof navToMultiLevelBreak>[0]>,
  ) {
    const lgvs: {
      displayed?: Region[]
      centerAt: jest.Mock
    }[] = []
    let snapshot: { views: { tracks: unknown[] }[] } | undefined
    type Built = { views: { tracks: unknown[] }[] }
    jest
      .spyOn(openSplitView, 'openOrReuseSplitView')
      .mockImplementation(async ({ snapshot: build }) => {
        const built = build([
          { trackId: 'a', displays: [] },
          { trackId: 'b', displays: [] },
        ] as never) as unknown as Built
        snapshot = built
        const views = built.views.map(() => {
          const lgv = {
            width: 800,
            displayed: undefined as Region[] | undefined,
            setDisplayedRegions(r: Region[]) {
              lgv.displayed = r
            },
            zoomTo: jest.fn(),
            centerAt: jest.fn(),
          }
          lgvs.push(lgv)
          return lgv
        })
        return {
          view: { views, setDisplayName: jest.fn() },
          reused: false,
        } as never
      })
    jest.spyOn(openSplitView, 'awaitSplitViewSettled').mockResolvedValue()
    await navToMultiLevelBreak({
      session,
      assemblyName: 'hg38',
      feature: new SimpleFeature({
        uniqueId: 'f',
        refName: 'chr1',
        start: 99,
        end: 100,
      }),
      ...args,
    })
    return {
      reversed: lgvs.map(l => l.displayed!.every(r => r.reversed === true)),
      lgvs,
      snapshot: snapshot!,
    }
  }
  const breakend = (alt: string) =>
    new SimpleFeature({
      uniqueId: 'bnd',
      refName: 'chr1',
      start: 99,
      end: 100,
      ALT: [alt],
    })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  // `t]p]` and `[p[t` join the two ends head to head and tail to tail: an
  // inversion's junctions, on one contig. `t[p[` is a deletion's.
  test.each([
    ['N]chr1:5000]', [false, true]],
    ['[chr1:5000[N', [false, true]],
    ['N[chr1:5000[', [false, false]],
    ['N[chr2:5000[', [false, false]],
    [']chr2:5000]N', [false, false]],
    ['N]chr2:5000]', [false, true]],
  ])('a record %s opens panels turned %j', async (alt, reversed) => {
    expect((await launch({ feature: breakend(alt) })).reversed).toEqual(
      reversed,
    )
  })

  test('a turned panel lists its high half first and keeps the breakend centred', async () => {
    const { lgvs } = await launch({ feature: breakend('N]chr1:5000]') })
    expect(lgvs[0]!.displayed!.map(r => [r.start, r.end])).toEqual([
      [0, 100],
      [99, 1_000_000],
    ])
    expect(lgvs[1]!.displayed!.map(r => [r.start, r.end])).toEqual([
      [4999, 1_000_000],
      [0, 5000],
    ])
    expect(lgvs[1]!.centerAt).toHaveBeenCalledWith(4999, 'chr1')
  })

  test('turns compound along a chain of stops, the first panel forward', async () => {
    const stop = (refName: string, pos: number, flip?: boolean) => ({
      refName,
      pos,
      ...(flip !== undefined && { flip }),
    })
    const { reversed } = await launch({
      stops: [
        stop('chr1', 1000),
        stop('chr1', 20_000, true),
        stop('chr2', 3000, true),
        stop('chr2', 90_000, false),
      ],
    })
    // two turns put the third panel back the way the first faces
    expect(reversed).toEqual([false, true, false, false])
  })

  test('stops that carry no turn leave every panel forward, as before', async () => {
    const { reversed } = await launch({
      stops: [
        { refName: 'chr1', pos: 1000 },
        { refName: 'chr2', pos: 3000 },
      ],
    })
    expect(reversed).toEqual([false, false])
  })

  test('mirror reorders the tracks of the odd panels and leaves the turn alone', async () => {
    const { reversed, snapshot } = await launch({
      feature: breakend('N]chr1:5000]'),
      mirror: true,
    })
    expect(reversed).toEqual([false, true])
    expect(snapshot.views.map(v => v.tracks.length)).toEqual([2, 2])
  })
})
