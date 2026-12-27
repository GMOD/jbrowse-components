import PluginManager from '@jbrowse/core/PluginManager'
import { isAlive } from '@jbrowse/mobx-state-tree'
import { act, renderHook } from '@testing-library/react'
import { when } from 'mobx'

import SessionLoader from '../SessionLoader.ts'
import { createPluginManager } from '../createPluginManager.ts'
import { createSessionLoaderFromUrl } from '../createSessionLoader.ts'
import { useLoaderLifecycle } from './useLoaderLifecycle.ts'

import type { SessionLoaderModel } from '../SessionLoader.ts'
import type { WebRootModel } from '../rootModel/rootModel.ts'

jest.mock('../makeWorkerInstance', () => () => {})
jest.mock('../createPluginManager', () => ({
  createPluginManager: jest.fn(
    jest.requireActual('../createPluginManager').createPluginManager,
  ),
}))

const mockRoots: WebRootModel[] = []
jest.mock('../rootModel/rootModel', () => {
  const actual = jest.requireActual('../rootModel/rootModel')
  return {
    __esModule: true,
    ...actual,
    default: (...args: unknown[]) => {
      const model = actual.default(...args)
      return {
        create: (...createArgs: unknown[]) => {
          const root = model.create(...createArgs)
          mockRoots.push(root)
          return root
        },
      }
    },
  }
})

const mockCreate = jest.mocked(createPluginManager)

function makeLoader() {
  return SessionLoader.create({
    initialTimestamp: 1,
    configSnapshot: { configuration: { analytics: { enabled: false } } },
    sessionSource: { type: 'snapshot', snapshot: { id: 'a', name: 'a' } },
  })
}

// past the scheduled destroy and the autosave's 400ms throttle
const settle = () =>
  new Promise(resolve => {
    setTimeout(resolve, 600)
  })

async function builtRoots() {
  await Promise.allSettled(mockCreate.mock.results.map(r => r.value))
  await settle()
  return mockRoots
}

beforeEach(() => {
  mockCreate.mockClear()
  mockRoots.length = 0
  sessionStorage.clear()
})

// A plugin can ask for a reload from the root while it is still being built:
// Apollo does it from an autorun on its internet accounts.
test('a reload requested during the build tears down the root it abandons', async () => {
  const loader = makeLoader()
  const replacements: SessionLoaderModel[] = []
  const { unmount } = renderHook(() => {
    useLoaderLifecycle(loader, next => {
      replacements.push(next)
    })
  })
  await when(() => !!loader.pluginManagerBuild)
  const reload = mockCreate.mock.lastCall![1]
  act(() => {
    reload({}, { id: 'b', name: 'b' })
  })
  expect(replacements).toHaveLength(1)
  unmount()

  const [root] = await builtRoots()
  expect(isAlive(root)).toBe(false)
  expect(loader.pluginManager).toBeUndefined()
  // or it overwrites the session its replacement is showing
  expect(sessionStorage.getItem('current')).toBeNull()
})

test('a remount during the build keeps only the second root', async () => {
  const loader = makeLoader()
  loader.activate(() => {})
  await when(() => !!loader.pluginManagerBuild)
  loader.deactivate()
  loader.activate(() => {})

  const [first, second] = await builtRoots()
  expect(isAlive(first)).toBe(false)
  expect(isAlive(second)).toBe(true)
  expect(loader.pluginManager?.rootModel).toBe(second)
  loader.deactivate()
})

test('a build that fails tears down the root it had made', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  jest
    .spyOn(PluginManager.prototype, 'preloadSessionTypes')
    .mockRejectedValueOnce(new Error('chunk gone'))
  const loader = makeLoader()
  loader.activate(() => {})
  const [root] = await builtRoots()
  expect(`${loader.pluginManagerError}`).toContain('chunk gone')
  expect(isAlive(root!)).toBe(false)
  expect(mockCreate).toHaveBeenCalledTimes(1)
  jest.restoreAllMocks()
})

test('the link stays in the address bar when its config fails to load', async () => {
  const link = '/?config=x.json&assembly=hg38&loc=chr1:1-100'
  window.history.replaceState(null, '', link)
  jest.spyOn(console, 'error').mockImplementation(() => {})
  jest
    .spyOn(global, 'fetch')
    .mockResolvedValue(new Response('', { status: 503 }))
  const loader = createSessionLoaderFromUrl(0)
  renderHook(() => {
    useLoaderLifecycle(loader, () => {})
  })
  await act(async () => {
    await when(() => !!loader.configError)
  })
  expect(window.location.pathname + window.location.search).toBe(link)
  jest.restoreAllMocks()
})
