import { createJBrowseTheme } from '@jbrowse/core/ui'
import { createTestSession } from '@jbrowse/web/testUtils'
import { ThemeProvider } from '@mui/material'
import { render, waitFor } from '@testing-library/react'

import Header from './Header.tsx'

import type { LinearGenomeViewModel } from '../model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const COARSE_POINTER = '(pointer: coarse)'

// jsdom has no matchMedia, so without this every render is the desktop header
function installPointer(touch: boolean) {
  window.matchMedia = (query: string) =>
    ({
      matches: query === COARSE_POINTER && touch,
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    }) as MediaQueryList
}

afterEach(() => {
  Reflect.deleteProperty(window, 'matchMedia')
})

async function renderHeader() {
  const session = createTestSession({
    sessionSnapshot: {
      views: [
        {
          type: 'LinearGenomeView',
          offsetPx: 0,
          bpPerPx: 1,
          displayedRegions: [
            { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 5000 },
          ],
          tracks: [],
        },
      ],
    },
  })
  session.addAssemblyConf({
    name: 'volvox',
    sequence: {
      trackId: 'ref0',
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: [
          {
            refName: 'ctgA',
            uniqueId: 'ctgA',
            start: 0,
            end: 5000,
            seq: 'A'.repeat(5000),
          },
        ],
      },
    },
  })
  const model = session.views[0] as LinearGenomeViewModel
  model.setWidth(800)
  await waitFor(() => {
    expect(model.initialized).toBe(true)
  })
  return render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <Header model={model} />
    </ThemeProvider>,
  )
}

test('a mouse gets the pan buttons and the scroll-zoom toggle', async () => {
  installPointer(false)
  const { getByLabelText, container } = await renderHeader()
  expect(getByLabelText('Pan left')).toBeTruthy()
  expect(
    container.querySelector('[data-testid="scroll-zoom-toggle"]'),
  ).toBeTruthy()
})

// A swipe pans, and there is no wheel for the toggle to govern
test('a touch device gets neither', async () => {
  installPointer(true)
  const { queryByLabelText, container } = await renderHeader()
  expect(queryByLabelText('Pan left')).toBeNull()
  expect(
    container.querySelector('[data-testid="scroll-zoom-toggle"]'),
  ).toBeNull()
})

test('the width readout keeps its number, and the tooltip describes it', async () => {
  installPointer(false)
  const { getByTestId } = await renderHeader()
  const readout = getByTestId('header_region_width')
  expect(readout.textContent).toBe('800bp')
  expect(readout.getAttribute('aria-label')).toBeNull()
  expect(readout.getAttribute('title')).toBe('Sequence shown in this view')
})

test('the zoom controls say what they are', async () => {
  installPointer(false)
  const { getByRole } = await renderHeader()
  expect(getByRole('button', { name: 'Zoom options' })).toBeTruthy()
  expect(
    getByRole('slider', { name: 'Zoom level' }).getAttribute('aria-valuetext'),
  ).toMatch(/^Window size: /)
})
