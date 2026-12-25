import { useState } from 'react'

import {
  sequenceAssembly,
  suppressTeardownNoise,
} from '@jbrowse/display-test-utils'
import { act, fireEvent, render, waitFor } from '@testing-library/react'

import JBrowse from './JBrowse.tsx'

import type { ViewModel } from '../createModel.ts'
import type { JBrowseProps } from './JBrowse.tsx'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

jest.mock('../makeWorkerInstance', () => () => {})

suppressTeardownNoise()

const assemblies = [sequenceAssembly('volvox', { ctgA: 'cattgttgcg' })]
const views = [{ type: 'LinearGenomeView', assembly: 'volvox' }]

// `update` re-renders the host in place. Testing Library's own `rerender`
// remounts here, since the repo's mock of it wraps only the first render
async function mount(initial: Partial<JBrowseProps> = {}) {
  let model: ViewModel | undefined
  let setProps: (props: Partial<JBrowseProps>) => void = () => {}
  function Host() {
    const [props, set] = useState(initial)
    setProps = set
    return (
      <>
        <p>host text</p>
        <JBrowse
          ref={m => {
            model = m ?? model
          }}
          assemblies={assemblies}
          views={views}
          {...props}
        />
      </>
    )
  }
  const result = render(<Host />, { reactStrictMode: true })
  await waitFor(() => {
    expect(model).toBeDefined()
  })
  return {
    ...result,
    model: model!,
    update: (props: Partial<JBrowseProps>) => {
      act(() => {
        setProps(props)
      })
    },
  }
}

test('onSessionChange reports changes that move no view, to the latest callback', async () => {
  const first = jest.fn()
  const latest = jest.fn()
  const { model, update } = await mount({ onSessionChange: first })
  await waitFor(() => {
    expect(first).toHaveBeenCalled()
  })
  update({ onSessionChange: latest })
  first.mockClear()

  act(() => {
    model.session.setName('renamed')
  })
  await waitFor(() => {
    expect(latest).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: 'renamed' }),
    )
  })

  act(() => {
    model.session.views[0]!.setDisplayName('my view')
  })
  await waitFor(() => {
    expect(latest.mock.lastCall[0].views[0].displayName).toBe('my view')
  })
  expect(first).not.toHaveBeenCalled()
}, 30_000)

test.each(['pagehide', 'unmount'])(
  'a change still waiting is reported on %s',
  async how => {
    const onSessionChange = jest.fn()
    const { model, unmount } = await mount({ onSessionChange })
    await waitFor(() => {
      expect(onSessionChange).toHaveBeenCalled()
    })
    act(() => {
      model.session.setName('last words')
    })
    if (how === 'unmount') {
      unmount()
    } else {
      window.dispatchEvent(new Event('pagehide'))
    }
    expect(onSessionChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: 'last words' }),
    )
  },
  30_000,
)

test('onPluginsUpdated calls the latest callback', async () => {
  const first = jest.fn()
  const latest = jest.fn()
  const { model, update } = await mount({ onPluginsUpdated: first })
  update({ onPluginsUpdated: latest })
  act(() => {
    model.session.addSessionPlugin({
      name: 'Foo',
      umdUrl: 'https://x.org/a.js',
    })
  })
  await waitFor(() => {
    expect(latest).toHaveBeenCalledTimes(1)
  })
  expect(first).not.toHaveBeenCalled()
}, 30_000)

test('an app opened with no menu bar draws none', async () => {
  const { container, queryByTestId, queryByText } = await mount({
    menuBar: { show: false },
    headerButtons: <button>Share</button>,
  })
  await waitFor(
    () => {
      expect(container.querySelector('[data-view-id]')).not.toBeNull()
    },
    { timeout: 20_000 },
  )
  expect(queryByTestId('app-bar')).toBeNull()
  expect(queryByText('Share')).toBeNull()
}, 30_000)

function pressCtrlUp() {
  const event = new KeyboardEvent('keydown', {
    code: 'ArrowUp',
    ctrlKey: true,
    cancelable: true,
  })
  document.dispatchEvent(event)
  return event.defaultPrevented
}

test('a press outside the app gives the keyboard back to the page', async () => {
  const { model, container, getByText } = await mount({
    views: [{ type: 'LinearGenomeView', assembly: 'volvox', loc: 'ctgA:1-10' }],
  })
  const view = model.session.views[0] as LinearGenomeViewModel
  act(() => {
    view.setWidth(800)
  })
  let el: Element | null = null
  await waitFor(
    () => {
      expect(view.initialized).toBe(true)
      el = container.querySelector('[data-view-id]')
      expect(el).not.toBeNull()
    },
    { timeout: 20_000 },
  )
  model.session.setFocusedViewId(view.id)
  expect(pressCtrlUp()).toBe(false)

  fireEvent.pointerDown(el!)
  expect(pressCtrlUp()).toBe(true)

  fireEvent.pointerDown(getByText('host text'))
  expect(model.session.focusedViewId).toBe(view.id)
  expect(pressCtrlUp()).toBe(false)
}, 30_000)
