import { PaletteProvider } from '@jbrowse/core/ui/PaletteContext'
import { resolvePalette } from '@jbrowse/core/ui/palette'
import { render } from '@testing-library/react'

import { RowShadeRects } from './RowShadeRects.tsx'

const bands = [
  { key: 'a', label: 'a', start: 0, end: 3 },
  { key: 'b', label: 'b', start: 3, end: 5 },
  { key: 'c', label: 'c', start: 5, end: 9 },
]

function rects(props: Partial<Parameters<typeof RowShadeRects>[0]> = {}) {
  const { container } = render(
    <svg>
      <RowShadeRects bands={bands} rowHeight={7.5} width={800} {...props} />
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

test('skips a band scrolled out of view', () => {
  expect(rects({ scrollTop: 30 }).map(r => r.y)).toEqual([7])
  expect(rects({ viewportHeight: 30 }).map(r => r.y)).toEqual([0])
})

test('draws nothing without two bands to tell apart', () => {
  expect(rects({ bands: [] })).toEqual([])
  expect(rects({ bands: bands.slice(0, 1) })).toEqual([])
})

test('tints harder on a dark theme, where the light opacity barely shows', () => {
  const { container } = render(
    <PaletteProvider palette={resolvePalette({ mode: 'dark' })}>
      <svg>
        <RowShadeRects bands={bands} rowHeight={10} width={800} />
      </svg>
    </PaletteProvider>,
  )
  const opacity = container.querySelector('rect')!.getAttribute('fill-opacity')
  expect(Number(opacity)).toBeCloseTo(0.2, 2)
})
