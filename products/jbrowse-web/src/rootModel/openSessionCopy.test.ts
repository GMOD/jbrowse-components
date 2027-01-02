import PluginManager from '@jbrowse/core/PluginManager'
import { destroy, getSnapshot, isAlive } from '@jbrowse/mobx-state-tree'
import { waitFor } from '@testing-library/react'

import corePlugins from '../corePlugins.ts'
import { getSessionDB } from '../sessionDB.ts'
import { claimSessionId } from '../sessionLock.ts'
import sessionModelFactory from '../sessionModel/index.ts'
import { saveSessionSnapshot } from './persistence.ts'
import rootModelFactory from './rootModel.ts'
import { editTrackName } from './test_util.ts'

import type { SessionDBHandle } from '../sessionDbOps.ts'

jest.mock('../makeWorkerInstance', () => () => {})
jest.mock('./persistence.ts', () => ({
  ...jest.requireActual('./persistence.ts'),
  saveSessionSnapshot: jest.fn(),
}))
jest.mock('../sessionDB.ts', () => ({
  getSessionDB: jest.fn(),
}))
jest.mock('../sessionLock.ts', () => ({
  ...jest.requireActual('../sessionLock.ts'),
  claimSessionId: jest.fn(async () => 'claimed'),
}))

type Root = ReturnType<ReturnType<typeof rootModelFactory>['create']>

const roots: Root[] = []

function makeRoot(sessionDB: Partial<SessionDBHandle> = {}) {
  const pluginManager = new PluginManager(corePlugins.map(P => new P()))
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const root = rootModelFactory({ pluginManager, sessionModelFactory }).create({
    jbrowse: {
      configuration: { rpc: { defaultDriver: 'MainThreadRpcDriver' } },
    },
  })
  root.setSession({ name: 'open session' })
  jest.mocked(getSessionDB).mockResolvedValue(sessionDB as SessionDBHandle)
  roots.push(root)
  return root
}

function deferred<T>() {
  let resolve: (value: T) => void = () => {}
  const promise = new Promise<T>(r => {
    resolve = r
  })
  return { promise, resolve }
}

afterEach(() => {
  for (const root of roots) {
    if (isAlive(root)) {
      destroy(root)
    }
  }
  roots.length = 0
  jest.mocked(saveSessionSnapshot).mockReset()
  jest.mocked(claimSessionId).mockReset()
  jest.mocked(claimSessionId).mockImplementation(async () => 'claimed')
  jest.restoreAllMocks()
})

test('opening a copy saves the session it replaces first', async () => {
  const root = makeRoot()
  const savedNames: string[] = []
  jest.mocked(saveSessionSnapshot).mockImplementation(async session => {
    savedNames.push(session.name)
    return undefined
  })

  await root.openSessionCopy({ id: 'from-file', name: 'dropped' })

  expect(savedNames).toEqual(['open session'])
  expect(root.session?.name).toBe('dropped')
  expect(root.session?.id).not.toBe('from-file')
})

test('the session a copy replaces is saved with an edit made just before', async () => {
  const root = makeRoot()
  let saved: unknown
  jest.mocked(saveSessionSnapshot).mockImplementation(async session => {
    saved = getSnapshot(session)
    return undefined
  })

  editTrackName(root, 'Edited name')
  await root.openSessionCopy({ name: 'dropped' })

  expect(saved).toMatchObject({
    trackConfigDeltas: { t1: { name: 'Edited name' } },
  })
})

test('the session a copy replaces is saved with an edit made while the copy loads', async () => {
  const root = makeRoot()
  const code = deferred<undefined>()
  jest
    .spyOn(root.pluginManager, 'preloadSessionTypes')
    .mockReturnValue(code.promise)
  let saved: unknown
  jest.mocked(saveSessionSnapshot).mockImplementation(async session => {
    saved = getSnapshot(session)
    return undefined
  })

  const opening = root.openSessionCopy({ name: 'dropped' })
  await Promise.resolve()
  editTrackName(root, 'Edited name')
  code.resolve(undefined)
  await opening

  expect(saved).toMatchObject({
    trackConfigDeltas: { t1: { name: 'Edited name' } },
  })
})

test('a failed save keeps the old session open and says why', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const root = makeRoot()
  jest
    .mocked(saveSessionSnapshot)
    .mockRejectedValue(new Error('QuotaExceededError'))

  await root.openSessionCopy({ name: 'dropped' })

  expect(root.session?.name).toBe('open session')
  expect(root.session?.snackbarMessages.map(m => m.message)).toEqual([
    'Error: QuotaExceededError',
  ])
})

test('a new session saves the one it replaces, an edit made just before included', async () => {
  const root = makeRoot()
  let saved: unknown
  jest.mocked(saveSessionSnapshot).mockImplementation(async session => {
    saved = getSnapshot(session)
    return undefined
  })
  const outgoing = root.session!.id

  editTrackName(root, 'Edited name')
  await root.openNewSession()

  expect(saved).toMatchObject({
    id: outgoing,
    trackConfigDeltas: { t1: { name: 'Edited name' } },
  })
  expect(root.session?.id).not.toBe(outgoing)
})

test('a new session opens even where the old one cannot be saved, and says so', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const root = makeRoot()
  jest
    .mocked(saveSessionSnapshot)
    .mockRejectedValue(new Error('QuotaExceededError'))

  await root.openNewSession()

  expect(root.session?.name).not.toBe('open session')
  expect(root.session?.snackbarMessages.map(m => m.message)).toEqual([
    'The previous session could not be saved: Error: QuotaExceededError',
  ])
})

test('a session switch still loading does not replace a copy opened after it', async () => {
  const claim = deferred<'claimed'>()
  jest
    .mocked(claimSessionId)
    .mockImplementation(async id =>
      id === 'saved' ? claim.promise : 'claimed',
    )
  const root = makeRoot({
    get: async () => ({
      id: 'saved',
      name: 'clicked in the list',
      configPath: 'http://localhost/config.json',
    }),
  })

  const switching = root.activateSession('saved')
  await waitFor(() => {
    expect(claimSessionId).toHaveBeenCalledWith('saved')
  })
  await root.openSessionCopy({ name: 'dropped' })
  claim.resolve('claimed')
  await switching

  expect(root.session?.name).toBe('dropped')
})

// SessionLoader.test.ts has the other half: the reload asks about a plugin the
// replaced app had not loaded, and restores the session if it is declined
test('a session listing a plugin that is not loaded goes to the loader whole', async () => {
  const listed = {
    name: 'has a plugin',
    sessionPlugins: [{ name: 'Extra', umdUrl: 'https://x.org/extra.js' }],
    views: [{ id: 'v1', type: 'ExtraView' }],
  }
  const root = makeRoot({
    get: async (_store: string, id: string) => ({
      ...listed,
      id,
      configPath: 'http://localhost/config.json',
    }),
  })
  const reload = jest.fn()
  root.setReloadPluginManagerCallback(reload)

  await root.activateSession('saved')
  await root.openSessionCopy({ ...listed, id: 'from-file' })

  expect(reload.mock.calls.map(([, session]) => session)).toEqual([
    expect.objectContaining({ ...listed, id: 'saved' }),
    listed,
  ])
  expect(reload.mock.calls.map(([, , options]) => options)).toEqual([
    { configIsLive: true },
    { configIsLive: true },
  ])
  expect(root.session?.name).toBe('open session')

  // one the config or this load already has under that name opens in place
  root.pluginManager.runtimePluginDefinitions.push(listed.sessionPlugins[0]!)
  await root.openSessionCopy({ ...listed, views: [] })
  expect(reload).toHaveBeenCalledTimes(2)
  expect(root.session?.name).toBe('has a plugin')
})
