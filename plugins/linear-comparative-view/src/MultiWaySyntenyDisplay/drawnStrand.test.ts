import { SimpleFeature } from '@jbrowse/core/util'
import { bandGroundColor, legendChipColor } from '@jbrowse/synteny-core'
import { when } from 'mobx'

import { NO_OPS } from './alignmentOps.ts'
import { createDisplayWithSession } from './testEnv.ts'

import type { MultiWaySyntenyDisplayModel } from './model.ts'

const A = 'volvox'
const R = 'volvox_random'
const I = 'volvox_ins'

function record(
  id: string,
  lane: string,
  [start, end]: [number, number],
  [mateStart, mateEnd]: [number, number],
  strand: number,
  type?: string,
) {
  return new SimpleFeature({
    uniqueId: id,
    refName: 'ctgA',
    start,
    end,
    strand,
    assemblyName: A,
    ...(type ? { type } : {}),
    mate: {
      assemblyName: lane,
      refName: 'ctgB',
      start: mateStart,
      end: mateEnd,
    },
  })
}

// R reads reversed throughout and passes over 50 kb of the anchor between its
// third and fourth pieces. I is reversed but for two forward pieces aligned
// outside the anchor between their neighbours, with 30 kb of its own between
// them. It passes over 280 kb of the anchor, any of which that can be.
const features = [
  record('r1', R, [550_000, 600_000], [0, 50_000], -1),
  record('r2', R, [500_000, 550_000], [50_000, 100_000], -1),
  record('r3', R, [450_000, 500_000], [100_000, 150_000], -1),
  record('r4', R, [350_000, 400_000], [150_000, 200_000], -1),
  record('r5', R, [300_000, 350_000], [200_000, 250_000], -1),
  record('r6', R, [250_000, 300_000], [250_000, 300_000], -1),
  record('i1', I, [230_000, 240_000], [0, 10_000], -1),
  record('i2', I, [220_000, 230_000], [10_000, 20_000], -1),
  record('i3', I, [400_000, 410_000], [20_000, 30_000], 1),
  record('i4', I, [410_000, 420_000], [60_000, 70_000], 1),
  record('i5', I, [90_000, 100_000], [150_000, 160_000], -1),
  record('i6', I, [80_000, 90_000], [160_000, 170_000], -1),
]

async function drawn(held = features, syntenyAdapter?: { type: string }) {
  const { display } = createDisplayWithSession({
    trackAssemblyNames: [A, R, I],
    geneTracks: [],
    rpc: () => new Promise(() => {}),
    syntenyAdapter,
  })
  display.lgv.setDisplayedRegions([
    { refName: 'ctgA', start: 0, end: 1_000_000, assemblyName: A },
  ])
  display.lgv.showAllRegions()
  display.setFeatures(held)
  for (let i = 0; i < 200 && display.laneDecisions.size < 2; i++) {
    await new Promise(r => setTimeout(r, 5))
  }
  return display
}

const headersOf = (display: MultiWaySyntenyDisplayModel) =>
  [R, I].map(
    lane =>
      display.laneHeaderRows.find(row => row.assemblyName === lane)?.changes
        ?.text,
  )

function frameOf(display: MultiWaySyntenyDisplayModel, lane: string) {
  return display.laneStack.lanes.find(l => l.assemblyName === lane)?.frame
}

test('a lane drawn reversed opens the holes and leads with the changes of the strand it is drawn on', async () => {
  const display = await drawn()
  expect([R, I].map(lane => display.laneDecisions.get(lane)?.flipped)).toEqual([
    true,
    true,
  ])
  expect(frameOf(display, R)?.openings).toEqual([{ at: 150_000, bp: 50_000 }])
  expect(display.laneChanges(I, 'ctgB', true).map(c => c.laneBp)).toEqual([
    30_000,
  ])
  expect(headersOf(display)).toEqual(['50 kb deletion', undefined])
})

test('a lane that can have more than was read names no deletion: off an indexed file, or with a record over the whole window', async () => {
  expect(headersOf(await drawn(features, { type: 'PIFAdapter' }))).toEqual([
    undefined,
    undefined,
  ])
  const display = await drawn()
  display.setFeatures(features, A, undefined, NO_OPS, [R])
  expect(headersOf(display)).toEqual([undefined, undefined])
})

test('a frozen lane drawn reversed slides across its hole as far as the nudge', async () => {
  const display = await drawn()
  display.setLanesFrozen(true)
  const before = frameOf(display, R)!.min
  const bpPerPx =
    (display.laneDecisions.get(R)!.rung * display.visibleBpSpan) /
    display.canvasWidthPx
  display.nudgeLane(R, 100)
  expect(Math.abs(frameOf(display, R)!.min - before)).toBeCloseTo(100 * bpPerPx)
})

test('the ribbon key names the repeat color only while the window shows an array record', async () => {
  const labels = (display: MultiWaySyntenyDisplayModel) =>
    display.colorScales.flatMap(scale =>
      scale.kind === 'categorical' ? scale.entries.map(e => e.label) : [],
    )
  expect(labels(await drawn())).not.toContain('Repeat, copies not paired')
  const display = await drawn([
    ...features,
    record('a', R, [600_000, 700_000], [300_000, 400_000], 1, 'array'),
  ])
  expect(labels(display)).toContain('Repeat, copies not paired')

  const { lgv } = display
  lgv.zoomTo(lgv.bpPerPx / 2)
  lgv.scrollTo(0)
  lgv.settleCoarseBlocks()
  await when(() => display.viewMap.scale === 1 && display.viewMap.offset === 0)
  expect(labels(display)).not.toContain('Repeat, copies not paired')
})

test('the ribbon key draws its swatches at the ribbons’ opacity', async () => {
  const display = await drawn()
  const ribbonColors = () =>
    display.colorScales.flatMap(scale =>
      scale.id === 'ribbons' && scale.kind === 'categorical'
        ? scale.entries.flatMap(e => (e.color === undefined ? [] : [e.color]))
        : [],
    )
  display.setOpacity(1)
  const opaque = ribbonColors()
  expect(opaque.length).toBeGreaterThan(0)
  display.setOpacity(0.7)
  expect(ribbonColors()).toEqual(
    opaque.map(color => legendChipColor(color, 0.7, bandGroundColor())),
  )
  expect(ribbonColors()).not.toEqual(opaque)
})

test("a graph's walk lanes name no changes or repeats in their headers, where an alignment's lanes do", async () => {
  const held = [
    ...features,
    record('a', R, [600_000, 700_000], [300_000, 400_000], 1, 'array'),
  ]
  const chips = (display: MultiWaySyntenyDisplayModel) =>
    display.laneHeaderRows.flatMap(row =>
      [row.changes?.text, row.repeats?.text].filter(text => !!text),
    )
  const goTo = (display: MultiWaySyntenyDisplayModel) =>
    display.laneStack.lanes.flatMap(lane => display.shownChangesOf(lane))

  const aligned = await drawn(held)
  expect(chips(aligned)).toEqual(
    expect.arrayContaining(['50 kb deletion', expect.stringMatching(/repeat/)]),
  )
  expect(goTo(aligned).length).toBeGreaterThan(0)

  const walks = await drawn(held, { type: 'GbzBaseSyntenyAdapter' })
  expect(walks.laneStack.lanes.filter(lane => lane.frame)).toHaveLength(2)
  expect(chips(walks)).toEqual([])
  expect(goTo(walks)).toEqual([])
})
