import { SimpleFeature } from '@jbrowse/core/util'
import { applySnapshot, getSnapshot } from '@jbrowse/mobx-state-tree'

import { laneHeaderMenuItems } from './menus.ts'
import { createDisplayWithSession } from './testEnv.ts'

import type { MultiWaySyntenyDisplayModel } from './model.ts'
import type { MenuItem } from '@jbrowse/core/ui'

const A = 'volvox'
const B = 'volvox_random'
const C = 'volvox_ins'
const STARTS = [100, 250, 400, 550, 700]
// the last three genes land this far along C from the first two
const APART = 5_000_000

function record(i: number, start: number) {
  const mateStart = 20_000 + start + (i >= 2 ? APART : 0)
  return new SimpleFeature({
    uniqueId: `${i}`,
    name: `g${i}`,
    refName: 'ctgA',
    start,
    end: start + 60,
    strand: 1,
    assemblyName: A,
    mate: {
      assemblyName: C,
      refName: 'ctgB',
      start: mateStart,
      end: mateStart + 60,
    },
  })
}

async function until(test: () => boolean) {
  for (let i = 0; i < 200 && !test(); i++) {
    await new Promise(r => setTimeout(r, 5))
  }
  expect(test()).toBe(true)
}

function laneC(display: MultiWaySyntenyDisplayModel) {
  return display.laneStack.lanes.find(l => l.assemblyName === C)!
}

function click(items: MenuItem[], label: string) {
  const item = items.find(
    i =>
      'label' in i && typeof i.label === 'string' && i.label.startsWith(label),
  )
  expect(item).toBeDefined()
  ;(item as { onClick: () => void }).onClick()
}

test('a lane names its other block, and its menu draws it and lets go', async () => {
  const { display } = createDisplayWithSession({
    trackAssemblyNames: [A, B, C],
    geneTracks: [],
    rpc: () => new Promise(() => {}),
  })
  display.setFeatures(STARTS.map((s, i) => record(i, s)))
  await until(() => display.laneDecisions.get(C) !== undefined)

  const drawn = display.laneDecisions.get(C)!
  expect(drawn.fitMin).toBeGreaterThan(APART)
  expect(drawn.alsoAt).toEqual([{ start: 20_100, end: 20_310 }])

  click(
    laneHeaderMenuItems(display, laneC(display)),
    'Show ctgB:20,101..20,310',
  )
  await until(() => display.laneDecisions.get(C)!.fitMax < APART)
  expect(display.laneDecisions.get(C)!.pinned).toBe(true)
  expect(display.laneDecisions.get(C)!.alsoAt).toEqual([
    { start: drawn.fitMin, end: drawn.fitMax },
  ])

  click(laneHeaderMenuItems(display, laneC(display)), 'Unpin ctgB')
  await until(() => display.laneDecisions.get(C)!.fitMin > APART)
  expect(display.lanePins).toBeUndefined()
})

test('a lane pin and a flip pin ride the session, and come back with it', async () => {
  const { display } = createDisplayWithSession({
    trackAssemblyNames: [A, B, C],
    geneTracks: [],
    rpc: () => new Promise(() => {}),
  })
  display.setFeatures(STARTS.map((s, i) => record(i, s)))
  await until(() => display.laneDecisions.get(C) !== undefined)
  const unpinned = getSnapshot(display)

  display.pinLane(C, { refName: 'ctgB', at: 20_200 })
  await until(() => display.laneDecisions.get(C)!.fitMax < APART)
  const flipped = !display.laneDecisions.get(C)!.flipped
  display.flipLane(C)
  await until(() => display.laneDecisions.get(C)!.flipped === flipped)
  const pinned = getSnapshot(display)
  expect(pinned.lanePins).toEqual([
    { lane: C, refName: 'ctgB', at: 20_200 },
    { lane: C, refName: 'ctgB', flipped, anchor: A },
  ])

  applySnapshot(display, unpinned)
  await until(() => display.laneDecisions.get(C)!.fitMin > APART)
  expect(display.pinsInForce).toEqual([])

  applySnapshot(display, pinned)
  await until(() => display.laneDecisions.get(C)!.fitMax < APART)
  expect(display.laneDecisions.get(C)!.flipped).toBe(flipped)
  expect(display.laneDecisions.get(C)!.orientationPinned).toBe(true)
})

function pair(id: string, start: number, mateStart: number, named = true) {
  return new SimpleFeature({
    uniqueId: id,
    ...(named ? { name: id } : {}),
    refName: 'ctgA',
    start,
    end: start + 60,
    strand: 1,
    assemblyName: A,
    mate: {
      assemblyName: C,
      refName: 'ctgB',
      start: mateStart,
      end: mateStart + 60,
    },
  })
}

function tickOf(display: MultiWaySyntenyDisplayModel, mateStart: number) {
  const lane = display.unelectedLanes.find(l => l.assemblyName === C)!
  const { matches, anchorBpPerPx } = lane
  const i = Array.from(matches.mateStarts).indexOf(mateStart)
  expect(i).toBeGreaterThanOrEqual(0)
  const px = (bp: number) => bp / anchorBpPerPx + display.viewMap.offset
  return {
    x1: px(matches.starts[i]!),
    x2: px(matches.ends[i]!),
    y: lane.top + 1 - display.scrollTop,
  }
}

async function shown(features: SimpleFeature[], reversed = false) {
  const { display } = createDisplayWithSession({
    trackAssemblyNames: [A, B, C],
    geneTracks: [],
    rpc: () => new Promise(() => {}),
  })
  display.lgv.setDisplayedRegions([
    { refName: 'ctgA', start: 0, end: 1000, assemblyName: A, reversed },
  ])
  display.lgv.showAllRegions()
  display.setFeatures(features)
  await until(() => (display.laneDecisions.get(C)?.fitMin ?? 0) > APART)
  return display
}

test('a tick over two matches far apart names and pins the one nearest the pointer', async () => {
  const display = await shown([
    ...STARTS.map((s, i) => record(i, s)),
    pair('near', 800, 1_000_000),
    pair('far', 830, 9_000_000),
  ])
  const near = tickOf(display, 1_000_000)
  // a quarter into where the two ticks overlap, nearer the first's centre
  const x = near.x1 + ((837.5 - 800) / 60) * (near.x2 - near.x1)
  const hit = display.hitTest(x, near.y)
  expect(hit?.label).toContain(
    'ctgB:1,000,001..1,000,060, the nearest of 2 matches here',
  )
  display.setHoverTarget(hit)
  display.selectHovered()
  await until(() => display.laneDecisions.get(C)!.fitMax < APART)
  expect(display.lanePins).toEqual([
    { lane: C, refName: 'ctgB', at: 1_000_030 },
  ])
})

test('a tick on a reversed anchor region spans its gene, and its click places the lane', async () => {
  const display = await shown(
    STARTS.map((s, i) => record(i, s)),
    true,
  )
  const tick = tickOf(display, 20_100)
  expect(tick.x2 - tick.x1).toBeGreaterThan(2)
  const hit = display.hitTest((tick.x1 + tick.x2) / 2, tick.y)
  expect(hit?.pin).toEqual({ lane: C, refName: 'ctgB', at: 20_130 })
  display.setHoverTarget(hit)
  display.selectHovered()
  await until(() => display.laneDecisions.get(C)!.fitMax < APART)
})

describe('a pin among strays', () => {
  const X = 20_000
  const Y = 6_000_000
  // 19 genes 50 bp apart on X and 20 on Y over a 1 kb anchor window
  const blocks = [
    ...Array.from({ length: 19 }, (_, i) => pair(`x${i}`, i * 25, X + i * 50)),
    ...Array.from({ length: 20 }, (_, i) =>
      pair(`y${i}`, (19 + i) * 25, Y + i * 50),
    ),
  ]
  const stray = (i: number, mateStart: number) =>
    pair(`stray${i}`, 500, mateStart)

  async function pinned(strays: SimpleFeature[], at: number) {
    const display = await shown([...blocks, ...strays])
    display.pinLane(C, { refName: 'ctgB', at })
    await until(() => display.laneDecisions.get(C)!.fitMax < Y)
    return display.laneDecisions.get(C)!
  }

  test('a pin on a block draws it alone, a stray within a window left out', async () => {
    const pin = await pinned([stray(0, X + 950 + 800)], X + 475)
    expect([pin.fitMin, pin.fitMax]).toEqual([X, X + 18 * 50 + 60])
    expect(pin.rung).toBe(1)
  })

  test('a pin on a stray draws only that stray', async () => {
    const pin = await pinned([stray(0, 2_000_000)], 2_000_030)
    expect([pin.fitMin, pin.fitMax]).toEqual([2_000_000, 2_000_060])
  })

  test('a pin on a stray names the blocks, not the strays around it', async () => {
    const pin = await pinned(
      Array.from({ length: 10 }, (_, i) => stray(i, 2_000_000 + i * 10_000)),
      2_000_030,
    )
    expect([pin.fitMin, pin.fitMax]).toEqual([2_000_000, 2_000_060])
    expect(pin.alsoAt.map(b => b.start).sort((a, b) => a - b)).toEqual([X, Y])
  })
})

test('a gene-pair source ticks its unelected matches, an alignment source none, a stray named record included', async () => {
  const records = (named: boolean) =>
    STARTS.map((s, i) =>
      pair(`r${i}`, s, 20_000 + s + (i >= 2 ? APART : 0), named),
    )
  const genes = await shown(records(true))
  expect(
    genes.unelectedLanes.find(l => l.assemblyName === C)?.matches.keys,
  ).toHaveLength(2)

  const chains = await shown([
    ...records(false),
    pair('named', 900, 20_000 + 900),
  ])
  expect(chains.laneDecisions.get(C)).toBeDefined()
  expect(chains.unelectedLanes).toEqual([])
})
