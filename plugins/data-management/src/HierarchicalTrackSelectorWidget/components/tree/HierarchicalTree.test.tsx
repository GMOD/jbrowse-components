import { createJBrowseTheme } from '@jbrowse/core/ui'
import { createTestSession } from '@jbrowse/web/testUtils'
import { ThemeProvider } from '@mui/material'
import { act, fireEvent, render } from '@testing-library/react'

import HierarchicalTree from './HierarchicalTree.tsx'

import type { HierarchicalTrackSelectorModel } from '../../model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

const VIEWPORT = 100

function setup(trackCount: number) {
  const session = createTestSession()
  session.addAssemblyConf({
    name: 'volMyt1',
    sequence: {
      trackId: 'sequenceConfigId',
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: [
          { refName: 'ctgA', uniqueId: 'firstId', start: 0, end: 10, seq: 'c' },
        ],
      },
    },
  })
  for (let i = 0; i < trackCount; i++) {
    session.addSessionTrackConf({
      trackId: `track${i}`,
      // only one track matches a "zzz" filter, so filtering shrinks the tree
      // below the viewport height
      name: i === 0 ? 'zzz unique' : `track ${i}`,
      assemblyNames: ['volMyt1'],
      type: 'FeatureTrack',
      adapter: { type: 'FromConfigAdapter', features: [] },
    })
  }
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model = view.activateTrackSelector() as HierarchicalTrackSelectorModel
  const utils = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTree height={VIEWPORT} model={model} />
    </ThemeProvider>,
  )
  return { model, session, ...utils }
}

// The scroll container is the tree's own root div; jsdom reports 0 for
// scrollTop, so drive it explicitly the way a browser would.
function scrollTo(container: HTMLElement, top: number) {
  Object.defineProperty(container, 'scrollTop', {
    value: top,
    writable: true,
    configurable: true,
  })
  fireEvent.scroll(container)
}

test('clearing a filter after turning nothing on restores the earlier offset', () => {
  const { model, container } = setup(200)
  const scroller = container.querySelector('div')!

  // scroll near the bottom of the full list
  const before = model.treeHeight - VIEWPORT
  act(() => {
    scrollTo(scroller, before)
  })
  expect(container.textContent).not.toContain('zzz unique')

  // filter down to a single track: the tree is now shorter than the viewport,
  // so the browser pins the real scrollTop to 0
  act(() => {
    model.setFilterText('zzz')
  })
  act(() => {
    scrollTo(scroller, 0)
  })
  expect(container.textContent).toContain('zzz unique')

  // clearing the filter scrolls the container back, and the rendered window
  // follows it
  act(() => {
    model.clearFilterText()
  })
  expect(scroller.scrollTop).toBe(before)
  expect(container.textContent).toContain('track 199')
  expect(container.textContent).not.toContain('zzz unique')
})

test('clearing a filter scrolls to the track turned on while it was set', async () => {
  const { model, container } = setup(200)
  const scroller = container.querySelector('div')!

  act(() => {
    model.setFilterText('150')
  })
  act(() => {
    scrollTo(scroller, 0)
  })
  await act(async () => {
    await model.toggleTrack('track150')
  })
  expect(model.shownTrackIds.has('track150')).toBe(true)

  act(() => {
    model.clearFilterText()
  })
  const row = model.rows.find(
    r => r.item.type === 'track' && r.item.trackId === 'track150',
  )!
  const top = scroller.scrollTop
  expect(top).toBeGreaterThan(0)
  expect(row.top).toBeGreaterThanOrEqual(top)
  expect(row.top + row.height).toBeLessThanOrEqual(top + VIEWPORT)
  expect(container.textContent).toContain('track 150')
})

test('a row kept for a metadata value names it only while a query is set', () => {
  const { model, session, queryByTestId } = setup(0)
  act(() => {
    session.addSessionTrackConf({
      trackId: 'liver',
      name: 'H3K27ac',
      metadata: { biosample: 'liver' },
      assemblyNames: ['volMyt1'],
      type: 'FeatureTrack',
      adapter: { type: 'FromConfigAdapter', features: [] },
    })
  })
  const hint = () => queryByTestId(/^htsTrackHint-.*liver$/)
  expect(hint()).toBeNull()
  act(() => {
    model.setFilterText('liver')
  })
  expect(hint()?.textContent).toBe('biosample: liver')
  act(() => {
    model.setFilterText('h3k27ac')
  })
  expect(hint()).toBeNull()
})
