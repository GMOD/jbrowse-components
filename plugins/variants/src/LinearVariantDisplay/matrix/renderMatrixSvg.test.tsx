import { createCanvas } from '@napi-rs/canvas'
import { render } from '@testing-library/react'

import {
  cellDataOf,
  cellPayloadOf,
  featureInfoOf,
} from '../../shared/cellData.fixture.ts'
import { renderSvg } from './renderMatrixSvg.tsx'
import { createTestEnvironment } from './testEnv.ts'

import type { Canvas } from '@napi-rs/canvas'

jest.mock('@jbrowse/core/svg/svgReady', () => ({
  ...jest.requireActual('@jbrowse/core/svg/svgReady'),
  awaitSvgReady: () => Promise.resolve(),
}))

const COLUMNS = 1100
const CARRIER = 500
const SAMPLES = ['S0', 'S1']

// 1100 sites in 800 CSS px, so a column is 0.73 px, or 1.45 px of a raster at
// the export's 2x. S0 carries the alt at one site and S1 at none.
function crowdedDisplay() {
  const { display, view } = createTestEnvironment().createDisplay()
  view.setDisplayedRegions([
    { assemblyName: 'volvox', start: 0, end: 8000, refName: 'ctgA' },
  ])
  view.zoomTo(10)
  view.scrollTo(0)
  const sites = Array.from({ length: COLUMNS }, (_, i) => i)
  const cells = sites.flatMap(site => SAMPLES.map((_, row) => ({ site, row })))
  const isAlt = (c: { site: number; row: number }) =>
    c.site === CARRIER && c.row === 0
  const drawn = [...cells.filter(c => !isAlt(c)), ...cells.filter(isAlt)]
  display.setSources(SAMPLES.map(name => ({ name, sampleName: name })))
  display.setHeight(400)
  display.setRowHeight(20)
  display.setShowRowLabels(false)
  display.setCellData(
    cellDataOf({
      rowNames: SAMPLES,
      simplifiedFeatures: sites.map(i => ({
        id: `v${i}`,
        data: { start: i * 7, end: i * 7 + 1, refName: 'ctgA', name: `v${i}` },
      })),
      genotypeDict: ['0/0', '1/1'],
      sampleNames: SAMPLES,
      perRegionCellData: {
        0: cellPayloadOf(
          sites.map(i => featureInfoOf(`v${i}`)),
          {
            cellFeatureIndices: Uint32Array.from(drawn, c => c.site),
            cellRowIndices: Uint32Array.from(drawn, c => c.row),
            cellColors: Uint32Array.from(drawn, c =>
              isAlt(c) ? 0xff0000ff : 0xffcccccc,
            ),
            cellAltDosage: Uint8Array.from(drawn, c => (isAlt(c) ? 255 : 0)),
            numCells: drawn.length,
            refCellCount: drawn.length - 1,
            featurePositions: Uint32Array.from(
              sites.flatMap(i => [i * 7, i * 7 + 1]),
            ),
          },
        ),
      },
    }),
  )
  return display
}

describe.each([1, 1.25, 2])('exported from a screen at %p', dpr => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'devicePixelRatio', {
      value: dpr,
      writable: true,
      configurable: true,
    })
  })

  test('a raster draws a lone carrier in its own color', async () => {
    const display = crowdedDisplay()
    const layers: Canvas[] = []
    render(
      <svg>
        {await renderSvg(display, {
          rasterizeLayers: true,
          createCanvas: (w, h) => {
            const canvas = createCanvas(w, h)
            layers.push(canvas)
            return canvas as unknown as HTMLCanvasElement
          },
        })}
      </svg>,
    )
    const matrix = layers.find(
      l => l.height === 2 * display.renderState.canvasHeight,
    )!
    expect(matrix.width).toBe(1600)
    const { data } = matrix.getContext('2d').getImageData(0, 20, 1600, 1)
    const reds = Array.from({ length: 1600 }, (_, x) =>
      data.slice(x * 4, x * 4 + 4).join(','),
    ).filter(rgba => rgba === '255,0,0,255')
    expect(reds.length).toBeGreaterThan(0)
  })

  test('a vector layer draws it as one opaque rect', async () => {
    const { container } = render(
      <svg>{await renderSvg(crowdedDisplay(), {})}</svg>,
    )
    const reds = [...container.querySelectorAll('rect')].filter(r =>
      /rgba?\(255,\s*0,\s*0|#ff0000/.test(r.getAttribute('fill') ?? ''),
    )
    expect(reds).toHaveLength(1)
    expect(Number(reds[0]!.getAttribute('fill-opacity') ?? 1)).toBe(1)
  })
})
