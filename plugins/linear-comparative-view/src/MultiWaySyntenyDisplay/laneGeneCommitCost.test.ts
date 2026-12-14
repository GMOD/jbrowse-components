import { setConf } from '@jbrowse/core/configuration'
import { SimpleFeature } from '@jbrowse/core/util'
import { autorun } from 'mobx'

import { LaneGene } from './geneGlyph.ts'
import { lanePitchFloor } from './laneStack.ts'
import { createDisplayWithSession, heldSpecs } from './testEnv.ts'

import type { PlacedLaneLabel } from './laneLabels.ts'
import type { MultiWaySyntenyDisplayModel } from './model.ts'

const evaluations = { color: 0, utrColor: 0 }
jest.mock('@jbrowse/core/configuration', () => {
  const actual = jest.requireActual('@jbrowse/core/configuration')
  return {
    ...actual,
    readConfObject: (conf: unknown, slot: unknown, args: unknown) => {
      if (slot === 'value' && args !== undefined) {
        evaluations.color++
      } else if (
        Array.isArray(slot) &&
        slot.join('.') === 'utrs.encoding.color.value'
      ) {
        evaluations.utrColor++
      }
      return actual.readConfObject(conf, slot, args)
    },
  }
})

const LANES = 44
const GENES_PER_LANE = 30
const laneNames = Array.from({ length: LANES }, (_, i) => `strain${i}`)

function laneGenes(lane: string, tag = '') {
  return Array.from(
    { length: GENES_PER_LANE },
    (_, i) =>
      new LaneGene(
        new SimpleFeature({
          uniqueId: `${lane}-g${i}${tag}`,
          name: `sym${i}`,
          refName: 'ctgB',
          start: 20_000 + i * 25,
          end: 20_000 + i * 25 + 20,
          strand: 1,
          type: 'gene',
          subfeatures: [
            {
              uniqueId: `${lane}-g${i}${tag}-cds`,
              refName: 'ctgB',
              start: 20_000 + i * 25 + 5,
              end: 20_000 + i * 25 + 15,
              type: 'CDS',
            },
            {
              uniqueId: `${lane}-g${i}${tag}-utr`,
              refName: 'ctgB',
              start: 20_000 + i * 25,
              end: 20_000 + i * 25 + 5,
              type: 'five_prime_UTR',
            },
          ],
        }),
      ),
  )
}

async function until(cond: () => boolean) {
  for (let i = 0; i < 200 && !cond(); i++) {
    await new Promise(r => setTimeout(r, 5))
  }
  expect(cond()).toBe(true)
}

function glyphCellsOf(cells: ReadonlyMap<string, unknown>) {
  return new Map([...cells].filter(([key]) => /^(glyphs|boxes):/.test(key)))
}

function changedKeys(
  before: ReadonlyMap<string, unknown>,
  after: ReadonlyMap<string, unknown>,
) {
  return [...after.keys()].filter(key => after.get(key) !== before.get(key))
}

function anchorFeatures() {
  return laneNames.flatMap((lane, li) =>
    [100, 250, 400, 550, 700].map(
      (s, gi) =>
        new SimpleFeature({
          uniqueId: `${lane}-${gi}`,
          name: `sym${gi}`,
          refName: 'ctgA',
          start: s,
          end: s + 60,
          strand: 1,
          mate: {
            assemblyName: lane,
            refName: 'ctgB',
            start: 20_000 + s + li,
            end: 20_060 + s + li,
          },
        }),
    ),
  )
}

async function stackWithGenes({ star = false } = {}) {
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', ...laneNames],
    geneTracks: [],
    rpc: () => new Promise(() => {}),
  })
  if (star) {
    display.setAdapterHeader({
      adapterConfig: display.adapterConfig,
      value: { anchorAssemblyName: 'volvox' },
    })
  }
  setConf(display, ['rows', 'kept'], laneNames)
  setConf(display, ['encoding', 'color'], {
    value: "jexl:feature.name ? randomColor(feature.name) : '#b0b0b0'",
  })
  setConf(
    display,
    ['utrs', 'encoding', 'color', 'value'],
    "jexl:feature.strand > 0 ? '#357089' : '#893570'",
  )
  display.setFeatures(anchorFeatures())
  await until(() => display.laneDecisions.size === LANES)
  let cells: ReadonlyMap<string, unknown> = new Map()
  const stop = autorun(() => {
    cells = display.namedCells
  })
  const held = new Map(
    laneNames.map(lane => [lane, { key: 'k0', genes: laneGenes(lane) }]),
  )
  const specs = heldSpecs(held)
  display.setLaneGenes(held, specs, display.anchorAssemblyName)
  return { display, cells: () => cells, stop, specs }
}

function rowOf(display: MultiWaySyntenyDisplayModel, assemblyName: string) {
  return display.laneStack.lanes.findIndex(
    lane => lane.assemblyName === assemblyName,
  )
}

test("one lane's gene commit repacks that lane alone", async () => {
  const { display, cells, stop, specs } = await stackWithGenes()
  const lane = laneNames[7]!
  const row = rowOf(display, lane)
  const before = cells()
  expect(glyphCellsOf(before).size).toBe(2 * (LANES + 1))

  evaluations.color = 0
  evaluations.utrColor = 0
  display.setLaneGenes(
    new Map([[lane, { key: 'k1', genes: laneGenes(lane, 'x') }]]),
    specs,
    display.anchorAssemblyName,
  )
  expect(changedKeys(before, cells()).sort()).toEqual(
    [`boxes:${row}`, `glyphs:${row}`].sort(),
  )
  expect(evaluations).toEqual({
    color: GENES_PER_LANE,
    utrColor: GENES_PER_LANE,
  })
  stop()
})

test('a settle repacks every lane and evaluates no color slot', async () => {
  const { display, cells, stop } = await stackWithGenes()
  const before = glyphCellsOf(cells())

  evaluations.color = 0
  evaluations.utrColor = 0
  display.lgv.scrollTo(display.lgv.offsetPx + 10)
  display.lgv.settleCoarseBlocks()
  expect(changedKeys(before, glyphCellsOf(cells())).length).toBe(before.size)
  expect(evaluations).toEqual({ color: 0, utrColor: 0 })
  stop()
})

test('a color setting repacks every lane', async () => {
  const { display, cells, stop } = await stackWithGenes()
  const before = glyphCellsOf(cells())

  display.colorByField('cluster')
  expect(changedKeys(before, glyphCellsOf(cells())).length).toBe(before.size)
  stop()
})

test.each([false, true])(
  'a pan before the settle repacks no lane, star source %s',
  async star => {
    const { display, cells, stop } = await stackWithGenes({ star })
    expect(display.rowsVsAnchor).toBe(star)
    const view = display.lgv
    view.setCoarseDynamicBlocks(view.dynamicBlocks, view.bpPerPx)
    const before = glyphCellsOf(cells())

    view.scrollTo(view.offsetPx + 7)
    expect(changedKeys(before, glyphCellsOf(cells()))).toEqual([])
    stop()
  },
)

test("the anchor's rule ticks every interval across the displayed region", async () => {
  const { display, stop } = await stackWithGenes({ star: true })
  expect(display.lgv.bpPerPx).toBe(1)
  expect(display.tickIntervalBp).toBe(200)
  expect(display.anchorTickXsAt(display.canvasWidthPx)).toEqual([
    0, 200, 400, 600, 800,
  ])
  stop()
})

test('a scroll or a lane drag keeps the placed gene labels', async () => {
  const { display, stop, specs } = await stackWithGenes()
  const placements: { placed: PlacedLaneLabel[]; frame: number }[] = []
  const watch = autorun(() => {
    placements.push({
      placed: display.laneGeneLabels(undefined, display.pinnedLabelGroups),
      frame: display.scrollTop + display.laneMaps.size,
    })
  })
  const { placed } = placements.at(-1)!
  expect(placed.length).toBeGreaterThan(0)

  display.setScrollTop(10)
  display.setLaneDragPx(laneNames[3]!, 12)
  expect(placements.map(p => p.frame)).toEqual([0, 10, 11])
  expect(placements.every(p => p.placed === placed)).toBe(true)

  const lane = laneNames[3]!
  display.setLaneGenes(
    new Map([[lane, { key: 'k1', genes: laneGenes(lane, 'x') }]]),
    specs,
    display.anchorAssemblyName,
  )
  expect(placements.at(-1)!.placed).not.toBe(placed)
  watch()
  stop()
})

test('a refetch landing the same lanes keeps the rows and their gene tracks', async () => {
  const { display, stop } = await stackWithGenes()
  const reads: { rows: string[]; entries: unknown }[] = []
  const watch = autorun(() => {
    reads.push({
      rows: display.rowAssemblies,
      entries: display.laneGeneTrackEntries,
    })
  })
  const groups = display.groups

  display.setFeatures(anchorFeatures())
  expect(display.groups).not.toBe(groups)
  expect(reads.length).toBe(1)
  expect(display.rowAssemblies).toBe(reads[0]!.rows)
  watch()
  stop()
})

test('a crowded stack prints gene names on the anchor lane alone, and a roomy one on every lane', async () => {
  const { display, stop } = await stackWithGenes()
  const lanesLabelled = () =>
    new Set(
      display
        .laneGeneLabels(undefined)
        .map(label => display.laneStack.lanes[label.row]!.assemblyName),
    )
  expect(display.lanesCrowded).toBe(true)
  expect(lanesLabelled()).toEqual(new Set([display.anchorAssemblyName]))
  display.setHeight(2 * (LANES + 2) * lanePitchFloor(display.geneLabelPx))
  expect(display.lanesCrowded).toBe(false)
  expect(lanesLabelled().has(laneNames[0]!)).toBe(true)
  stop()
})
