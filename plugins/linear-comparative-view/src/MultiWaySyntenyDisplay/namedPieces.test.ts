import { applyConfSettings, getConf } from '@jbrowse/core/configuration'
import { SimpleFeature } from '@jbrowse/core/util'
import { applyPatch } from '@jbrowse/mobx-state-tree'
import { observable, runInAction, when } from 'mobx'

import { laneGenome } from './copyLane.ts'
import { createDisplayWithSession } from './testEnv.ts'

import type { MultiWaySyntenyDisplayModel } from './model.ts'

type Window = [start: number, end: number]

/** a stretch of `lane`'s contig c1 from `mate`, base for base on the anchor */
interface Stretch {
  lane: string
  start: number
  end: number
  mate: number
  strand?: number
}

const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

const SAVED_STATE = [
  'hiddenLaneNames',
  'lanePins',
  'frozenLanes',
  'namedPieces',
] as const

/** a display whose fetch cuts each stretch at its own edges, as a walk file's does */
async function open(
  stretches: Stretch[],
  window: Window,
  saved?: MultiWaySyntenyDisplayModel,
) {
  const answered = observable.box<{ start: number; end: number }[]>([])
  const { display, session } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', 'a', 'b', 'c'],
    geneTracks: [],
    laneField: 'piece',
    animationMode: 'disabled',
    rpc: async (name, args) => {
      if (name !== 'MultiWayGetFeatures') {
        return []
      }
      const regions = args.regions as { start: number; end: number }[]
      runInAction(() => {
        answered.set(regions)
      })
      return stretches.flatMap(({ lane, start, end, mate, strand = 1 }) =>
        regions.flatMap(region => {
          const from = Math.max(start, region.start)
          const to = Math.min(end, region.end)
          return from < to
            ? [
                new SimpleFeature({
                  uniqueId: `${lane}-${mate}-${from}`,
                  refName: 'ctgA',
                  start: from,
                  end: to,
                  strand,
                  mate: {
                    assemblyName: lane,
                    refName: 'c1',
                    start: mate + (strand < 0 ? end - to : from - start),
                    end: mate + (strand < 0 ? end - from : to - start),
                  },
                }),
              ]
            : []
        }),
      )
    },
  })
  if (saved) {
    applyConfSettings(display.configuration, {
      rows: {
        sort: getConf(saved, ['rows', 'sort']),
        colors: getConf(saved, ['rows', 'colors']),
        labels: getConf(saved, ['rows', 'labels']),
      },
    })
    applyPatch(
      display,
      SAVED_STATE.map(key => ({
        op: 'replace',
        path: `/${key}`,
        value: saved[key],
      })),
    )
  }
  const view = display.lgv
  view.setDisplayedRegions([
    { refName: 'ctgA', start: 0, end: 5_000_000, assemblyName: 'volvox' },
  ])
  const go = async ([start, end]: Window) => {
    const bpPerPx = (end - start) / view.width
    view.setNewView(bpPerPx, start / bpPerPx)
    const holds = (blocks: readonly { start: number; end: number }[]) =>
      blocks.some(b => b.start <= start + 1 && b.end >= end - 1)
    await when(
      () =>
        holds(view.settledDynamicBlocks) &&
        view.settledDynamicBlocks.length === 1 &&
        view.settledDynamicBlocks[0]!.end <= end + 1 &&
        holds(answered.get()) &&
        display.anchorRecordsLoaded,
      { timeout: 10_000 },
    )
    await pause(20)
  }
  await go(window)
  return { display, go, session }
}

const long = ['a', 'b', 'c'].map(lane => ({
  lane,
  start: 0,
  end: 4_000_000,
  mate: 0,
}))

const genomes = (display: MultiWaySyntenyDisplayModel) =>
  display.rowAssemblies.map(laneGenome)

const laneOfGenome = (display: MultiWaySyntenyDisplayModel, genome: string) =>
  display.rowAssemblies.find(lane => laneGenome(lane) === genome)!

// a wide window names each piece by its first base there, and a zoom keeps it
async function zoomedIn() {
  const opened = await open(long, [1_000_000, 1_100_000])
  await opened.go([1_050_000, 1_055_000])
  return opened
}

test('a reload keeps a lane its place, color, label, pin, freeze and hidden state', async () => {
  const { display } = await zoomedIn()
  const [a, b, c] = display.rowAssemblies
  display.moveLanes([c!, b!, a!])
  display.setLaneColor(a!, 'red')
  applyConfSettings(display.configuration, {
    rows: { labels: { [a!]: 'my haplotype' } },
  })
  applyPatch(display, {
    op: 'replace',
    path: '/lanePins',
    value: [{ lane: a, refName: 'c1', flipped: true }],
  })
  display.hideLane(b!)
  display.setLanesFrozen(true)

  const { display: again } = await open(long, [1_050_000, 1_055_000], display)
  const { display: twice } = await open(long, [1_050_000, 1_055_000], again)
  for (const shown of [display, again, twice]) {
    expect(shown.rowAssemblies).toEqual([c, a])
    expect(shown.laneColor(a!)).toBe('red')
    expect(shown.laneLabel(a!)).toBe('my haplotype')
    expect(shown.pinsInForce.map(pin => pin.lane)).toEqual([a])
    expect([...shown.frozenDecisions.keys()].toSorted()).toEqual([a, c])
  }
})

test('a reload leaves the piece hidden that was, not one whose first base is nearer its name', async () => {
  const stretches = [
    { lane: 'a', start: 1_000_000, end: 1_300_000, mate: 1_000_000 },
    { lane: 'a', start: 1_310_000, end: 1_350_000, mate: 850_000 },
  ]
  const last: Window = [1_240_000, 1_340_000]
  const { display, go } = await open(stretches, [1_000_000, 1_100_000])
  for (const start of [1_080_000, 1_160_000]) {
    await go([start, start + 100_000])
  }
  await go(last)
  const hidden = '{a}c1[1000000]'
  const other = '{a}c1[850000]'
  expect(display.rowAssemblies.toSorted()).toEqual([hidden, other])
  display.hideLane(hidden)
  expect(display.rowAssemblies).toEqual([other])
  const { display: again } = await open(stretches, last, display)
  expect(again.rowAssemblies).toEqual([other])
}, 20_000)

test('a session saves the pieces of a contig a setting names, and no others', async () => {
  const { display } = await zoomedIn()
  expect(display.namedPieces).toBeUndefined()
  const [a] = display.rowAssemblies
  display.setLaneColor(a!, 'red')
  expect(display.namedPieces?.map(piece => piece.lane)).toEqual([a])
  display.setLaneColor(a!, undefined)
  expect(display.namedPieces).toBeUndefined()
})

test('saving the named pieces is no undo step, and an undo past a save saves them again', async () => {
  const { display, go, session } = await zoomedIn()
  const history = session.recordHistory()
  await pause(400)
  const [a] = display.rowAssemblies
  const before = history.history.length
  display.setLaneColor(a!, 'red')
  display.hideLane(display.rowAssemblies[1]!)
  while (history.history.length === before) {
    await pause(20)
  }
  const steps = history.history.length
  for (const start of [1_056_000, 1_059_000, 1_056_000]) {
    await go([start, start + 5000])
    await pause(400)
  }
  expect(history.changes.slice(steps).map(c => c.viewportOnly)).toEqual(
    history.changes.slice(steps).map(() => true),
  )
  const saved = display.namedPieces
  const added = history.history.length
  expect(added).toBeGreaterThan(steps)
  history.undo()
  await pause(1500)
  expect(history.history).toHaveLength(added)
  expect(history.canRedo).toBe(true)
  expect(display.namedPieces?.map(piece => piece.lane)).toEqual(
    saved?.map(piece => piece.lane),
  )
}, 20_000)

// one contig with a 70 kb insertion, which an 80 kb window parts into two lanes
const parted = [
  { lane: 'a', start: 1_000_000, end: 1_024_000, mate: 100_000 },
  { lane: 'a', start: 1_044_000, end: 4_000_000, mate: 214_000 },
  ...long.slice(1),
]
const both: Window = [1_000_000, 1_080_000]
const second: Window = [1_030_000, 1_110_000]

async function partedPieces() {
  const opened = await open(parted, both)
  const pieces = opened.display.rowAssemblies.filter(
    lane => laneGenome(lane) === 'a',
  )
  expect(pieces.toSorted()).toEqual(['{a}c1[100000]', '{a}c1[214000]'])
  return { ...opened, x: '{a}c1[100000]', y: '{a}c1[214000]' }
}

// what every rule for finding a piece by where it lies has broken
test('no pan or zoom out gives a piece the settings of another of its contig', async () => {
  const { display, go, x, y } = await partedPieces()
  const [b, c] = ['b', 'c'].map(genome => laneOfGenome(display, genome))
  display.setLaneColor(x, 'red')
  applyConfSettings(display.configuration, {
    rows: { labels: { [x]: 'label x' }, sort: [x, b!, c!] },
  })
  for (const window of [second, both, [800_000, 1_200_000]] as const) {
    await go([...window])
    const drawn = display.rowAssemblies
    expect(display.laneColor(y)).toBeUndefined()
    expect(display.laneLabel(y)).not.toBe('label x')
    expect(drawn.at(-1)).toBe(y)
  }
  display.setLaneColor(y, 'blue')
  display.setLaneColor(y, undefined)
  expect(getConf(display, ['rows', 'colors'])).toEqual({ [x]: 'red' })
}, 20_000)

// a hidden lane takes the nearest piece of its contig, whatever lies between
test('a hidden lane stays hidden on a zoom in to either end of it, and on jumps past an insertion', async () => {
  const stretches = [
    { lane: 'a', start: 1_000_000, end: 1_010_000, mate: 100_000 },
    { lane: 'a', start: 1_030_000, end: 1_038_000, mate: 300_000 },
    { lane: 'a', start: 1_100_000, end: 4_000_000, mate: 900_000 },
    { lane: 'b', start: 0, end: 4_000_000, mate: 0 },
  ]
  const { display, go } = await open(stretches, [980_000, 1_090_000])
  for (const lane of display.rowAssemblies) {
    if (laneGenome(lane) === 'a') {
      display.hideLane(lane)
    }
  }
  for (const stop of [
    [1_029_000, 1_039_000],
    [999_000, 1_009_000],
    [3_000_000, 3_010_000],
    [1_029_000, 1_039_000],
  ] satisfies Window[]) {
    await go(stop)
    expect(genomes(display)).toEqual(['b'])
  }
}, 30_000)
