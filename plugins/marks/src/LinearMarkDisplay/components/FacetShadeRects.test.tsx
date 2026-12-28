import { PaletteProvider } from '@jbrowse/core/ui/PaletteContext'
import { resolvePalette } from '@jbrowse/core/ui/palette'
import { render } from '@testing-library/react'

import { FacetShadeRects } from './FacetShadeRects.tsx'

const bands = [
  { key: 'a', label: 'a', start: 0, end: 3 },
  { key: 'b', label: 'b', start: 3, end: 5 },
  { key: 'c', label: 'c', start: 5, end: 9 },
]

function rects(props: Partial<Parameters<typeof FacetShadeRects>[0]> = {}) {
  const { container } = render(
    <svg>
      <FacetShadeRects
        bands={bands}
        rowHeight={7.5}
        width={800}
        scrollTop={0}
        viewportHeight={400}
        {...props}
      />
    </svg>,
  )
  return [...container.querySelectorAll('rect')].map(r => ({
    y: Number(r.getAttribute('y')),
    height: Number(r.getAttribute('height')),
    width: Number(r.getAttribute('width')),
    opacity: Number(r.getAttribute('fill-opacity')),
  }))
}

test('tints the first band and every second one after, on whole pixels', () => {
  expect(rects()).toEqual([
    { y: 0, height: 22, width: 800, opacity: expect.closeTo(0.1, 2) },
    { y: 37, height: 30, width: 800, opacity: expect.closeTo(0.1, 2) },
  ])
})

test('cuts a band at the plot, and skips one scrolled out of it', () => {
  const spans = (props: Parameters<typeof rects>[0]) =>
    rects(props).map(r => [r.y, r.height])
  expect(spans({ scrollTop: 10 })).toEqual([
    [0, 12],
    [27, 30],
  ])
  expect(spans({ scrollTop: 30 })).toEqual([[7, 30]])
  expect(spans({ viewportHeight: 40 })).toEqual([
    [0, 22],
    [37, 3],
  ])
  expect(spans({ viewportHeight: 30 })).toEqual([[0, 22]])
})

test('draws nothing without two bands to tell apart', () => {
  expect(rects({ bands: [] })).toEqual([])
  expect(rects({ bands: bands.slice(0, 1) })).toEqual([])
})

test('tints harder on a dark theme, where the light opacity barely shows', () => {
  const { container } = render(
    <PaletteProvider palette={resolvePalette({ mode: 'dark' })}>
      <svg>
        <FacetShadeRects
          bands={bands}
          rowHeight={10}
          width={800}
          scrollTop={0}
          viewportHeight={400}
        />
      </svg>
    </PaletteProvider>,
  )
  const opacity = container.querySelector('rect')!.getAttribute('fill-opacity')
  expect(Number(opacity)).toBeCloseTo(0.2, 2)
})
