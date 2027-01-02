import PluginManager from '@jbrowse/core/PluginManager'
import { destroy } from '@jbrowse/mobx-state-tree'
import { waitFor } from '@testing-library/react'

import corePlugins from '../corePlugins.ts'
import { getSessionDB } from '../sessionDB.ts'
import { readSessionFromStorage } from '../sessionLoaderHelpers.ts'
import sessionModelFactory from '../sessionModel/index.ts'
import { makeTestSessionDB } from '../testSessionDB.ts'
import rootModelFactory from './rootModel.ts'

jest.mock('../makeWorkerInstance', () => () => {})
jest.mock('../sessionDB.ts', () => ({
  getSessionDB: jest.fn(),
}))

const config = 'http://localhost/config.json'
const KEPT = 'The original is kept, and this is a copy of it'

let store: ReturnType<typeof makeTestSessionDB>
let root: ReturnType<ReturnType<typeof rootModelFactory>['create']>

function openTrack(trackId: string) {
  return {
    type: 'FeatureTrack',
    configuration: trackId,
    displays: [{ type: 'LinearBasicDisplay' }],
  }
}

function view(id: string, tracks: unknown[], extra = {}) {
  return { id, type: 'LinearGenomeView', tracks, ...extra }
}

/** Saves a session under the id `saved`, and returns it as stored */
function save(views: unknown[], extra = {}) {
  const session = { id: 'saved', name: 'work', views, ...extra }
  store.sessions.set('saved', session)
  store.metadata.set('saved', {
    id: 'saved',
    name: 'work',
    configPath: config,
    favorite: false,
    createdAt: new Date(0),
  })
  return structuredClone(session)
}

function messages() {
  return root.session!.snackbarMessages.map(m => m.message)
}

// both autosaves wait 400ms
function autosaved() {
  return new Promise(resolve => setTimeout(resolve, 600))
}

beforeEach(() => {
  sessionStorage.clear()
  store = makeTestSessionDB()
  jest.mocked(getSessionDB).mockResolvedValue(store.db)
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const pluginManager = new PluginManager(corePlugins.map(P => new P()))
  pluginManager.createPluggableElements()
  root = rootModelFactory({ pluginManager, sessionModelFactory }).create(
    {
      jbrowse: {
        configuration: { rpc: { defaultDriver: 'MainThreadRpcDriver' } },
        assemblies: [
          {
            name: 'volvox',
            sequence: {
              type: 'ReferenceSequenceTrack',
              trackId: 'volvox_refseq',
              adapter: { type: 'FromConfigSequenceAdapter', features: [] },
            },
          },
        ],
        tracks: [
          {
            type: 'FeatureTrack',
            trackId: 'genes',
            name: 'genes',
            assemblyNames: ['volvox'],
          },
          {
            type: 'VariantTrack',
            trackId: 'variants',
            name: 'variants',
            assemblyNames: ['volvox'],
          },
        ],
      },
    },
    { pluginManager },
  )
  pluginManager.setRootModel(root).configure()
})

afterEach(() => {
  destroy(root)
  jest.restoreAllMocks()
})

test.each([
  [
    'a track the config no longer lists',
    [view('v1', [openTrack('genes'), openTrack('gone')])],
    'Removed 1 track that could not be loaded: gone',
  ],
  [
    'a malformed view',
    [view('v1', [], { scalebarOnly: 'yes' }), view('v2', [openTrack('genes')])],
    'Removed 1 view that could not be loaded: LinearGenomeView (scalebarOnly is "yes")',
  ],
])(
  'a saved session with %s opens as a copy, and the original survives',
  async (_what, views, warning) => {
    const original = save(views)
    await root.activateSession('saved')
    await waitFor(() => {
      expect(messages()).toEqual([`${warning}. ${KEPT}`])
    })
    const copy = root.session!
    expect(copy.name).toBe('work (copy)')
    expect(copy.id).not.toBe('saved')

    await autosaved()
    const reactionErrors = jest
      .mocked(console.error)
      .mock.calls.filter(([e]) => `${e}`.includes('[mobx] Encountered'))
    expect(reactionErrors).toEqual([])
    expect(store.sessions.get('saved')).toEqual(original)
    // what a refresh opens
    expect(readSessionFromStorage(copy.id)?.snapshot).toMatchObject({
      name: 'work (copy)',
    })
  },
)

test('the copy reopens as itself', async () => {
  save([view('v1', [openTrack('gone')])])
  await root.activateSession('saved')
  const { id } = root.session!
  await autosaved()
  const { snapshot } = readSessionFromStorage(id)!
  root.setSession(snapshot)
  expect(root.session!.id).toBe(id)
  expect(messages()).toEqual([])
})

test('a saved session only sessionStorage held goes into the database', async () => {
  const original = {
    id: 'saved',
    name: 'w',
    views: [view('v1', [openTrack('gone')])],
  }
  await root.pluginManager.preloadSessionTypes(original)
  root.setSession(original)
  await waitFor(() => {
    expect(store.sessions.get('saved')).toEqual(original)
  })
  expect(store.metadata.get('saved')).toMatchObject({
    configPath: config,
    edited: true,
  })
})

describe('where the database refuses a write', () => {
  const views = [view('v1', [openTrack('gone')])]

  async function openWithNoWrites() {
    jest.spyOn(store.db, 'transaction').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    const session = { id: 'saved', name: 'work', views }
    await root.pluginManager.preloadSessionTypes(session)
    root.setSession(session)
    await waitFor(() => {
      expect(messages()).toHaveLength(1)
    })
    return messages()[0]
  }

  test('an original its row already holds is kept', async () => {
    save(views)
    expect(await openWithNoWrites()).toBe(
      `Removed 1 track that could not be loaded: gone. ${KEPT}`,
    )
  })

  test('the warning says so of one only this tab had', async () => {
    expect(await openWithNoWrites()).toBe(
      'Removed 1 track that could not be loaded: gone. The original could not be saved, so this copy replaces it',
    )
  })
})

test('a session from a link opens under its own name', async () => {
  const session = { name: 'shared', views: [view('v1', [openTrack('gone')])] }
  await root.pluginManager.preloadSessionTypes(session)
  root.setSession(session)
  expect(root.session!.name).toBe('shared')
  expect(messages()).toEqual(['Removed 1 track that could not be loaded: gone'])
})

test('a track from a hub that has not loaded yet is not a loss', async () => {
  save([view('v1', [openTrack('hubTrack')])], {
    connectionTrackConfigs: {
      hubTrack: {
        connectionId: 'hub',
        config: {
          type: 'FeatureTrack',
          trackId: 'hubTrack',
          name: 'hubTrack',
          assemblyNames: ['volvox'],
        },
      },
    },
  })
  await root.activateSession('saved')
  expect(root.session!.id).toBe('saved')
  expect(root.session!.views[0]).toMatchObject({
    tracks: [{ type: 'FeatureTrack' }],
  })
  expect(messages()).toEqual([])
})

describe('a track whose type changed since it was saved', () => {
  function displayRecord() {
    return root.pluginManager.resolveDisplayTypeRecord('LinearVariantDisplay')!
  }

  test('reopens in the saved session, which saves an edit made at once', async () => {
    save([view('v1', [openTrack('variants')])])
    expect(displayRecord().isStateModelLoaded).toBe(false)
    await root.activateSession('saved')
    expect(messages()[0]).toMatch(/^Reopened 1 track whose type changed/)
    expect(root.session!.id).toBe('saved')
    root.renameCurrentSession('renamed')
    await autosaved()
    expect(readSessionFromStorage('saved')?.snapshot).toMatchObject({
      name: 'renamed',
      views: [{ tracks: [{ type: 'VariantTrack' }] }],
    })
  })

  test('is a loss when its display code does not load', async () => {
    const original = save([view('v1', [openTrack('variants')])])
    jest
      .spyOn(displayRecord(), 'loadStateModel')
      .mockRejectedValue(new Error('offline'))
    await root.activateSession('saved')
    await waitFor(() => {
      expect(messages()).toEqual([
        `Removed 1 track that could not be loaded: variants. ${KEPT}`,
      ])
    })
    root.renameCurrentSession('renamed')
    await autosaved()
    expect(readSessionFromStorage(root.session!.id)?.snapshot.name).toBe(
      'renamed',
    )
    expect(store.sessions.get('saved')).toEqual(original)
  })
})
