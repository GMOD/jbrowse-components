import { parseCigar2 } from '@jbrowse/cigar-utils'
import { setConf } from '@jbrowse/core/configuration'
import { SimpleFeature } from '@jbrowse/core/util'
import { when } from 'mobx'

import { createDisplayWithSession } from './testEnv.ts'

const shapes = {
  same: '12000=',
  insertion: '6000=20000I6000=',
}

// one record per lane over 12 kb of the anchor's ctgA from `start`, in the order
// given, which densest-first keeps since every lane carries the same weight
function records(lanes: [string, keyof typeof shapes][], start = 0) {
  const features = lanes.map(
    ([lane]) =>
      new SimpleFeature({
        uniqueId: lane,
        refName: 'ctgA',
        start,
        end: start + 12_000,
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
  return { features, ops }
}

const piece = (lane: string, start: number, end: number) =>
  new SimpleFeature({
    uniqueId: `${lane}-${start}`,
    refName: 'ctgA',
    start,
    end,
    strand: 1,
    mate: { assemblyName: lane, refName: 'c', start, end },
  })

const region = (start: number, end: number) => ({
  assemblyName: 'volvox',
  refName: 'ctgA',
  start,
  end,
})

async function displayFor(
  type: string,
  anchorFetch: unknown = { features: [], ops: new Map() },
  anchored = true,
  lanes = ['l1', 'l2', 'l3', 'l4'],
) {
  const { display } = createDisplayWithSession({
    syntenyAdapter: { type },
    trackAssemblyNames: ['volvox', ...lanes],
    geneTracks: [],
    rpc: async (name, args) =>
      name === 'CoreGetInfo'
        ? {
            hasCoarseTier: false,
            ...(anchored ? { anchorAssemblyName: 'volvox' } : {}),
            lanes: [],
          }
        : name === 'MultiWayGetFeatures' &&
            (args.opts as { queryAssemblyName?: string } | undefined)
              ?.queryAssemblyName === undefined
          ? anchorFetch
          : [],
  })
  // a gene-block table declares no anchor, so it has no star to wait for
  const star = anchored && type !== 'MCScanBlocksAdapter'
  await when(
    () =>
      display.anchorRecordsLoaded &&
      (!star || display.starAnchor !== undefined),
    { timeout: 5000 },
  )
  return display
}

function land(
  display: Awaited<ReturnType<typeof displayFor>>,
  lanes: [string, keyof typeof shapes][],
  start = 0,
  end = 12_000,
) {
  const { features, ops } = records(lanes, start)
  display.setFeatures(features, 'volvox', undefined, ops)
  display.holdLaneOrder([region(start, end)], [region(start, end)])
}

const interleaved: [string, keyof typeof shapes][] = [
  ['l1', 'insertion'],
  ['l2', 'same'],
  ['l3', 'insertion'],
  ['l4', 'same'],
]

test('graph haplotype lanes stack by structure, anchor-like first', async () => {
  const display = await displayFor('GbzBaseSyntenyAdapter')
  land(display, interleaved)
  expect(display.rowAssemblies).toEqual(['l2', 'l4', 'l1', 'l3'])
})

test('the anchor fetch landing stacks the lanes by structure', async () => {
  const display = await displayFor('GbzBaseSyntenyAdapter', {
    features: [
      piece('l1', 0, 500),
      piece('l2', 0, 1000),
      piece('l3', 0, 500),
      piece('l4', 0, 1000),
    ],
    ops: new Map(),
  })
  await when(() => display.rowAssemblies.length === 4, { timeout: 5000 })
  expect(display.rowAssemblies).toEqual(['l2', 'l4', 'l1', 'l3'])
})

test('a fetch on the same window keeps the order it was worked out with', async () => {
  const display = await displayFor('GbzBaseSyntenyAdapter')
  land(display, interleaved)
  land(
    display,
    [
      ['l1', 'same'],
      ['l2', 'insertion'],
      ['l3', 'same'],
      ['l4', 'insertion'],
    ],
    6000,
    18_000,
  )
  expect(display.rowAssemblies).toEqual(['l2', 'l4', 'l1', 'l3'])
})

test('a fetch off the window works the order out again', async () => {
  const display = await displayFor('GbzBaseSyntenyAdapter')
  land(display, interleaved)
  land(
    display,
    [
      ['l1', 'same'],
      ['l2', 'insertion'],
      ['l3', 'same'],
      ['l4', 'insertion'],
    ],
    50_000,
    62_000,
  )
  expect(display.rowAssemblies).toEqual(['l1', 'l3', 'l2', 'l4'])
})

// l1 and l3 lack the first 6 kb, l1 and l2 the 500 bp at 16,000
const twoDeletions = [
  piece('l1', 6000, 16_000),
  piece('l1', 16_500, 24_000),
  piece('l2', 0, 16_000),
  piece('l2', 16_500, 24_000),
  piece('l3', 6000, 24_000),
  piece('l4', 0, 24_000),
]

test('the lanes are ordered by what the view shows of the fetch', async () => {
  const order = async (start: number, end: number) => {
    const display = await displayFor('GbzBaseSyntenyAdapter')
    display.setFeatures(twoDeletions, 'volvox', undefined, new Map())
    display.holdLaneOrder([region(0, 24_000)], [region(start, end)])
    return display.rowAssemblies
  }
  expect(await order(0, 24_000)).toEqual(['l4', 'l2', 'l1', 'l3'])
  expect(await order(15_000, 18_000)).toEqual(['l4', 'l3', 'l2', 'l1'])
})

test('lanes alike on screen stack by the sequence fetched past its edges', async () => {
  const display = await displayFor('GbzBaseSyntenyAdapter')
  // all but l2 lack the first 2 kb of the view, l1 and l4 a stretch past it
  display.setFeatures(
    [
      piece('l1', 2000, 20_000),
      piece('l2', 0, 24_000),
      piece('l3', 2000, 24_000),
      piece('l4', 2000, 20_000),
    ],
    'volvox',
    undefined,
    new Map(),
  )
  display.holdLaneOrder([region(0, 24_000)], [region(0, 12_000)])
  expect(display.rowAssemblies).toEqual(['l2', 'l3', 'l1', 'l4'])
})

test('a jump to where the lanes differ too little to see keeps the rows they have', async () => {
  const display = await displayFor('GbzBaseSyntenyAdapter')
  const alike = (start: number, short: string[]) => {
    display.setFeatures(
      ['l1', 'l2', 'l3', 'l4'].map(lane =>
        piece(lane, short.includes(lane) ? start + 10 : start, start + 12_000),
      ),
      'volvox',
      undefined,
      new Map(),
    )
    const window = [region(start, start + 12_000)]
    display.holdLaneOrder(window, window)
    return display.rowAssemblies
  }
  expect(alike(0, ['l1', 'l3'])).toEqual(['l1', 'l2', 'l3', 'l4'])
  land(display, interleaved, 20_000, 32_000)
  expect(display.rowAssemblies).toEqual(['l2', 'l4', 'l1', 'l3'])
  expect(alike(50_000, ['l2', 'l4'])).toEqual(['l2', 'l4', 'l1', 'l3'])
})

test.each([
  ['moved partly off it', [region(20_000, 30_000)]],
  ['shows no contig wide enough to draw', []],
])(
  'a fetch that lands as the view has %s orders the lanes by all of it',
  async (_, shown) => {
    const display = await displayFor('GbzBaseSyntenyAdapter')
    display.setFeatures(twoDeletions, 'volvox', undefined, new Map())
    display.holdLaneOrder([region(0, 24_000)], shown)
    expect(display.rowAssemblies).toEqual(['l4', 'l2', 'l1', 'l3'])
  },
)

test('pinned lanes lead and the rest keep the structure order', async () => {
  const display = await displayFor('GbzBaseSyntenyAdapter')
  land(display, interleaved)
  display.setDomain(['l3'])
  expect(display.rowAssemblies).toEqual(['l3', 'l2', 'l4', 'l1'])
})

test('a fetch landing after the selection changed holds the lanes it asked for', async () => {
  const display = await displayFor('GbzBaseSyntenyAdapter')
  const all = interleaved.map(([lane]) => lane)
  const first = records(interleaved.slice(0, 2))
  const second = records(interleaved)
  display.setSelectedLanes(all)
  display.setFeatures(first.features, 'volvox', ['l1', 'l2'], first.ops)
  display.holdLaneOrder([region(0, 12_000)], [region(0, 12_000)])
  display.setFeatures(second.features, 'volvox', all, second.ops)
  display.holdLaneOrder([region(0, 12_000)], [region(0, 12_000)])
  expect(display.rowAssemblies).toEqual(['l2', 'l4', 'l1', 'l3'])
})

test.each([
  ['PIFAdapter', true],
  ['PAFAdapter', false],
])(
  '%s (star: %s) stacks its lanes as the track lists them',
  async (type, anchored) => {
    const display = await displayFor(type, undefined, anchored)
    land(display, [...interleaved].reverse())
    expect(display.rowAssemblies).toEqual(['l1', 'l2', 'l3', 'l4'])
    display.setDomain(['l3'])
    expect(display.rowAssemblies).toEqual(['l3', 'l1', 'l2', 'l4'])
    display.setDomain([])
    expect(display.rowAssemblies).toEqual(['l1', 'l2', 'l3', 'l4'])
  },
)

test.each([
  ['PIFAdapter', true],
  ['PAFAdapter', false],
])(
  'rows.order structure stacks %s (star: %s) by structure below its pins, from when it is set',
  async (type, anchored) => {
    const display = await displayFor(type, undefined, anchored)
    land(display, interleaved)
    setConf(display, ['rows', 'order'], 'structure')
    expect(display.rowAssemblies).toEqual(['l2', 'l4', 'l1', 'l3'])
    display.setDomain(['l3'])
    expect(display.rowAssemblies).toEqual(['l3', 'l2', 'l4', 'l1'])
  },
)

const swapped: [string, keyof typeof shapes][] = [
  ['l1', 'same'],
  ['l2', 'insertion'],
  ['l3', 'same'],
  ['l4', 'insertion'],
]

test('a star switched to structure keeps its order as the view pans', async () => {
  const display = await displayFor('PIFAdapter')
  land(display, interleaved)
  setConf(display, ['rows', 'order'], 'structure')
  land(display, swapped, 6000, 18_000)
  expect(display.rowAssemblies).toEqual(['l2', 'l4', 'l1', 'l3'])
})

test('a window holding no record leaves the structure order to the next that does', async () => {
  const display = await displayFor('PIFAdapter')
  setConf(display, ['rows', 'order'], 'structure')
  land(display, [])
  land(display, interleaved, 6000, 18_000)
  expect(display.rowAssemblies).toEqual(['l2', 'l4', 'l1', 'l3'])
})

test('the lanes a star does not list keep their order as the view pans', async () => {
  const display = await displayFor('PIFAdapter', undefined, true, ['l3'])
  display.setSelectedLanes(['l1', 'l2', 'l3', 'l4'])
  land(display, interleaved)
  const order = display.rowAssemblies
  expect(order).toEqual(['l3', 'l2', 'l4', 'l1'])
  land(display, swapped, 6000, 18_000)
  expect(display.rowAssemblies).toEqual(order)
})

test('rows.order listed stacks graph haplotypes as the track lists them', async () => {
  const display = await displayFor('GbzBaseSyntenyAdapter')
  land(display, interleaved)
  setConf(display, ['rows', 'order'], 'listed')
  expect(display.rowAssemblies).toEqual(['l1', 'l2', 'l3', 'l4'])
})

test('lanes the track does not list follow the listed ones by structure', async () => {
  const display = await displayFor('PAFAdapter', undefined, false, ['l3'])
  display.setSelectedLanes(['l1', 'l2', 'l3', 'l4'])
  land(display, interleaved)
  expect(display.rowAssemblies).toEqual(['l3', 'l2', 'l4', 'l1'])
})

function gene(i: number, lanes: string[], from = 0) {
  return new SimpleFeature({
    uniqueId: `g${i}`,
    name: `g${i}`,
    refName: 'ctgA',
    start: from + i * 1000,
    end: from + i * 1000 + 500,
    strand: 1,
    mates: lanes.map(lane => ({
      assemblyName: lane,
      refName: 'c',
      start: i * 1000,
      end: i * 1000 + 500,
      name: `${lane}_g${i}`,
      orientation: 1,
      strand: 1,
    })),
  })
}

// l1 fills only the first gene and l4 every one, so densest-first reverses them
const genes = (density: string[]) =>
  density.map((_, i) => gene(i, density.slice(i)))

test('a gene table keeps the listed order wherever the view pans, and by structure stacks lanes by the genes they share', async () => {
  const display = await displayFor('MCScanBlocksAdapter', undefined, false)
  const listed = ['l1', 'l2', 'l3', 'l4']
  for (const density of [listed, [...listed].reverse()]) {
    display.setFeatures(genes(density), 'volvox', undefined, new Map())
    display.holdLaneOrder([region(0, 12_000)], [region(0, 12_000)])
    expect(display.rowAssemblies).toEqual(listed)
  }
  setConf(display, ['rows', 'order'], 'structure')
  display.setFeatures(
    [
      ['l1', 'l2', 'l3', 'l4'],
      ['l2', 'l4'],
      ['l2', 'l4'],
      ['l1', 'l3'],
    ].map((lanes, i) => gene(i, lanes, 50_000)),
    'volvox',
    undefined,
    new Map(),
  )
  display.holdLaneOrder([region(50_000, 62_000)], [region(50_000, 62_000)])
  expect(display.rowAssemblies).toEqual(['l2', 'l4', 'l1', 'l3'])
})

test('a graph track of more haplotypes than fit draws the first the track names, stacked by structure', async () => {
  const many = Array.from({ length: 20 }, (_, i) => `l${i + 1}`)
  const display = await displayFor(
    'GbzBaseSyntenyAdapter',
    undefined,
    true,
    many,
  )
  land(
    display,
    many.map((lane, i) => [lane, i % 2 === 0 ? 'insertion' : 'same']),
  )
  const capacity = display.laneCapacity
  expect(display.lanesPastCapacity).toBe(many.length - capacity)
  const first = many.slice(0, capacity)
  expect(new Set(display.rowAssemblies)).toEqual(new Set(first))
  expect(display.rowAssemblies).toEqual([
    ...first.filter((_, i) => i % 2 === 1),
    ...first.filter((_, i) => i % 2 === 0),
  ])
})
