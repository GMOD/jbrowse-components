import PluginManager from '@jbrowse/core/PluginManager'
import { destroy, isAlive } from '@jbrowse/mobx-state-tree'
import { waitFor } from '@testing-library/react'

import corePlugins from '../corePlugins.ts'
import { getSessionDB } from '../sessionDB.ts'
import sessionModelFactory from '../sessionModel/index.ts'
import { makeTestSessionDB } from '../testSessionDB.ts'
import { saveSessionSnapshot } from './persistence.ts'
import rootModelFactory from './rootModel.ts'

jest.mock('../makeWorkerInstance', () => () => {})
jest.mock('../sessionDB.ts', () => ({
  getSessionDB: jest.fn(),
}))

type Root = ReturnType<ReturnType<typeof rootModelFactory>['create']>

const roots: Root[] = []
let store: ReturnType<typeof makeTestSessionDB>

/** A page of the JBrowse installed at `app`, whose config lists `trackIds` */
function openPage(app: string, trackIds: string[], configPath?: string) {
  window.history.replaceState(null, '', app)
  const pluginManager = new PluginManager(corePlugins.map(P => new P()))
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const root = rootModelFactory({ pluginManager, sessionModelFactory }).create({
    configPath,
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
      tracks: trackIds.map(trackId => ({
        type: 'FeatureTrack',
        trackId,
        name: trackId,
        assemblyNames: ['volvox'],
      })),
    },
  })
  roots.push(root)
  return root
}

function sessionShowing(trackId: string) {
  return {
    name: 'work',
    views: [
      {
        type: 'LinearGenomeView',
        tracks: [
          {
            type: 'FeatureTrack',
            configuration: trackId,
            displays: [
              {
                type: 'LinearBasicDisplay',
                configuration: `${trackId}-LinearBasicDisplay`,
              },
            ],
          },
        ],
      },
    ],
  }
}

/** Edits the open session after its first autosave, and leaves it */
async function editAndLeave(root: Root) {
  const session = root.session!
  await saveSessionSnapshot(session, root.configPath)
  session.setName(`${session.name}, edited`)
  await root.openNewSession()
}

async function saveSessionIn(root: Root, trackId: string) {
  await root.openSessionCopy(sessionShowing(trackId))
  const { id } = root.session!
  await editAndLeave(root)
  return id
}

function openTracks(id: string) {
  const { views } = store.sessions.get(id) as unknown as {
    views: { tracks: { configuration: string }[] }[]
  }
  return views[0]!.tracks.map(t => t.configuration)
}

async function listed(root: Root) {
  await root.fetchSessionMetadata()
  return root.savedSessionMetadata!.map(m => m.id)
}

beforeEach(() => {
  store = makeTestSessionDB()
  jest.mocked(getSessionDB).mockResolvedValue(store.db)
})

afterEach(() => {
  for (const root of roots) {
    if (isAlive(root)) {
      destroy(root)
    }
  }
  roots.length = 0
  jest.restoreAllMocks()
  window.history.replaceState(null, '', '/')
})

function duplicateSession(root: Root) {
  const item = root
    .menus()
    .find(m => m.label === 'File')!
    .menuItems()
    .find(m => 'label' in m && m.label === 'Duplicate session')
  if (!item || !('onClick' in item)) {
    throw new Error('no clickable Duplicate session item')
  }
  item.onClick(root.session)
}

test('the copy Duplicate session makes is listed though nothing in it changed', async () => {
  const root = openPage('/main/', ['genes'])
  root.setSession({ name: 'work' })
  duplicateSession(root)
  await waitFor(() => {
    expect(root.session?.name).toBe('work (copy)')
  })
  const { id } = root.session!
  await root.openNewSession()

  expect(await listed(root)).toEqual([id])
})

test('a copy the page reloads to open, for a plugin not loaded, is listed too', async () => {
  const root = openPage('/main/', ['genes'])
  const reload = jest.fn()
  root.setReloadPluginManagerCallback(reload)
  root.setSession({
    name: 'work',
    sessionPlugins: [{ name: 'Extra', umdUrl: 'https://x.org/extra.js' }],
  })
  duplicateSession(root)
  await waitFor(() => {
    expect(reload).toHaveBeenCalled()
  })

  const { id } = reload.mock.calls[0][1]
  expect(await listed(root)).toEqual([id])
  expect(store.sessions.get(id)?.name).toBe('work (copy)')
})

test.each([undefined, 'data/config.json'])(
  'two installs with the config %p list only their own sessions',
  async configPath => {
    const main = openPage('/main/', ['genes'], configPath)
    const id = await saveSessionIn(main, 'genes')
    expect(openTracks(id)).toEqual(['genes'])
    expect(await listed(main)).toEqual([id])

    const latest = openPage('/latest/', ['reads'], configPath)
    expect(await listed(latest)).toEqual([])
  },
)

test('one config spelled two ways is one list, and its sessions reopen in place', async () => {
  const relative = openPage('/main/', ['genes'], 'data/config.json')
  const id = await saveSessionIn(relative, 'genes')
  const absolute = openPage(
    '/main/',
    ['genes'],
    'http://localhost/main/data/config.json',
  )
  expect(await listed(absolute)).toEqual([id])
  await absolute.activateSession(id)
  expect(absolute.session?.id).toBe(id)
})

test('another config’s session opens as a copy, and the original keeps its tracks', async () => {
  const id = await saveSessionIn(openPage('/main/', ['genes']), 'genes')

  const latest = openPage('/latest/', ['reads'])
  jest.spyOn(console, 'error').mockImplementation(() => {})
  await latest.activateSession(id)
  expect(latest.session?.id).not.toBe(id)
  await editAndLeave(latest)

  expect(openTracks(id)).toEqual(['genes'])
  expect(store.metadata.get(id)?.name).toBe('work, edited')
})

test.each([
  [undefined, ''],
  ['data/config.json', 'data/config.json'],
])(
  'a row recorded under a raw path (config %p) stays listed, and is never written over',
  async (configPath, recorded) => {
    const id = await saveSessionIn(
      openPage('/main/', ['genes'], configPath),
      'genes',
    )
    store.metadata.set(id, {
      ...store.metadata.get(id)!,
      configPath: recorded,
    })

    const latest = openPage('/latest/', ['reads'], configPath)
    expect(await listed(latest)).toEqual([id])
    jest.spyOn(console, 'error').mockImplementation(() => {})
    await latest.activateSession(id)
    expect(latest.session?.snackbarMessages.map(m => m.message)).toContain(
      'That session may have been saved with another config, so a copy was opened here',
    )
    const copyId = latest.session!.id
    await editAndLeave(latest)
    await latest.setSavedSessionFavorite(id, true)
    await latest.renameSavedSession(id, 'renamed')

    expect(openTracks(id)).toEqual(['genes'])
    expect(store.metadata.get(id)).toMatchObject({
      name: 'renamed',
      favorite: true,
      configPath: recorded,
    })
    expect(store.metadata.get(copyId)?.configPath).toBe(
      new URL(configPath ?? 'config.json', 'http://localhost/latest/').href,
    )
  },
)
