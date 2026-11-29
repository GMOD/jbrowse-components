import { act } from 'react'

import { render } from '@testing-library/react'

import { indexSnpHighlightGeometry } from './components/indexArms.ts'
import { renderSvg } from './renderSvg.tsx'
import { createLoadedDisplay } from './testEnv.ts'

jest.mock('@jbrowse/core/svg/svgReady', () => ({
  ...jest.requireActual('@jbrowse/core/svg/svgReady'),
  awaitSvgReady: () => Promise.resolve(),
}))

// A live figure (`useViewSvgFigure`) mounts the export in the page and freezes
// it against one snapshot, so nothing in it may follow the view: a pan that
// moved the labels and connector lines would slide them across the triangle
// drawn before it.
test('the exported labels and connector lines hold still while the view pans', async () => {
  const { display, view } = createLoadedDisplay({ region: { count: 4 } })
  display.setShowNames(true)

  const { container } = render(<svg>{await renderSvg(display, {})}</svg>)
  const drawn = container.innerHTML
  expect(drawn).toContain('>rs0<')
  expect(container.querySelectorAll('path').length).toBeGreaterThan(0)

  act(() => {
    view.scrollTo(300)
  })
  expect(container.innerHTML).toBe(drawn)
})

function displayWithData() {
  return createLoadedDisplay({ region: { count: 4 } }).display
}

test('the export draws the index SNP band where the screen does', async () => {
  const display = displayWithData()
  display.setIndexSnp(display.snps[2])
  const geometry = indexSnpHighlightGeometry(display)

  const { getByTestId } = render(<svg>{await renderSvg(display, {})}</svg>)
  const band = getByTestId('ld-index-snp-band')
  expect(geometry).toBeDefined()
  expect(band.getAttribute('d')).toBe(geometry?.d)
  expect(band.getAttribute('stroke-width')).toBe(`${geometry?.strokeWidth}`)
  expect(band.getAttribute('stroke-opacity')).toBe('0.35')
  expect(band.getAttribute('stroke')).not.toMatch(/rgba/)
})

test('the export draws no index SNP band without an index SNP', async () => {
  const display = displayWithData()

  const { queryByTestId } = render(<svg>{await renderSvg(display, {})}</svg>)
  expect(queryByTestId('ld-index-snp-band')).toBeNull()
})
