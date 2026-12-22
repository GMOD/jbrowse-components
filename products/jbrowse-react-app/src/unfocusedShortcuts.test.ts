import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { waitFor } from '@testing-library/react'

import createViewState from './createViewState.ts'

import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

jest.mock('./makeWorkerInstance', () => () => {})

function pressCtrlUp() {
  const event = new KeyboardEvent('keydown', {
    code: 'ArrowUp',
    ctrlKey: true,
    cancelable: true,
  })
  document.dispatchEvent(event)
  return event.defaultPrevented
}

// an embed shares its page, so it answers no shortcut before it is clicked
test('an embed leaves Ctrl+arrow to its page until its view is focused', async () => {
  const { session } = createViewState({
    config: { assemblies: [sequenceAssembly('volvox', { ctgA: 1000 })] },
  })
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 1000 },
    ],
  }) as LinearGenomeViewModel
  view.setWidth(800)
  await waitFor(() => {
    expect(view.initialized).toBe(true)
  })
  expect(session.views).toHaveLength(1)
  expect(pressCtrlUp()).toBe(false)

  session.setFocusedViewId(view.id)
  expect(pressCtrlUp()).toBe(true)
})
