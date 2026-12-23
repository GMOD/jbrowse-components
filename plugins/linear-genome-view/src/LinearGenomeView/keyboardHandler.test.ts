import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { waitFor } from '@testing-library/react'

import type { LinearGenomeViewModel } from './index.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

function newSession() {
  const session = createTestSession()
  session.addAssemblyConf(sequenceAssembly('v1', { ctgA: 50_000 }))
  return session
}

async function addView(session = newSession()) {
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'v1', refName: 'ctgA', start: 0, end: 50_000 },
    ],
  }) as LinearGenomeViewModel
  view.setWidth(800)
  view.setWindow(8000, 10_000)
  await waitFor(() => {
    expect(view.initialized).toBe(true)
  })
  return { session, view }
}

async function focusedView() {
  const { session, view } = await addView()
  session.setFocusedViewId(view.id)
  return view
}

function ctrlKey(code: string, shiftKey = false) {
  const event = new KeyboardEvent('keydown', {
    code,
    ctrlKey: true,
    shiftKey,
    cancelable: true,
  })
  document.dispatchEvent(event)
  return event
}

function ctrlArrowUp() {
  return ctrlKey('ArrowUp')
}

afterEach(() => {
  document.body.replaceChildren()
})

test('ctrl+arrow zooms the focused view', async () => {
  await focusedView()
  expect(ctrlArrowUp().defaultPrevented).toBe(true)
})

// a tab switch leaves the focus on the view it hides, and unmounts it. Read off
// the view, since views from the tests above still hear the document
test.each([false, true])(
  'a shortcut leaves a focused view alone while it is off screen, ruler only: %s',
  async rulerOnly => {
    const view = await focusedView()
    view.setScalebarOnly(rulerOnly)
    view.setBodyMounted(false)
    ctrlKey('KeyD', true)
    expect(view.highlights.length).toBe(0)

    view.setBodyMounted(true)
    ctrlKey('KeyD', true)
    expect(view.highlights.length).toBe(1)
  },
)

test('ctrl+arrow in a text field is left to the field', async () => {
  await focusedView()
  document.body.innerHTML = '<input />'
  document.querySelector('input')!.focus()
  expect(ctrlArrowUp().defaultPrevented).toBe(false)
})

test('ctrl+shift+D highlights the region in view, ctrl+D alone does not', async () => {
  const view = await focusedView()
  expect(ctrlKey('KeyD').defaultPrevented).toBe(false)
  expect(view.highlights.length).toBe(0)
  expect(ctrlKey('KeyD', true).defaultPrevented).toBe(true)
  expect(view.highlights.length).toBe(1)
})

// read off the view, since views from the tests above still hear the document
test('shortcuts work on the only view before anything is focused', async () => {
  const { session, view } = await addView()
  expect(session.focusedViewId).toBeUndefined()
  ctrlKey('KeyD', true)
  expect(view.highlights.length).toBe(1)

  const { view: second } = await addView(session)
  second.setWindow(4000, 30_000)
  ctrlKey('KeyD', true)
  expect(view.highlights.length).toBe(1)
})
