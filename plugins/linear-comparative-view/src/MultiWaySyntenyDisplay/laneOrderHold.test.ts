import { parseCigar2 } from '@jbrowse/cigar-utils'
import { SimpleFeature } from '@jbrowse/core/util'
import { when } from 'mobx'

import { createDisplayWithSession } from './testEnv.ts'

const shapes = {
  same: '12000=',
  insertion: '6000=20000I6000=',
}

// one record per lane over the anchor's ctgA:0-12,000, in the order given,
// which densest-first keeps since every lane carries the same weight
function records(lanes: [string, keyof typeof shapes][]) {
  const features = lanes.map(
    ([lane]) =>
      new SimpleFeature({
        uniqueId: lane,
        refName: 'ctgA',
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
  return { features, ops }
}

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
  const { features, ops } = records(lanes)
  display.setFeatures(features, 'volvox', undefined, ops)
  display.holdLaneOrder([region(start, end)])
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
  const display = await displayFor(
    'GbzBaseSyntenyAdapter',
    records(interleaved),
  )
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
  display.holdLaneOrder([region(0, 12_000)])
  display.setFeatures(second.features, 'volvox', all, second.ops)
  display.holdLaneOrder([region(0, 12_000)])
  expect(display.rowAssemblies).toEqual(['l2', 'l4', 'l1', 'l3'])
})

test.each(['PIFAdapter', 'MCScanBlocksAdapter'])(
  '%s keeps densest first',
  async type => {
    const display = await displayFor(type)
    land(display, interleaved)
    expect(display.heldLaneOrder).toBeUndefined()
    expect(display.rowAssemblies).toEqual(['l1', 'l2', 'l3', 'l4'])
  },
)

test('an all-pairs alignment naming no anchor stacks by structure while rows.sort pins no lane', async () => {
  const display = await displayFor('PIFAdapter', undefined, false)
  land(display, interleaved)
  expect(display.starAnchor).toBeUndefined()
  expect(display.rowAssemblies).toEqual(['l2', 'l4', 'l1', 'l3'])
  display.setDomain(['l3'])
  expect(display.rowAssemblies).toEqual(['l3', 'l1', 'l2', 'l4'])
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
