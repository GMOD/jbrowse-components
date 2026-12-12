import {
  cellDataOf,
  cellPayloadOf,
  featureInfoOf,
} from '../../shared/cellData.fixture.ts'
import { f2 } from '../../shared/constants.ts'
import { findCellIndex } from '../components/variantCellLookup.ts'
import { variantMatrixSurface } from './VariantMatrixComponent.tsx'
import { createTestEnvironment } from './testEnv.ts'

import type { CellDataResult } from '../../VariantRPC/executeVariantCellData.ts'
import type { VariantCellData } from '../components/computeVariantCells.ts'

// Two sites over two samples, every cell called: S0 is hom-ref at both, S1
// carries the alt at both, so the reference bucket holds S0's two cells and the
// non-reference bucket S1's. Rows are named in the worker's order, and the
// sources below reverse it, so a screen row is not its worker row.
const ROW_NAMES = ['S0', 'S1']
const SOURCES = [
  { name: 'S1', sampleName: 'S1' },
  { name: 'S0', sampleName: 'S0' },
]

function matrixCellData(cells?: Partial<VariantCellData>): CellDataResult {
  return cellDataOf({
    rowNames: ROW_NAMES,
    simplifiedFeatures: [0, 1000].map((start, i) => ({
      id: `v${i}`,
      data: { start, end: start + 1, refName: 'ctgA', name: `v${i}` },
    })),
    genotypeDict: ['0/0', '1/1'],
    sampleNames: ROW_NAMES,
    perRegionCellData: {
      0: cellPayloadOf(
        [0, 1].map(i =>
          featureInfoOf(`v${i}`, { genotypeCodes: Uint32Array.of(1, 2) }),
        ),
        {
          // reference bucket first, then non-reference, each feature-major
          cellFeatureIndices: Uint32Array.of(0, 1, 0, 1),
          cellRowIndices: Uint32Array.of(0, 0, 1, 1),
          cellColors: Uint32Array.of(
            0xffcccccc,
            0xffcccccc,
            0xff0000ff,
            0xff0000ff,
          ),
          cellAltDosage: Uint8Array.of(0, 0, 255, 255),
          numCells: 4,
          refCellCount: 2,
          featurePositions: Uint32Array.of(0, 1, 1000, 1001),
          ...cells,
        },
      ),
    },
  })
}

// An 8kb window at bpPerPx 10 fills the 800px viewport, and the two columns
// take their 50px cap, centred with the row labels hidden: the matrix runs
// from 350px to 450px.
function loadedDisplay() {
  const { display, view } = createTestEnvironment().createDisplay()
  view.setDisplayedRegions([
    { assemblyName: 'volvox', start: 0, end: 8000, refName: 'ctgA' },
  ])
  view.zoomTo(10)
  view.scrollTo(0)
  display.setSources(SOURCES)
  display.setRowHeight(20)
  display.setShowRowLabels(false)
  display.setCellData(matrixCellData())
  return display
}

test('the hovered cell lights the box its instance painted, in the chrome', () => {
  const display = loadedDisplay()
  expect(display.hoverInk).toEqual([])

  // S1's cell at site 1: worker row 1, drawn on screen row 0
  display.setHovered({ kind: 'matrixCell', cell: { cellIndex: 3 } })
  const { rowsTopOffset } = display
  expect(display.columnGeometry).toEqual({ n: 2, columnWidth: 50, left: 350 })
  expect(display.hoverInk).toHaveLength(1)
  const { left, top, width, height } = display.hoverInk[0]!
  expect(left).toBeCloseTo(400 - f2)
  expect(top).toBeCloseTo(rowsTopOffset)
  expect(width).toBeCloseTo(50 + f2)
  expect(height).toBeCloseTo(20)
  expect(display.highlightStyle).toBe('box')
})

test('the hit names the drawn cell the tooltip reports, and the hover lights it', () => {
  const display = loadedDisplay()
  const surface = variantMatrixSurface(display)

  // column 1, screen row 1: S0 at site 1, a reference cell
  const hit = surface.getHit(60, 25)!
  expect(hit.fields.sampleName).toBe('S0')
  expect(hit.fields.genotype).toBe('0/0')
  expect(hit.cell).toEqual({
    cellIndex: findCellIndex(display.paintedRegionRows.get(0)!, 1, 0),
  })
  expect(hit.cell!.cellIndex).toBe(1)

  surface.onHover!(hit)
  expect(display.hoveredMatrixCell).toEqual({ cellIndex: 1 })
  expect(display.hoverInk[0]!.top).toBeCloseTo(display.rowsTopOffset + 20)

  display.clearHoveredFeature()
  expect(display.hoveredMatrixCell).toBeUndefined()
  expect(display.hoverInk).toEqual([])
})

// a haplotype past its sample's ploidy decodes the sample's genotype but
// draws blank, and a blank cell reports nothing, as at genomic positions
test('a genotype the worker drew no cell for does not hover', () => {
  const display = loadedDisplay()
  // a hom-ref call at S0, site 0, but the reference bucket holds only site 1
  display.setCellData(
    matrixCellData({
      cellFeatureIndices: Uint32Array.of(1, 0, 1),
      cellRowIndices: Uint32Array.of(0, 1, 1),
      cellColors: Uint32Array.of(0xffcccccc, 0xff0000ff, 0xff0000ff),
      numCells: 3,
      refCellCount: 1,
    }),
  )
  expect(variantMatrixSurface(display).getHit(10, 25)).toBeUndefined()
})

test('the tooltip reports an insertion on the cells the painter drew as alt', () => {
  const display = loadedDisplay()
  const { featureInfo } = matrixCellData().perRegionCellData[0]!
  display.setCellData(
    matrixCellData({
      cellAltDosage: Uint8Array.of(0, 0, 255, 0),
      featureInfo: featureInfo.map(f => ({ ...f, insertedBp: 5 })),
    }),
  )
  const insertion = (x: number, y: number) =>
    variantMatrixSurface(display).getHit(x, y)!.fields.insertion
  expect(insertion(10, 5)).toBe('5bp')
  expect(insertion(60, 5)).toBe('')
  expect(insertion(60, 25)).toBe('')
})
