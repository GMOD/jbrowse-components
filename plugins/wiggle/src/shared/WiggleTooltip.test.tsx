import { render } from '@testing-library/react'

import WiggleTooltip from './WiggleTooltip.tsx'

test('sources sharing a label each list their score, under keys of their own', () => {
  const error = jest.spyOn(console, 'error').mockImplementation(() => {})
  render(
    <WiggleTooltip
      model={{
        hoveredFeature: {
          refName: 'chr1',
          start: 0,
          end: 1,
          rows: [
            { source: 'Hap1', score: 5 },
            { source: 'Hap1', score: 9 },
          ],
        },
      }}
      mouseState={{ x: 1, y: 1, clientX: 1, clientY: 1 }}
    />,
  )
  expect(document.body.textContent).toMatch(/Hap1: 5.*Hap1: 9/)
  expect(error).not.toHaveBeenCalled()
  error.mockRestore()
})
