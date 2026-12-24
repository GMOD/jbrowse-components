import { TrackOverlaySlot } from '@jbrowse/display-ui'
import { fireEvent, render, waitFor } from '@testing-library/react'

import { RowsPanel } from './RowsPanel.tsx'

import type { RowsPanelModel } from './RowsPanel.tsx'

jest.mock('@jbrowse/core/util', () => ({
  ...jest.requireActual('@jbrowse/core/util'),
  getContainingView: () => ({ width: 400, scrollZoom: false }),
}))

const rows = Array.from({ length: 40 }, (_, i) => ({
  name: `a sample name too long for the label column ${i}`,
}))

function setup() {
  const setScrollTop = jest.fn()
  const model = {
    showTree: true,
    drawnRows: rows,
    treeAreaWidth: 80,
    height: 200,
    rowsTopOffset: 0,
    setScrollTop,
    scrollTop: 0,
    scrollableHeight: 600,
    scrollViewportHeight: 200,
    canvasWidthPx: 400,
    rowSidebarProps: {
      showTree: true,
      rows,
      rowHeight: 20,
      treeAreaWidth: 80,
      bands: [{ key: 'x', label: 'x', start: 0, end: 40 }],
    },
  } as unknown as RowsPanelModel
  const { getByTestId } = render(
    <TrackOverlaySlot zIndex={3}>
      <RowsPanel model={model} testIdPrefix="p" />
    </TrackOverlaySlot>,
  )
  return { getByTestId, setScrollTop }
}

test('the wheel over a band name scrolls the rows', async () => {
  const { getByTestId, setScrollTop } = setup()
  const strip = getByTestId('row_band_labels')
  expect(getByTestId('p-rows').contains(strip)).toBe(false)
  fireEvent.wheel(strip.querySelector('[pointer-events="all"]')!, {
    deltaY: 40,
  })
  await waitFor(() => {
    expect(setScrollTop).toHaveBeenCalledWith(40)
  })
})

test('the wheel over a cut label scrolls the rows', async () => {
  const { getByTestId, setScrollTop } = setup()
  const cut = [...getByTestId('p-row-labels').querySelectorAll('text')].find(
    label => label.style.pointerEvents === 'auto',
  )
  fireEvent.wheel(cut!, { deltaY: 40 })
  await waitFor(() => {
    expect(setScrollTop).toHaveBeenCalledWith(40)
  })
})
