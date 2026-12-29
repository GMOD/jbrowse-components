import { setConf } from '@jbrowse/core/configuration'
import { SimpleFeature } from '@jbrowse/core/util'
import { autorun, when } from 'mobx'

import { VIEW_STILL_MS } from './afterAttach.ts'
import { LaneGene } from './geneGlyph.ts'
import { laneStackOn } from './laneStage.ts'
import { buildLaneCells, buildRibbonGeometry } from './multiwayGeometry.ts'
import { drawnPx, screenMapOf } from './multiwayRenderTypes.ts'
import { renderMultiWaySvg } from './renderSvg.tsx'
import { createDisplayWithSession, heldSpecs } from './testEnv.ts'

import type { MultiWaySyntenyDisplayModel } from './model.ts'

jest.mock('./laneStage.ts', () => {
  const actual = jest.requireActual('./laneStage.ts')
  return { ...actual, laneStackOn: jest.fn(actual.laneStackOn) }
})
jest.mock('./multiwayGeometry.ts', () => {
  const actual = jest.requireActual('./multiwayGeometry.ts')
  return {
    ...actual,
    buildLaneCells: jest.fn(actual.buildLaneCells),
    buildRibbonGeometry: jest.fn(actual.buildRibbonGeometry),
  }
})

const LANES = 6
const GENES_PER_LANE = 24
const laneNames = Array.from({ length: LANES }, (_, i) => `strain${i}`)

function laneGenes(lane: string) {
  return Array.from(
    { length: GENES_PER_LANE },
    (_, i) =>
      new LaneGene(
        new SimpleFeature({
          uniqueId: `${lane}-g${i}`,
          name: `sym${i}`,
          refName: 'ctgB',
          start: 20_000 + i * 40,
          end: 20_000 + i * 40 + 24,
          strand: 1,
          type: 'gene',
          subfeatures: [
            {
              uniqueId: `${lane}-g${i}-cds`,
              refName: 'ctgB',
              start: 20_000 + i * 40,
              end: 20_000 + i * 40 + 24,
              type: 'CDS',
            },
          ],
        }),
      ),
  )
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

const builds = () => ({
  stacks: jest.mocked(laneStackOn).mock.calls.length,
  cells: jest.mocked(buildLaneCells).mock.calls.length,
  ribbons: jest.mocked(buildRibbonGeometry).mock.calls.length,
})

async function stampedDisplays(copies: number) {
  const { displays } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', ...laneNames],
    geneTracks: [],
    rpc: () => new Promise(() => {}),
    copies,
  })
  const held = new Map(
    laneNames.map(lane => [lane, { key: 'k0', genes: laneGenes(lane) }]),
  )
  for (const display of displays) {
    display.setFeatures(anchorFeatures())
    await when(() => display.laneDecisions.size === LANES, { timeout: 5000 })
  }
  for (const display of displays) {
    display.setLaneGenes(held, heldSpecs(held), display.anchorAssemblyName)
  }
  const drawn = displays.map(display =>
    autorun(() => {
      void display.renderState
      void display.renderCells
    }),
  )
  return {
    displays,
    stop: () => {
      for (const dispose of drawn) {
        dispose()
      }
    },
  }
}

// one display drawing as a screen does, each layout it builds recorded
async function stampedDisplay() {
  const { displays, stop } = await stampedDisplays(1)
  const display = displays[0]!
  const seen: {
    stack: unknown
    cells: unknown
    ribbons: unknown
    renderCells: unknown
  }[] = []
  const record = autorun(() => {
    seen.push({
      stack: display.laneStack,
      cells: display.laneCells.cells,
      ribbons: display.ribbonGeometry,
      renderCells: display.renderCells,
    })
  })
  return {
    display,
    view: display.lgv,
    seen,
    stop: () => {
      record()
      stop()
    },
  }
}

// two displays on one view: the first draws through its stamp, the second is
// laid out afresh at whatever zoom a test asks
async function stampedPair() {
  const { displays, stop } = await stampedDisplays(2)
  const [display, fresh] = displays
  return { display: display!, fresh: fresh!, view: display!.lgv, stop }
}

function zoomSteps(
  view: MultiWaySyntenyDisplayModel['lgv'],
  factor: number,
  steps: number,
) {
  for (let i = 0; i < steps; i++) {
    view.zoomTo(view.bpPerPx * factor, view.width * 0.3)
  }
}

// screen points at the middle of each gene the fresh display draws
function geneCentres(display: MultiWaySyntenyDisplayModel) {
  return display.laneStack.lanes.flatMap((_lane, row) => {
    const cell = display.laneGlyphCells.get(`glyphs:${row}`)
    const map = screenMapOf(display, row)
    return cell?.kind === 'glyphs'
      ? cell.data.hits.map(hit => ({
          id: hit.feature.id(),
          x: drawnPx(map, (hit.x1 + hit.x2) / 2),
          y: (hit.y1 + hit.y2) / 2 - display.scrollTop,
        }))
      : []
  })
}

function onScreen(display: MultiWaySyntenyDisplayModel) {
  return ({ x }: { x: number }) => x > 4 && x < display.canvasWidthPx - 4
}

test('zoom steps inside the bound redraw through the map and build nothing', async () => {
  const { display, view, seen, stop } = await stampedDisplay()
  const before = builds()
  const settled = seen.at(-1)!
  const frames = seen.length

  zoomSteps(view, 0.98, 10)
  expect(display.viewScale).toBeGreaterThan(1.2)
  expect(display.viewScale).toBeLessThan(1.25)
  expect(display.laneMaps.size).toBe(0)
  display.laneStack.lanes.forEach((_lane, row) => {
    expect(screenMapOf(display, row)).toEqual(display.viewMap)
  })
  expect(builds()).toEqual(before)
  expect(seen.length).toBe(frames)
  expect(seen.at(-1)).toBe(settled)
  stop()
})

test('crossing the bound lays the stack out once, at the live zoom', async () => {
  const { display, view, seen, stop } = await stampedDisplay()
  zoomSteps(view, 0.98, 10)
  const before = builds()
  const mid = seen.at(-1)!

  zoomSteps(view, 0.98, 2)
  expect(display.viewScale).toBe(1)
  expect(display.renderBpPerPx).toBe(view.bpPerPx)
  expect(builds()).toEqual({
    stacks: before.stacks + 1,
    cells: before.cells + LANES + 1,
    ribbons: before.ribbons + 1,
  })
  expect(seen.at(-1)!.stack).not.toBe(mid.stack)
  stop()
})

test('a 2x zoom out in 30 steps lays the stack out a handful of times', async () => {
  const { view, stop } = await stampedDisplay()
  const before = builds().stacks
  zoomSteps(view, 2 ** (1 / 30), 30)
  const restamps = builds().stacks - before
  expect(restamps).toBeGreaterThan(0)
  expect(restamps).toBeLessThanOrEqual(4)
  stop()
})

test('a zoom and pan never show stack px past the reach the stack laid out', async () => {
  const { display, view, stop } = await stampedDisplay()
  view.setNewView(view.bpPerPx / 8, 2000)
  for (const [anchorPx, panPx] of [
    [0, 0.6],
    [view.width / 2, -0.6],
    [view.width, 0.3],
  ] as const) {
    for (let i = 0; i < 20; i++) {
      view.zoomTo(view.bpPerPx * 1.05, anchorPx)
      view.horizontalScroll(panPx * display.canvasWidthPx)
      const { scale, offset } = display.viewMap
      const width = display.canvasWidthPx
      expect(-offset / scale).toBeGreaterThanOrEqual(-width)
      expect((width - offset) / scale).toBeLessThanOrEqual(2 * width)
    }
  }
  stop()
})

test('a view standing still draws a stack laid out at its own zoom', async () => {
  const { display, fresh, view, stop } = await stampedPair()
  // The stillness timer has to beat the coarse blocks' throttle here, which on
  // the wall clock a loaded machine decides.
  jest.useFakeTimers()
  try {
    zoomSteps(view, 0.98, 10)
    expect(display.viewScale).not.toBe(1)
    jest.advanceTimersByTime(VIEW_STILL_MS)
  } finally {
    jest.useRealTimers()
  }
  expect(display.viewScale).toBe(1)
  expect(view.coarseBpPerPx).not.toBe(view.bpPerPx)
  expect(display.renderBpPerPx).toBe(view.bpPerPx)
  expect(display.laneMaps.size).toBe(0)
  fresh.restampOrigin()
  expect(display.viewMap).toEqual(fresh.viewMap)
  const spans = (d: MultiWaySyntenyDisplayModel) =>
    d.laneStack.lanes.map(lane => ({
      frame: lane.frame && { min: lane.frame.min, max: lane.frame.max },
      spans: [...lane.placements].map(([key, p]) => [key, p.spans]),
    }))
  expect(spans(display)).toEqual(spans(fresh))
  expect(geneCentres(display)).toEqual(geneCentres(fresh))
  stop()
})

test('mid-gesture, a hit test and the hover ink land where a fresh layout puts them', async () => {
  const { display, fresh, view, stop } = await stampedPair()
  zoomSteps(view, 1.02, 10)
  expect(display.viewScale).toBeLessThan(0.85)
  fresh.restampOrigin()
  expect(fresh.viewScale).toBe(1)

  const centres = geneCentres(fresh).filter(onScreen(display))
  expect(centres.length).toBeGreaterThan(LANES * 10)
  for (const { id, x, y } of centres) {
    expect(display.hitTest(x, y)?.feature.id()).toBe(id)
  }

  const hit = display.hitTest(centres[0]!.x, centres[0]!.y)!
  const groupKey = [...display.laneStack.lanes[0]!.placements.keys()][2]
  display.setHoverTarget({ ...hit, groupKey })
  fresh.setHoverTarget({ ...hit, groupKey })
  const ink = display.hoverInk
  expect(ink.length).toBeGreaterThan(1)
  fresh.hoverInk.forEach((rect, i) => {
    expect(Math.abs(ink[i]!.left - rect.left)).toBeLessThanOrEqual(1)
    expect(Math.abs(ink[i]!.width - rect.width)).toBeLessThanOrEqual(1)
    expect(ink[i]!.top).toBe(rect.top)
  })
  stop()
})

test('mid-gesture, a lane slid by some px draws that many px off its place', async () => {
  const { display, view, stop } = await stampedDisplay()
  zoomSteps(view, 0.98, 10)
  expect(display.viewScale).toBeGreaterThan(1.2)
  const row = 2
  display.setLaneDragPx(display.laneStack.lanes[row]!.assemblyName, 12)
  for (const px of [0, 300]) {
    expect(
      drawnPx(screenMapOf(display, row), px) - drawnPx(display.viewMap, px),
    ).toBeCloseTo(12, 9)
  }
  stop()
})

test('a decision taken mid-gesture stamps the live view, so the stack builds once', async () => {
  const { display, view, stop } = await stampedDisplay()
  zoomSteps(view, 0.98, 10)
  expect(display.viewScale).toBeGreaterThan(1.2)
  const before = builds().stacks
  display.setLaneFrames(
    new Map(
      [...display.laneDecisions].map(([lane, d]) => [lane, d && { ...d }]),
    ),
  )
  expect(display.viewMap).toEqual({ scale: 1, offset: 0 })
  expect(builds().stacks).toBe(before + 1)
  stop()
})

test('an export taken mid-gesture lays the stack out at the live zoom', async () => {
  const { display, view, stop } = await stampedDisplay()
  zoomSteps(view, 0.98, 10)
  expect(display.viewScale).toBeGreaterThan(1.2)
  void renderMultiWaySvg(display)
  expect(display.viewScale).toBe(1)
  expect(display.renderBpPerPx).toBe(view.bpPerPx)
  stop()
})

test('zoom steps inside the bound hand every overlay the same empty answer', async () => {
  const { display, view, stop } = await stampedDisplay()
  const answers = () => [
    display.hoverInk,
    display.selectionInk,
    display.laneFetchErrors,
    display.loadingGutterYs,
    display.failedGutters,
    display.laneTrackTitles,
  ]
  const before = answers()
  zoomSteps(view, 0.98, 10)
  expect(display.viewScale).toBeGreaterThan(1.2)
  answers().forEach((answer, i) => {
    expect(answer).toBe(before[i])
  })
  stop()
})

test('zoom steps inside the bound keep the lane track state, whose identity a strip draws under', async () => {
  const { display, view, stop } = await stampedDisplay()
  setConf(display, 'laneTracks', [{ height: 12 }])
  display.setLaneTrackData(
    new Map([
      [
        'gc',
        {
          key: 'k0',
          assemblyName: 'volvox',
          layer: 0,
          region: {
            assemblyName: 'volvox',
            refName: 'ctgA',
            start: 0,
            end: 1000,
          },
          channels: [
            {
              count: 1,
              skipped: 0,
              x: Uint32Array.of(100),
              x2: Uint32Array.of(200),
              y: Float32Array.of(3),
              color: 0xff000000,
              yMin: 3,
              yMax: 3,
            },
          ],
        },
      ],
    ]),
    [{ lane: 'gc', key: 'k0', assemblyName: 'volvox' }],
    'volvox',
  )
  expect(display.laneTrackCells.cells.size).toBe(1)
  const states: unknown[] = []
  const dispose = autorun(() => {
    states.push([display.laneTracksState, display.laneTrackTitles])
  })
  zoomSteps(view, 0.98, 10)
  expect(display.viewScale).toBeGreaterThan(1.2)
  expect(states).toHaveLength(1)
  dispose()
  stop()
})

test('the same decisions mid-pan, the settled view unmoved, restamp nothing and build nothing', async () => {
  const { display, view, stop } = await stampedDisplay()
  view.horizontalScroll(15)
  const origin = display.renderOriginPx
  const before = builds()
  display.setLaneFrames(new Map(display.laneDecisions))
  expect(display.renderOriginPx).toBe(origin)
  expect(builds()).toEqual(before)
  stop()
})
