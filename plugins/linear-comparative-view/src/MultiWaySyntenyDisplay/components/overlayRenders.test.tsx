import { createJBrowseTheme } from '@jbrowse/core/ui'
import { SimpleFeature } from '@jbrowse/core/util'
import { ThemeProvider } from '@mui/material'
import { act, fireEvent, render, screen } from '@testing-library/react'

import { LaneGene } from '../geneGlyph.ts'
import { createDisplayWithSession, heldSpecs } from '../testEnv.ts'
import LaneGeneLabels from './LaneGeneLabels.tsx'
import LaneHeaders from './LaneHeaders.tsx'

import type * as LaneHeaderModule from '../laneHeader.ts'
import type { MultiWaySyntenyDisplayModel } from '../model.ts'
import type * as DisplayUi from '@jbrowse/display-ui'
import type * as MobxReact from 'mobx-react'
import type { ComponentProps, createElement as CreateElement } from 'react'

const mockRenders = { rows: 0, labels: 0 }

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
  expect(mockRenders).toEqual({ rows: 0, labels: 0 })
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

function laneRows() {
  return [
    ...screen
      .getByTestId('multiway-gene-labels')
      .querySelectorAll<HTMLElement>('div'),
  ].filter(e => e.style.getPropertyValue('--lane-scale'))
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
  const offsets = () =>
    rows.map(row => row.style.getPropertyValue('--lane-offset'))
  const before = offsets()

  act(() => {
    display.setLaneDragPx(display.laneStack.lanes[slid]!.assemblyName, 12)
  })
  expect(mockRenders.labels).toBe(0)
  expect(offsets().filter((offset, i) => offset !== before[i])).toEqual([
    '12px',
  ])
})

test('a zoom step inside the stamp renders no header row and no gene label, and rescales every lane row', async () => {
  const display = await stackWithGenes()
  renderOverlays(display)
  const rows = laneRows()
  expect(rows.length).toBeGreaterThan(1)

  act(() => {
    display.lgv.zoomTo(display.lgv.bpPerPx * 0.9)
  })
  expect(display.viewScale).toBeCloseTo(1 / 0.9)
  expect(mockRenders).toEqual({ rows: 0, labels: 0 })
  for (const row of rows) {
    expect(Number(row.style.getPropertyValue('--lane-scale'))).toBeCloseTo(
      1 / 0.9,
    )
  }
})

function resolvedLeft(label: HTMLElement) {
  const row = label.parentElement!.style
  const scale = Number(row.getPropertyValue('--lane-scale'))
  const offset = Number.parseFloat(row.getPropertyValue('--lane-offset'))
  const [, left, width] =
    /^calc\(var\(--lane-scale\) \* (\S+)px \+ var\(--lane-offset\) \+ min\(0px, var\(--lane-scale\) \* (\S+)px\)\)$/.exec(
      label.style.left,
    )!
  return scale * Number(left) + offset + Math.min(0, scale * Number(width))
}

test("a gene label starts at its box's left end on screen, on a mirrored lane too", async () => {
  const display = await stackWithGenes()
  renderOverlays(display)
  const placed = placedLabels(display).find(label => label.row > 0)!
  const label = screen
    .getAllByText(placed.text)
    .find(e =>
      e.style.left.startsWith(`calc(var(--lane-scale) * ${placed.left}px `),
    )!
  const row = label.parentElement!

  row.style.setProperty('--lane-scale', '2')
  row.style.setProperty('--lane-offset', '10px')
  expect(resolvedLeft(label)).toBeCloseTo(2 * placed.left + 10)

  row.style.setProperty('--lane-scale', '-1')
  row.style.setProperty('--lane-offset', '800px')
  expect(resolvedLeft(label)).toBeCloseTo(800 - placed.left - placed.width)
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
