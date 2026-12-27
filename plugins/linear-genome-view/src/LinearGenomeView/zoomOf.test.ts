import { createTestSession } from '@jbrowse/web/testUtils'

import type { LinearGenomeViewModel } from './index.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const region = {
  assemblyName: 'volMyt1',
  refName: 'ctgA',
  start: 0,
  end: 1_000_000,
}

function addLgv(
  session: ReturnType<typeof createTestSession>,
  snapshot: { id: string; zoomOf?: string; header?: { show: boolean } },
  end = region.end,
): LinearGenomeViewModel {
  const view = session.addView('LinearGenomeView', {
    ...snapshot,
    displayedRegions: [{ ...region, end }],
  })
  view.setWidth(800)
  return view
}

function setup({
  zoomOf = 'overview',
  showHeader = true,
  sourceEnd = region.end,
  windowBp = 10_000,
  windowStart = 500_000,
} = {}) {
  const session = createTestSession()
  for (const name of ['volMyt1', 'volMyt2']) {
    session.addAssemblyConf({
      name,
      sequence: {
        trackId: `${name}-seq`,
        type: 'ReferenceSequenceTrack',
        adapter: {
          type: 'FromConfigSequenceAdapter',
          features: [
            { refName: 'ctgA', uniqueId: 'a', start: 0, end: 1_000_000 },
          ],
        },
      },
    })
  }
  const overview = addLgv(session, { id: 'overview' }, sourceEnd)
  overview.showAllRegions()
  const closeUp = addLgv(session, {
    id: 'closeUp',
    zoomOf,
    header: { show: showHeader },
  })
  closeUp.setWindow(windowBp, windowStart)
  return { overview, closeUp }
}

test("the source marks the close-up's extent inside its own width", () => {
  const { overview } = setup()
  const [marker] = overview.zoomMarkers
  expect(overview.zoomMarkers).toHaveLength(1)
  expect(marker!.id).toBe('closeUp')
  expect(marker!.width).toBeGreaterThanOrEqual(3)
  expect(marker!.left).toBeGreaterThan(0)
  expect(marker!.left + marker!.width).toBeLessThan(overview.width)
  expect(marker!.left).toBeCloseTo(400, -1)
})

test('the close-up connects its marker to its full width', () => {
  const { overview, closeUp } = setup()
  const [marker] = overview.zoomMarkers
  expect(closeUp.zoomSource?.id).toBe('overview')
  expect(closeUp.zoomConnector).toEqual({
    top: { leftPx: marker!.left, rightPx: marker!.left + marker!.width },
    bottom: { leftPx: 0, rightPx: 800 },
  })
})

// two builds of one organism side by side share every chromosome name
function overviewOfTwo() {
  const views = setup()
  const second = { ...region, assemblyName: 'volMyt2' }
  views.overview.setDisplayedRegions([region, second])
  views.overview.showAllRegions()
  return { ...views, second }
}

test("the marker is on the close-up's own genome of two with one contig name", () => {
  const { overview, closeUp, second } = overviewOfTwo()
  expect(overview.zoomMarkers[0]!.left).toBeLessThan(overview.width / 2)
  closeUp.setDisplayedRegions([second])
  closeUp.setWindow(10_000, 500_000)
  expect(overview.zoomMarkers[0]!.left).toBeGreaterThan(overview.width / 2)
})

test('a highlight is drawn on its own genome of two with one contig name', () => {
  const { overview } = overviewOfTwo()
  const span = { refName: 'ctgA', start: 100_000, end: 200_000 }
  const regionPx = region.end / overview.bpPerPx
  const [first, second, other] = ['volMyt1', 'volMyt2', 'volMyt3'].map(
    assemblyName => overview.getHighlightCoords({ ...span, assemblyName }),
  )
  expect(second!.left - first!.left).toBeCloseTo(regionPx, -1)
  expect(second!.width).toBeCloseTo(first!.width, -1)
  // one on a genome not shown is not drawn on one that is
  expect(other).toBeUndefined()
})

test('the link adds nothing to the header', () => {
  const { closeUp } = setup({ showHeader: false })
  expect(closeUp.headerHeight).toBe(0)
})

test('a dangling zoomOf draws no connector and marks nothing', () => {
  const { overview, closeUp } = setup({ zoomOf: 'nowhere' })
  expect(closeUp.zoomSource).toBeUndefined()
  expect(closeUp.zoomConnector).toBeUndefined()
  expect(overview.zoomMarkers).toEqual([])
})

test('a close-up narrower than a pixel in the source still gets a 3px marker', () => {
  const { overview } = setup({ windowBp: 100 })
  expect(overview.zoomMarkers[0]!.width).toBe(3)
})

test('a close-up edge past the source regions clamps to their end', () => {
  const { overview } = setup({ sourceEnd: 500_000, windowStart: 495_000 })
  const [marker] = overview.zoomMarkers
  expect(marker!.left + marker!.width).toBeCloseTo(
    overview.displayedRegionsTotalPx - overview.offsetPx,
  )
  expect(marker!.width).toBeGreaterThan(3)
})

test('a minimized close-up is not marked', () => {
  const { overview, closeUp } = setup()
  closeUp.setMinimized(true)
  expect(overview.zoomMarkers).toEqual([])
})
