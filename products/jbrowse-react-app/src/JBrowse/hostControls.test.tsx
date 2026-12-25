import { useState } from 'react'

import { setConf } from '@jbrowse/core/configuration'
import {
  sequenceAssembly,
  suppressTeardownNoise,
} from '@jbrowse/display-test-utils'
import { isAlive } from '@jbrowse/mobx-state-tree'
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

function pressCtrlZ() {
  const event = new KeyboardEvent('keydown', {
    key: 'z',
    ctrlKey: true,
    cancelable: true,
  })
  document.dispatchEvent(event)
  return event.defaultPrevented
}

test('Ctrl+Z undoes only in the app the reader last pressed', async () => {
  const a = await mount()
  const b = await mount()
  const apps = [a, b].map(({ model, container }) => ({
    model,
    el: container.querySelector('p')!.nextElementSibling!,
  }))
  await act(async () => {
    for (const { model } of apps) {
      await model.session.launchView('CircularView', {})
    }
  })
  await waitFor(() => {
    expect(apps.map(({ model }) => model.history.canUndo)).toEqual([true, true])
  })
  expect(pressCtrlZ()).toBe(false)

  fireEvent.pointerDown(apps[1]!.el)
  act(() => {
    expect(pressCtrlZ()).toBe(true)
  })
  expect(apps.map(({ model }) => model.session.views.length)).toEqual([2, 1])
  await waitFor(() => {
    expect(b.container.querySelectorAll('[data-view-id]')).toHaveLength(1)
  })

  fireEvent.pointerDown(a.getAllByText('host text')[0]!)
  expect(pressCtrlZ()).toBe(false)
}, 30_000)

test.each(['New session', 'Import session'])(
  '%s offers the session it closed back',
  async how => {
    const { model } = await mount({ sessionName: 'my work' })
    await act(async () => {
      await model.session.launchView('CircularView', { id: 'ring' })
    })
    const { id } = model.session
    if (how === 'New session') {
      act(() => {
        model.startNewSession()
      })
    } else {
      await act(() =>
        model.session.openSessionCopy({ id, name: 'theirs', views: [] }),
      )
    }
    expect(model.session.id).not.toBe(id)

    const notice = model.session.snackbarMessages.at(-1)!
    expect(notice.message).toBe('Closed "my work"')
    act(() => {
      notice.actions![0]!.onClick()
    })
    await waitFor(() => {
      expect(model.session.id).toBe(id)
    })
    expect(model.session.views.map(v => v.id)).toEqual(['view-0', 'ring'])
    // an import with no views leaves nothing to offer back
    expect(model.session.snackbarMessages.map(m => m.message)).toEqual(
      how === 'New session' ? ['Closed "my work"'] : [],
    )
  },
  30_000,
)

test('a session callback that throws does not stop the unmount', async () => {
  const error = jest.spyOn(console, 'error').mockImplementation(() => {})
  const onSessionChange = jest.fn()
  const { model, unmount } = await mount({ onSessionChange })
  await waitFor(() => {
    expect(onSessionChange).toHaveBeenCalled()
  })
  onSessionChange.mockImplementation(() => {
    throw new Error('over quota')
  })
  act(() => {
    model.session.setName('too big')
  })
  expect(() => {
    unmount()
  }).not.toThrow()
  expect(error).toHaveBeenCalledWith(new Error('over quota'))
  await waitFor(() => {
    expect(isAlive(model)).toBe(false)
  })
  error.mockRestore()
}, 30_000)

test('a track edit made just before the page closes is reported', async () => {
  const onSessionChange = jest.fn()
  const { model } = await mount({
    onSessionChange,
    tracks: [
      {
        type: 'FeatureTrack',
        trackId: 'genes',
        name: 'Genes',
        assemblyNames: ['volvox'],
        adapter: { type: 'FromConfigAdapter', features: [] },
      },
    ],
    views: [
      { type: 'LinearGenomeView', assembly: 'volvox', tracks: ['genes'] },
    ],
  })
  const view = model.session.views[0] as LinearGenomeViewModel
  act(() => {
    view.setWidth(800)
  })
  await waitFor(
    () => {
      expect(view.tracks).toHaveLength(1)
    },
    { timeout: 10_000 },
  )
  await act(() => new Promise(resolve => setTimeout(resolve, 900)))
  onSessionChange.mockClear()
  setConf(view.tracks[0]!.configuration, 'name', 'Edited')
  window.dispatchEvent(new Event('pagehide'))
  expect(JSON.stringify(onSessionChange.mock.lastCall)).toContain('Edited')
}, 30_000)
