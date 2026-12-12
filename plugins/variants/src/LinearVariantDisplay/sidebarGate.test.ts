import {
  cellDataOf,
  cellPayloadOf,
  featureInfoOf,
} from '../shared/cellData.fixture.ts'
import { variantRowsSurface } from './components/VariantComponent.tsx'
import { variantMatrixSurface } from './matrix/VariantMatrixComponent.tsx'
import { createTestEnvironment } from './testEnv.ts'

const ROW_NAMES = ['S0', 'S1']

// Sixteen 500bp records over two samples, every cell called, so a cell sits
// under every pixel of an 800px view of 8kb in either layout: sixteen columns
// one base wide at the deepest zoom fill it.
const RECORDS = Array.from({ length: 16 }, (_, i) => i)
const LENGTH = 500

function cellData() {
  return cellDataOf({
    rowNames: ROW_NAMES,
    simplifiedFeatures: RECORDS.map(i => ({
      id: `v${i}`,
      data: {
        start: i * LENGTH,
        end: (i + 1) * LENGTH,
        refName: 'ctgA',
        name: `v${i}`,
      },
    })),
    genotypeDict: ['0/0', '1/1'],
    sampleNames: ROW_NAMES,
    perRegionCellData: {
      0: cellPayloadOf(
        RECORDS.map(i =>
          featureInfoOf(`v${i}`, {
            length: LENGTH,
            genotypeCodes: Uint32Array.of(1, 2),
          }),
        ),
        {
          cellFeatureIndices: Uint32Array.from([...RECORDS, ...RECORDS]),
          cellRowIndices: Uint32Array.from(
            [0, 1].flatMap(row => RECORDS.map(() => row)),
          ),
          cellColors: Uint32Array.from(
            [0xffcccccc, 0xff0000ff].flatMap(color => RECORDS.map(() => color)),
          ),
          cellAltDosage: Uint8Array.from(
            [0, 255].flatMap(dosage => RECORDS.map(() => dosage)),
          ),
          numCells: 2 * RECORDS.length,
          refCellCount: RECORDS.length,
          featurePositions: Uint32Array.from(
            RECORDS.flatMap(i => [i * LENGTH, (i + 1) * LENGTH]),
          ),
        },
      ),
    },
  })
}

function loaded(variantLayout: 'genomic' | 'columns', tree?: string) {
  const { display, view } = createTestEnvironment({
    displayConfig: { variantLayout, ...(tree ? { rows: { tree } } : {}) },
  }).createDisplay()
  view.setDisplayedRegions([
    { assemblyName: 'volvox', start: 0, end: 8000, refName: 'ctgA' },
  ])
  view.zoomTo(10)
  view.scrollTo(0)
  display.setSources(ROW_NAMES.map(name => ({ name, sampleName: name })))
  display.setRowHeight(20)
  display.setCellData(cellData())
  return display
}

// The sidebar's hit box stacks over the canvas, but a click or right-click
// reaching the canvas under it must still find no cell there.
test.each(['genomic', 'columns'] as const)(
  'the %s layout hits no cell under the tree sidebar, and the cell past it',
  layout => {
    const surface =
      layout === 'genomic' ? variantRowsSurface : variantMatrixSurface
    const bare = loaded(layout)
    expect(bare.sidebarBounds.right).toBe(0)
    expect(surface(bare).getHit(10, 25)).toBeDefined()

    const treed = loaded(layout, '(S0,S1);')
    expect(treed.sidebarBounds.right).toBeGreaterThan(10)
    expect(surface(treed).getHit(10, 25)).toBeUndefined()
    expect(surface(treed).getHit(treed.sidebarBounds.right, 25)).toBeDefined()
  },
)
