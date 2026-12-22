import { createJBrowseTheme } from '@jbrowse/core/ui'
import { createTestSession } from '@jbrowse/web/testUtils'
import { ThemeProvider } from '@mui/material'
import { fireEvent, render, waitFor } from '@testing-library/react'

import LinearGenomeViewContainer from './LinearGenomeViewContainer.tsx'

import type { LinearGenomeViewModel } from '../model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

async function renderView() {
  const session = createTestSession()
  session.addAssemblyConf({
    name: 'volMyt1',
    sequence: {
      trackId: 'sequenceConfigId',
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: [
          {
            refName: 'ctgA',
            uniqueId: 'firstId',
            start: 0,
            end: 10_000,
            seq: 'cattgttgcg'.repeat(1000),
          },
        ],
      },
    },
  })
  session.addView('LinearGenomeView', {
    id: 'lgv',
    displayedRegions: [
      { refName: 'ctgA', start: 0, end: 10_000, assemblyName: 'volMyt1' },
    ],
  })
  const model = session.views[0] as LinearGenomeViewModel
  model.setWidth(800)
  await waitFor(() => {
    expect(model.initialized).toBe(true)
  })
  const { getByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <LinearGenomeViewContainer model={model} />
    </ThemeProvider>,
  )
  return { session, model, box: getByTestId('linear-genome-view-lgv') }
}

function hoveredCoord(session: { hovered: unknown }) {
  return (session.hovered as { hoverPosition: { coord: number } }).hoverPosition
    .coord
}

// the drawer changing sides moves the view without resizing it, so no
// ResizeObserver callback reports the new edge
test('a view moved without a resize hovers the base under the pointer', async () => {
  const { session, model, box } = await renderView()
  const rect = jest.spyOn(box, 'getBoundingClientRect')

  rect.mockReturnValue({ left: 0 } as DOMRect)
  fireEvent.mouseEnter(box)
  fireEvent.mouseMove(box, { clientX: 500 })
  expect(hoveredCoord(session)).toBe(model.pxToBp(500).coord)
  fireEvent.mouseLeave(box)

  rect.mockReturnValue({ left: 384 } as DOMRect)
  fireEvent.mouseEnter(box)
  fireEvent.mouseMove(box, { clientX: 500 })
  expect(hoveredCoord(session)).toBe(model.pxToBp(116).coord)
})
