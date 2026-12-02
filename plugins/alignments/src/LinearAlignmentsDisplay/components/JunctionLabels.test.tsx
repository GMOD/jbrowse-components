import { createJBrowseTheme } from '@jbrowse/core/ui'
import { ThemeProvider } from '@mui/material'
import { render } from '@testing-library/react'

import JunctionLabels from './JunctionLabels.tsx'

function renderTexts() {
  const { container } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <svg>
        <JunctionLabels
          labels={[{ key: 'j1', x: 100, y: 20, count: 42, width: 14 }]}
        />
      </svg>
    </ThemeProvider>,
  )
  return [...container.querySelectorAll('text')]
}

test('a count is centred on its apex by y alone', () => {
  const texts = renderTexts()
  expect(texts).toHaveLength(2)
  for (const text of texts) {
    expect(text.hasAttribute('dominant-baseline')).toBe(false)
    expect(Number(text.getAttribute('y'))).toBeCloseTo(23.06, 6)
  }
})

test('a count moved aside keeps the text color and gets an underline in its arc color, one left in place none', () => {
  const theme = createJBrowseTheme()
  const { container } = render(
    <ThemeProvider theme={theme}>
      <svg>
        <JunctionLabels
          labels={[
            {
              key: 'moved',
              x: 100,
              y: 20,
              count: 42,
              width: 14,
              mark: 0xff00ff00,
            },
            { key: 'still', x: 300, y: 20, count: 7, width: 7 },
          ]}
        />
      </svg>
    </ThemeProvider>,
  )
  const [moved, still] = [...container.querySelectorAll('g')]
  expect(moved!.querySelectorAll('text')[1]!.getAttribute('fill')).toBe(
    theme.palette.text.primary,
  )
  expect(
    [...moved!.querySelectorAll('rect')].map(r => r.getAttribute('fill')),
  ).toEqual([theme.palette.background.paper, 'rgba(0,255,0,1)'])
  expect(still!.querySelectorAll('rect')).toHaveLength(0)
})

test('the halo is a stroked copy under the fill, not paint-order', () => {
  const [halo, fill] = renderTexts()
  expect(halo?.getAttribute('stroke')).toBe('#fff')
  expect(halo?.getAttribute('stroke-width')).toBe('2.5')
  expect(fill?.hasAttribute('stroke')).toBe(false)
  expect(fill?.hasAttribute('paint-order')).toBe(false)
})
