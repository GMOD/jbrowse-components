import { setConf } from '@jbrowse/core/configuration'
import { createJBrowseTheme } from '@jbrowse/core/ui'
import { SimpleFeature } from '@jbrowse/core/util'
import { ThemeProvider } from '@mui/material'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { autorun } from 'mobx'

import { LaneGene } from '../geneGlyph.ts'
import { createDisplayWithSession, heldSpecs } from '../testEnv.ts'
import LaneGeneLabels from './LaneGeneLabels.tsx'
import LaneHeaders from './LaneHeaders.tsx'
import LaneUnelectedMarks from './LaneUnelectedMarks.tsx'

import type * as LaneHeaderModule from '../laneHeader.ts'
import type { MultiWaySyntenyDisplayModel } from '../model.ts'
import type * as RenderTypes from '../multiwayRenderTypes.ts'
import type * as DisplayUi from '@jbrowse/display-ui'
import type * as MobxReact from 'mobx-react'
import type { ComponentProps, createElement as CreateElement } from 'react'

const mockRenders = { rows: 0, labels: 0, laneRows: 0 }

jest.mock('../laneHeader.ts', () => {
  const actual = jest.requireActual<typeof LaneHeaderModule>('../laneHeader.ts')
  return {
    ...actual,
    labelBoxTop: (y: number) => {
      mockRenders.rows++
      return actual.labelBoxTop(y)
    },
  }
})

jest.mock('../multiwayRenderTypes.ts', () => {
  const actual = jest.requireActual<typeof RenderTypes>(
    '../multiwayRenderTypes.ts',
  )
  return {
    ...actual,
    laneMapOf: (...args: Parameters<typeof actual.laneMapOf>) => {
      mockRenders.laneRows++
      return actual.laneMapOf(...args)
    },
  }
})

jest.mock('@jbrowse/display-ui', () => {
  const actual = jest.requireActual<typeof DisplayUi>('@jbrowse/display-ui')
  const { createElement } = jest.requireActual<{
    createElement: typeof CreateElement
  }>('react')
  const { observer } = jest.requireActual<typeof MobxReact>('mobx-react')
  return {
    ...actual,
    FloatingText: observer(function CountedFloatingText(
      props: ComponentProps<typeof actual.FloatingText>,
    ) {
      mockRenders.labels++
      return createElement(actual.FloatingText, props)
    }),
  }
})

const LANES = 30
const GENES_PER_LANE = 12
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
          start: 20_000 + i * 60,
          end: 20_000 + i * 60 + 50,
          strand: 1,
          type: 'gene',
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

async function until(cond: () => boolean) {
  for (let i = 0; i < 200 && !cond(); i++) {
    await new Promise(r => setTimeout(r, 5))
  }
  expect(cond()).toBe(true)
}

async function stackWithGenes() {
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', ...laneNames],
    geneTracks: [],
    rpc: () => new Promise(() => {}),
  })
  setConf(display, ['rows', 'kept'], laneNames)
  display.setFeatures(anchorFeatures())
  await until(() => display.laneDecisions.size === LANES)
  const held = new Map(
    laneNames.map(lane => [lane, { key: 'k0', genes: laneGenes(lane) }]),
  )
  display.setLaneGenes(held, heldSpecs(held), display.anchorAssemblyName)
  return display
}

function renderOverlays(display: MultiWaySyntenyDisplayModel) {
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <LaneGeneLabels model={display} />
      <LaneHeaders model={display} />
    </ThemeProvider>,
  )
  mockRenders.rows = 0
  mockRenders.labels = 0
  mockRenders.laneRows = 0
}

function placedLabels(display: MultiWaySyntenyDisplayModel) {
  return display.laneGeneLabels(undefined, display.pinnedLabelGroups)
}

test('a scroll renders no header row and no gene label, and moves their one container', async () => {
  const display = await stackWithGenes()
  renderOverlays(display)
  expect(display.laneHeaderRows.length).toBe(LANES + 1)
  expect(screen.getAllByTestId('multiway-gene-label').length).toBe(
    placedLabels(display).length,
  )
  const [row] = display.laneHeaderRows
  const label = screen.getByTestId(`multiway-lane-label-${row!.assemblyName}`)
  const rowTop = label.parentElement!.style.top

  act(() => {
    display.setScrollTop(40)
  })
  expect(display.scrollTop).toBe(40)
  expect(mockRenders).toEqual({ rows: 0, labels: 0, laneRows: 0 })
  expect(label.parentElement!.style.top).toBe(rowTop)
  expect(label.parentElement!.parentElement!.style.transform).toBe(
    'translateY(-40px)',
  )
  expect(
    screen.getAllByTestId('multiway-gene-label')[0]!.parentElement!
      .parentElement!.style.transform,
  ).toBe('translate(0px, -40px)')
})

test("one lane's header change renders that row alone", async () => {
  const display = await stackWithGenes()
  renderOverlays(display)

  act(() => {
    display.setLaneColor(laneNames[4]!, 'rgb(255, 0, 0)')
  })
  expect(
    screen.getByTestId(`multiway-lane-color-${laneNames[4]}`).style
      .backgroundColor,
  ).toBe('rgb(255, 0, 0)')
  expect(mockRenders.rows).toBe(1)
})

test('a scrolled stack draws the layers of the lanes on screen, and a scroll inside one band keeps them', async () => {
  const display = await stackWithGenes()
  const { rows } = display.stackGeometry
  const drawnRows = () =>
    [...display.renderLayers.values()].flatMap(layer =>
      layer.kind === 'glyphs' && layer.ySpan && layer.row !== undefined
        ? [layer.row]
        : [],
    )
  let builds = 0
  const stop = autorun(() => {
    void display.renderLayers
    builds++
  })
  expect(display.scrollContentHeight).toBeGreaterThan(display.height)
  expect(display.renderLayers.size).toBeLessThan(display.namedLayers.length)
  expect(Math.min(...drawnRows())).toBe(0)
  expect(rows[Math.max(...drawnRows())]!.bandStart).toBeLessThan(display.height)
  expect(rows[Math.max(...drawnRows()) + 1]!.bandStart).toBeGreaterThanOrEqual(
    display.height,
  )

  display.setScrollTop(1)
  expect(builds).toBe(1)

  display.setScrollTop(display.scrollContentHeight - display.height)
  expect(builds).toBe(2)
  expect(Math.max(...drawnRows())).toBe(LANES)
  expect(rows[Math.min(...drawnRows())]!.bandEnd).toBeGreaterThan(
    display.scrollTop,
  )
  expect([...display.renderLayers.values()].map(layer => layer.kind)).toEqual(
    expect.arrayContaining(['glyphs', 'ribbons']),
  )
  stop()
})

function laneRows() {
  return [
    ...screen
      .getByTestId('multiway-gene-labels')
      .querySelectorAll<HTMLElement>('div'),
  ].filter(e => e.style.getPropertyValue('--lane-sign'))
}

test("a lane's slide renders no gene label and moves that lane's row alone", async () => {
  const display = await stackWithGenes()
  const pinnable = display.ribbonGeometry.targets.find(
    target => target.groupKey !== undefined,
  )!
  display.setHoverTarget({ ...pinnable, trackId: 'multiway_track' })
  const pinned = placedLabels(display).find(label => label.pinned)!
  const slid = display.laneStack.lanes.findIndex(
    (lane, row) => row > 0 && row !== pinned.row,
  )
  renderOverlays(display)
  expect(screen.getAllByText(pinned.text).some(e => e.style.fontWeight)).toBe(
    true,
  )
  const rows = laneRows()
  const offsets = () => rows.map(row => row.style.left)
  const before = offsets()

  act(() => {
    display.setLaneDragPx(display.laneStack.lanes[slid]!.assemblyName, 12)
  })
  expect(mockRenders.labels).toBe(0)
  expect(offsets().filter((offset, i) => offset !== before[i])).toEqual(['12%'])
})

test('a zoom step inside the stamp renders no header row, gene label or lane row, and rescales their one container', async () => {
  const display = await stackWithGenes()
  renderOverlays(display)
  const rows = laneRows()
  expect(rows.length).toBeGreaterThan(1)

  act(() => {
    display.lgv.zoomTo(display.lgv.bpPerPx * 0.9)
  })
  expect(display.viewScale).toBeCloseTo(1 / 0.9)
  expect(mockRenders).toEqual({ rows: 0, labels: 0, laneRows: 0 })
  expect(Number.parseFloat(rows[0]!.parentElement!.style.width)).toBeCloseTo(
    100 / 0.9,
  )
  for (const row of rows) {
    expect(row.style.width).toBe('100%')
  }
})

test('a pan beside the tree renders no gene label', async () => {
  const display = await stackWithGenes()
  setConf(
    display,
    ['rows', 'tree', 'newick'],
    `(${['volvox', ...laneNames].join(',')});`,
  )
  expect(display.treeGutterPx).toBeGreaterThan(0)
  renderOverlays(display)
  expect(screen.getAllByTestId('multiway-gene-label').length).toBeGreaterThan(0)

  const { offsetPx } = display.lgv
  const { offset } = display.viewMap
  act(() => {
    display.lgv.scrollTo(offsetPx + 10)
    display.lgv.scrollTo(offsetPx + 20)
  })
  expect(display.viewMap.offset).toBe(offset - 20)
  expect(mockRenders).toEqual({ rows: 0, labels: 0, laneRows: 0 })
})

test("a gene label starts at its box's left end on screen, on a mirrored lane too", async () => {
  const display = await stackWithGenes()
  renderOverlays(display)
  const { left, width } = placedLabels(display)[0]!
  expect(screen.getAllByTestId('multiway-gene-label')[0]!.style.left).toBe(
    `calc(var(--lane-sign) * ${left}% + min(0%, var(--lane-sign) * ${width}%))`,
  )
})

test('a lane dragged while the stack is scrolled drops on the lane under the pointer', async () => {
  const display = await stackWithGenes()
  renderOverlays(display)
  act(() => {
    display.setScrollTop(40)
  })
  const { lanes } = display.laneStack
  const [, first, , third] = lanes
  const label = screen.getByTestId(`multiway-lane-label-${first!.assemblyName}`)
  const press = { button: 0, pointerId: 1 }

  fireEvent.pointerDown(label, { ...press, clientY: first!.bandStart - 38 })
  fireEvent.pointerMove(label, { ...press, clientY: third!.bandStart - 38 })
  expect(
    Number.parseFloat(screen.getByTestId('multiway-lane-drop').style.top),
  ).toBeCloseTo(third!.bandStart, 2)
  fireEvent.pointerUp(label, { ...press, clientY: third!.bandStart - 38 })
  expect(display.rowAssemblies.indexOf(first!.assemblyName)).toBe(
    display.rowAssemblies.indexOf(third!.assemblyName) + 1,
  )
})

test('a stack with no lanes kept counts the lanes past its capacity in a notice that opens the lane picker', async () => {
  const { display, session } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', ...laneNames],
    geneTracks: [],
    rpc: () => new Promise(() => {}),
  })
  display.setFeatures(anchorFeatures())
  await until(() => display.rowAssemblies.length > 0)
  renderOverlays(display)
  const notice = screen.getByTestId('multiway-more-lanes')
  expect(notice.textContent).toBe(
    `${LANES - display.laneCapacity} more lanes · Choose lanes…`,
  )
  fireEvent.click(notice)
  expect(session.queuedDialogs).toHaveLength(1)

  act(() => {
    setConf(display, ['rows', 'kept'], laneNames)
  })
  expect(screen.queryByTestId('multiway-more-lanes')).toBeNull()
})

test('a frame draws the unmatched-gene ticks of the lanes on screen alone, wherever the stack is scrolled', async () => {
  const display = await stackWithGenes()
  display.setFeatures([
    ...anchorFeatures(),
    ...laneNames.map(
      lane =>
        new SimpleFeature({
          uniqueId: `${lane}-elsewhere`,
          name: 'elsewhere',
          refName: 'ctgA',
          start: 620,
          end: 690,
          strand: 1,
          mate: { assemblyName: lane, refName: 'ctgZ', start: 100, end: 170 },
        }),
    ),
  ])
  await until(() => display.unelectedLanes.every(l => l.matches.keys.length))
  expect(display.unelectedLanes).toHaveLength(LANES)

  let tops: number[] = []
  let top = 0
  const ctx = {
    setTransform() {},
    clearRect() {
      tops = []
    },
    save() {},
    restore() {},
    translate(_x: number, y: number) {
      top = y
    },
    beginPath() {},
    rect() {
      tops.push(top)
    },
    fill() {},
  }
  const getContext = jest
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockImplementation(
      (() => ctx) as unknown as HTMLCanvasElement['getContext'],
    )
  render(<LaneUnelectedMarks model={display} />)
  const expectOnScreen = () => {
    const { height, scrollTop } = display
    expect(tops).toEqual(
      display.unelectedLanes
        .filter(l => l.top + l.markPx > scrollTop && l.top < scrollTop + height)
        .map(l => l.top - scrollTop),
    )
    expect(tops.length).toBeGreaterThan(0)
    expect(tops.length).toBeLessThan(LANES)
  }
  expectOnScreen()
  act(() => {
    display.setScrollTop(display.scrollContentHeight - display.height)
  })
  expectOnScreen()
  getContext.mockRestore()
})
