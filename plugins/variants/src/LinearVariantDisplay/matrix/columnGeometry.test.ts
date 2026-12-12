import { sidebarPanelWidth } from '@jbrowse/tree-sidebar'
import { autorun } from 'mobx'

import {
  cellDataOf,
  cellPayloadOf,
  featureInfoOf,
} from '../../shared/cellData.fixture.ts'
import { createTestEnvironment } from './testEnv.ts'

import type { CellDataResult } from '../../VariantRPC/executeVariantCellData.ts'

// The matrix lays columns out by feature index, so only the positional fields of
// the payload matter here; there are no samples, so no cells paint.
function matrixCellData(starts: number[], refNames?: string[]): CellDataResult {
  return cellDataOf({
    simplifiedFeatures: starts.map((start, i) => ({
      id: `v${i}`,
      data: {
        start,
        end: start + 1,
        refName: refNames?.[i] ?? 'ctgA',
        name: `v${i}`,
      },
    })),
    perRegionCellData: {
      0: cellPayloadOf(
        starts.map((_, i) => featureInfoOf(`v${i}`)),
        {
          featurePositions: Uint32Array.from(
            starts.flatMap(start => [start, start + 1]),
          ),
        },
      ),
    },
  })
}

// Four variants in an 8kb window shown at bpPerPx 40, so the content is exactly
// the 200px viewport: four 50px columns, the widest a column draws, and each
// variant's genomic x is its own bp/40 (or mirrored, on a reversed region).
function loadedDisplay({
  reversed = false,
  starts = [0, 1000, 3000, 7000],
  refNames,
  bpPerPx = 40,
  width = 8000 / bpPerPx,
  offsetPx = 0,
  sampleNames = [],
}: {
  reversed?: boolean
  starts?: number[]
  refNames?: string[]
  bpPerPx?: number
  width?: number
  offsetPx?: number
  sampleNames?: string[]
} = {}) {
  const { createDisplay } = createTestEnvironment()
  const { display, view } = createDisplay()
  view.setWidth(width)
  view.setDisplayedRegions([
    { assemblyName: 'volvox', start: 0, end: 8000, refName: 'ctgA', reversed },
  ])
  view.zoomTo(bpPerPx)
  view.scrollTo(offsetPx)
  if (sampleNames.length) {
    display.setSources(sampleNames.map(name => ({ name })))
    display.setRowHeight(20)
  }
  display.setCellData(matrixCellData(starts, refNames))
  return { display, view }
}

// a switch to the other layout drops the held payload at once, so no payload
// the genomic layout fetched is ever laid out as columns
test('switching the layout drops the held payload', () => {
  const { display } = loadedDisplay()
  expect(display.columnGeometry.n).toBe(4)

  display.setVariantLayout('genomic')

  expect(display.cellData).toBeUndefined()
  expect(display.columnGeometry.n).toBe(0)
  expect(display.connectorLineCoords).toEqual([])
})

test('columns are evenly pitched across the content width', () => {
  const { display } = loadedDisplay()

  expect(display.columnGeometry).toEqual({ n: 4, columnWidth: 50, left: 0 })
  expect(display.connectorLineCoords).toEqual([
    { mx: 25, gx: 0, label: 'v0' },
    { mx: 75, gx: 25, label: 'v1' },
    { mx: 125, gx: 75, label: 'v2' },
    { mx: 175, gx: 175, label: 'v3' },
  ])
})

// The crosshair reads the same per-column list the field draws from, which is
// what `connectorCoordsByColumn` is for — the highlight IS one of the lines
// rather than a second computation of where that line goes, so it carries the
// label too.
test('the crosshair anchors to the column it sits in, not the nearest edge', () => {
  const { display } = loadedDisplay()

  // anywhere inside column 2 (100-150px) resolves to that column's center and
  // its own variant's genomic x
  expect(display.connectorLineAtScreenX(110)).toEqual(
    display.connectorLineCoords[2],
  )
  expect(display.connectorLineAtScreenX(149)).toEqual({
    mx: 125,
    gx: 75,
    label: 'v2',
  })
  expect(display.connectorLineAtScreenX(151)).toEqual({
    mx: 175,
    gx: 175,
    label: 'v3',
  })
})

// A reversed region takes no special case here at all: the worker reflects that
// region's features onto themselves before shipping them (orderByScreenPosition),
// so the payload below is descending in bp and the display just lays it out.
// What the display must not do is re-derive an orientation of its own — the
// mirror this replaced was a second opinion about which way the axis ran, and
// wrong whenever it disagreed with the order it was given.
test('a reversed region is drawn from the order the worker sent', () => {
  const { display } = loadedDisplay({
    reversed: true,
    starts: [7000, 3000, 1000, 0],
  })

  // gx on a reversed region is (8000 - bp) / 40, so both axes ascend together:
  // no connector crosses another
  expect(display.connectorLineCoords).toEqual([
    { mx: 25, gx: 25, label: 'v0' },
    { mx: 75, gx: 125, label: 'v1' },
    { mx: 125, gx: 175, label: 'v2' },
    { mx: 175, gx: 200, label: 'v3' },
  ])
  expect(display.connectorLineAtScreenX(25)).toEqual({
    mx: 25,
    gx: 25,
    label: 'v0',
  })
})

// A column still occupies its slot when its feature has no genomic x — the
// refName left the displayed regions, so there is nothing on the ruler to point
// at and the line is dropped. The crosshair must keep counting columns, not
// drawn lines: indexing the filtered list instead answers with the NEXT
// variant's connector for every column past the gap.
test('a column with no genomic x drops its line without shifting the rest', () => {
  const { display } = loadedDisplay({
    refNames: ['ctgA', 'ctgB', 'ctgA', 'ctgA'],
  })

  expect(display.connectorLineCoords).toEqual([
    { mx: 25, gx: 0, label: 'v0' },
    { mx: 125, gx: 75, label: 'v2' },
    { mx: 175, gx: 175, label: 'v3' },
  ])
  // column 1 is the dropped one; columns 2 and 3 still answer with their own
  expect(display.connectorLineAtScreenX(75)).toBeUndefined()
  expect(display.connectorLineAtScreenX(125)).toEqual({
    mx: 125,
    gx: 75,
    label: 'v2',
  })
})

test('there is no connector off either end of the matrix', () => {
  const { display } = loadedDisplay()

  expect(display.connectorLineAtScreenX(-1)).toBeUndefined()
  expect(display.connectorLineAtScreenX(200)).toBeUndefined()
})

test('no data means no columns and no connectors', () => {
  const { createDisplay } = createTestEnvironment()
  const { display } = createDisplay()

  expect(display.columnGeometry.columnWidth).toBe(0)
  expect(display.connectorLineCoords).toEqual([])
  expect(display.connectorLineAtScreenX(400)).toBeUndefined()
})

// The matrix body sizes its canvas off `matrixWidth`, and it is an observer, so
// what it reads is what re-renders it. Reading the width out of `renderState`
// instead looks equivalent — the field holds this same number — but that getter
// also carries `scrollTop`, so every wheel frame over the rows invalidated the
// component that mounts the canvas and the whole hit-test wiring under it. Same
// reason `MatrixBodyOffset` is its own observer, one file over.
test('scrolling the rows does not invalidate the width the canvas is sized by', () => {
  const { display } = loadedDisplay()
  display.setSources(Array.from({ length: 40 }, (_, i) => ({ name: `HG${i}` })))
  display.setRowHeight(50)
  expect(display.scrollableHeight).toBeGreaterThan(0)

  let widthReads = 0
  const stop = autorun(() => {
    void display.matrixWidth
    widthReads++
  })
  display.setScrollTop(50)
  display.setScrollTop(100)
  stop()

  expect(display.scrollTop).toBe(100)
  expect(widthReads).toBe(1)
})

// A GPU backend skips a block with no span, and a canvas nothing painted
// leaves the display on its loading scrim.
test('a window with no variants still gives the matrix a block with a span', () => {
  const { display } = loadedDisplay({ starts: [] })

  expect(display.columnGeometry.n).toBe(0)
  expect(display.matrixBlocks).toMatchObject([{ start: 0, end: 1 }])
})

// One base at the deepest zoom is 50px, so a lone SNP draws no wider than the
// genomic layout ever draws it, centred in the 800px content rather than
// stretched across it or tucked under the row sidebar at the left edge.
test('a lone variant draws one capped column centred in the content', () => {
  const { display } = loadedDisplay({ starts: [4000], bpPerPx: 10 })

  expect(display.matrixWidth).toBe(50)
  expect(display.columnGeometry).toEqual({ n: 1, columnWidth: 50, left: 375 })
  expect(display.matrixBlocks).toMatchObject([
    { start: 0, end: 1, screenStartPx: 0, screenEndPx: 50 },
  ])
  expect(display.connectorLineCoords).toEqual([
    { mx: 400, gx: 400, label: 'v0' },
  ])
  expect(display.connectorLineAtScreenX(374)).toBeUndefined()
  expect(display.connectorLineAtScreenX(375)).toEqual({
    mx: 400,
    gx: 400,
    label: 'v0',
  })
  expect(display.connectorLineAtScreenX(425)).toBeUndefined()
})

test('a few capped columns sit together, centred', () => {
  const { display } = loadedDisplay({ starts: [1000, 7000, 7500], bpPerPx: 10 })

  expect(display.columnGeometry).toEqual({ n: 3, columnWidth: 50, left: 325 })
  expect(display.connectorLineCoords.map(c => c.mx)).toEqual([350, 400, 450])
})

// Scrolled 100px left of the genome's start, the 700px view shows 600px of
// content from 100px in, and the column centres in that content.
test('a capped column centres in content that starts right of the viewport edge', () => {
  const { display, view } = loadedDisplay({
    starts: [1000],
    bpPerPx: 10,
    width: 700,
    offsetPx: -100,
  })

  expect(view.offsetPx).toBe(-100)
  expect(display.columnGeometry).toEqual({ n: 1, columnWidth: 50, left: 375 })
  expect(display.connectorLineCoords).toEqual([
    { mx: 400, gx: 200, label: 'v0' },
  ])
})

// The row labels cover the content's left, so the columns centre in what is
// left of the 700px view right of them, rather than starting under the names.
test('capped columns centre right of the row labels', () => {
  const { display } = loadedDisplay({
    starts: [500, 1000, 1500, 2000, 2500, 3000, 3500, 4000],
    bpPerPx: 10,
    width: 700,
    sampleNames: ['HG00096', 'HG00097'],
  })
  const labels = sidebarPanelWidth(display.svgSidebar)

  expect(labels).toBeGreaterThan(0)
  expect(display.columnGeometry).toEqual({
    n: 8,
    columnWidth: 50,
    left: Math.floor((labels + 700 - 400) / 2),
  })
  expect(display.columnGeometry.left).toBeGreaterThanOrEqual(labels)
})

// Fourteen capped columns are 700px, wider than the span right of the labels,
// so the matrix keeps to the content, ending at its right edge.
test('capped columns wider than the span right of the labels end at the content edge', () => {
  const { display } = loadedDisplay({
    starts: Array.from({ length: 14 }, (_, i) => 500 * i),
    bpPerPx: 10,
    sampleNames: ['HG00096 Finnish in Finland', 'HG00097 British in England'],
  })

  expect(sidebarPanelWidth(display.svgSidebar)).toBeGreaterThan(100)
  expect(display.columnGeometry).toEqual({ n: 14, columnWidth: 50, left: 100 })
})
