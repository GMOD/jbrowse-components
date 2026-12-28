import { render } from '@testing-library/react'

import { cellDataOf } from '../../shared/cellData.fixture.ts'
import { renderSvg } from '../renderSvg.tsx'
import { RECORDS_BAND_OFF, createTestEnvironment } from '../testEnv.ts'
import VariantRowShade from './VariantRowShade.tsx'

jest.mock('@jbrowse/core/svg/svgReady', () => ({
  ...jest.requireActual('@jbrowse/core/svg/svgReady'),
  awaitSvgReady: () => Promise.resolve(),
}))

const SOURCES = [
  { name: 'A', population: 'AFR' },
  { name: 'B', population: 'EUR' },
  { name: 'C', population: 'AFR' },
]
const NAMES = SOURCES.map(s => s.name)

function createDisplay(displayConfig: Record<string, unknown>) {
  const { display } = createTestEnvironment({
    displayConfig: { ...RECORDS_BAND_OFF, ...displayConfig },
  }).createDisplay()
  display.setSources(SOURCES)
  display.setCellData(cellDataOf({ rowNames: NAMES, sampleNames: NAMES }))
  return display
}

const shades = (display: ReturnType<typeof createDisplay>) =>
  render(<VariantRowShade model={display} />).container.querySelectorAll('rect')
    .length

test('tints banded rows once asked', () => {
  const display = createDisplay({ facet: 'population' })
  expect(display.showRowShade).toBe(false)
  expect(shades(display)).toBe(0)
  display.setShowRowShade(true)
  expect(display.rowBands).toHaveLength(2)
  expect(shades(display)).toBe(1)
})

test('draws nothing where the rows are not banded', () => {
  expect(shades(createDisplay({ rows: { axis: { shade: true } } }))).toBe(0)
})

test('the matrix layout exports no tint, as it shows none', async () => {
  const display = createDisplay({
    facet: 'population',
    variantLayout: 'columns',
    rows: { axis: { shade: true } },
  })
  expect(display.rowBands).toHaveLength(2)
  const { container } = render(<svg>{await renderSvg(display, {})}</svg>)
  expect(container.querySelector('[data-testid="row_band_shade"]')).toBeNull()
})

test('the SVG export puts the tint over the background, under the cells', async () => {
  const display = createDisplay({
    facet: 'population',
    rows: { axis: { shade: true } },
  })
  const { container } = render(<svg>{await renderSvg(display, {})}</svg>)
  const shade = container.querySelector('[data-testid="row_band_shade"]')!
  expect(shade.previousElementSibling?.getAttribute('fill')).toBe(
    display.rowBackground,
  )
})
