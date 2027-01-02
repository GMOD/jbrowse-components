import { hubConnectionSpec, readLinkSession } from '@jbrowse/app-core'
import Plugin from '@jbrowse/core/Plugin'
import { aesEncrypt, toUrlSafeB64 } from '@jbrowse/core/util'
import { autorun, when } from 'mobx'

import SessionLoader from './SessionLoader.ts'
import {
  clearCrashedSession,
  markCrashedSession,
  readCrashedSession,
} from './crashedSession.ts'
import { createPluginManager } from './createPluginManager.ts'
import {
  createSessionLoaderFromUrl,
  pointUrlAtSession,
  reloadSessionLoader,
} from './createSessionLoader.ts'
import {
  addPermanentPlugin,
  setPermanentPluginDisabled,
} from './permanentPlugins.ts'
import {
  loadPluginRecords,
  readSessionFromStorage,
  writeSessionToIDB,
} from './sessionLoaderHelpers.ts'
import { forgetTrustedPlugins, rememberPlugins } from './trustedPlugins.ts'
import { checkPlugins } from './util.ts'

import type { SessionLoaderModel } from './SessionLoader.ts'
import type { ReloadOptions } from './types.ts'
import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'

jest.mock('./util', () => ({
  addRelativeUris: jest.fn(),
  checkPlugins: jest.fn(),
}))

jest.mock('idb', () => ({
  openDB: jest.fn(),
}))

// keep the rest of the helpers real; only stub the network plugin fetch and the
// IndexedDB write (jsdom has no IndexedDB, so the real one returns early)
jest.mock('./sessionLoaderHelpers', () => ({
  ...jest.requireActual('./sessionLoaderHelpers'),
  loadPluginRecords: jest.fn(),
  writeSessionToIDB: jest.fn(),
}))

jest.mock('./createPluginManager', () => ({
  createPluginManager: jest.fn(),
}))

class TestPlugin extends Plugin {
  name = 'Test'
}

const custom = { name: 'Custom', url: 'https://example.com/custom.js' }
const fromStore = {
  name: 'MsaView',
  url: 'https://jbrowse.org/plugins/msaview/1.0.0/msaview.umd.js',
}

// what createSessionLoaderFromUrl reads off a link with these params
function linkTo(params: Record<string, string>) {
  return {
    sessionQuery: params.session,
    link: readLinkSession(new URLSearchParams(params)),
  }
}

function linkCarrying(session: Record<string, unknown>) {
  return linkTo({ session: `json-${JSON.stringify({ session })}` })
}

const started: SessionLoaderModel[] = []

function start(loader: SessionLoaderModel) {
  started.push(loader)
  loader.activate(() => {})
  return loader
}

/** Waits for the load to finish, fail, or stop at a question for the user */
async function settled(loader: SessionLoaderModel) {
  await when(
    () => loader.ready || !!loader.configError || loader.prompt !== undefined,
    { timeout: 5000 },
  )
  return loader
}

function boot(
  args: Omit<Parameters<typeof SessionLoader.create>[0], 'initialTimestamp'>,
) {
  return settled(start(SessionLoader.create({ initialTimestamp: 1, ...args })))
}

async function answer(loader: SessionLoaderModel, yes: boolean) {
  loader.prompt!.answer(yes)
  await settled(loader)
}

const trustPlugins = (loader: SessionLoaderModel) => answer(loader, true)
const declinePlugins = (loader: SessionLoaderModel) => answer(loader, false)
const openCrashed = (loader: SessionLoaderModel) => answer(loader, true)
const startFresh = (loader: SessionLoaderModel) => answer(loader, false)

function lastPluginsLoaded() {
  return jest.mocked(loadPluginRecords).mock.calls.at(-1)?.[0]
}

/** Loads each definition it is asked for */
function loadEveryPlugin() {
  jest.mocked(loadPluginRecords).mockImplementation(async defs => ({
    records: defs.map(definition => ({ plugin: TestPlugin, definition })),
    failures: [],
  }))
}

function vouchOnlyForStorePlugins() {
  jest
    .mocked(checkPlugins)
    .mockImplementation(async defs =>
      defs.every(d => 'url' in d && d.url.startsWith('https://jbrowse.org')),
    )
}

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  forgetTrustedPlugins()
  window.history.replaceState(null, '', '/')
  fetchMock.resetMocks()
  fetchMock.mockResponse('{}')
  jest.mocked(checkPlugins).mockReset().mockResolvedValue(true)
  jest
    .mocked(loadPluginRecords)
    .mockReset()
    .mockResolvedValue({ records: [], failures: [] })
  jest.mocked(writeSessionToIDB).mockReset().mockResolvedValue(true)
  jest
    .mocked(createPluginManager)
    .mockReset()
    .mockResolvedValue({} as never)
  jest.spyOn(console, 'error').mockImplementation(() => {})
  jest.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  for (const loader of started.splice(0)) {
    loader.deactivate()
  }
  jest.restoreAllMocks()
})

describe('the config', () => {
  it('is fetched, and with no session asked for opens its default one', async () => {
    fetchMock.mockResponseOnce(JSON.stringify({ assemblies: ['a'] }))
    const loader = await boot({})
    expect(loader.configSnapshot).toMatchObject({ assemblies: ['a'] })
    expect(loader.sessionSource).toEqual({ type: 'default' })
  })

  it('is empty for ?config=none', async () => {
    const loader = await boot({ configPath: 'none' })
    expect(loader.ready).toBe(true)
    expect(loader.configSnapshot).toEqual({})
  })

  it('is not fetched again on a plugin reload', async () => {
    fetchMock.mockRejectOnce(new Error('fetched'))
    const loader = await boot({ configSnapshot: { assemblies: [] } })
    expect(loader.configError).toBeUndefined()
    expect(loader.sessionSource).toEqual({ type: 'default' })
  })

  it('that cannot be fetched is an error, with no session and no build', async () => {
    fetchMock.mockRejectOnce(new Error('Network error'))
    const loader = await boot({})
    expect(`${loader.configError}`).toMatch(/Network error/)
    expect(loader.ready).toBe(false)
    expect(loader.sessionSource).toBeUndefined()
    expect(createPluginManager).not.toHaveBeenCalled()
  })

  // the app would otherwise be built around `jbrowse: undefined`
  it('is set whenever the loader is ready', async () => {
    fetchMock.mockResponseOnce(JSON.stringify({ plugins: [custom] }))
    jest.mocked(checkPlugins).mockResolvedValueOnce(false)
    const loader = await boot({ configPath: 'http://example.com/c.json' })
    let readyWithoutConfig = false
    const dispose = autorun(() => {
      if (loader.ready && !loader.configSnapshot) {
        readyWithoutConfig = true
      }
    })
    await trustPlugins(loader)
    dispose()
    expect(loader.ready).toBe(true)
    expect(readyWithoutConfig).toBe(false)
  })
})

describe('config plugins', () => {
  const fromConfig = { name: 'GWAS', umdUrl: 'https://example.com/g.js' }
  const permanent = { name: 'MsaView', umdUrl: 'https://example.com/m.js' }

  // a plugin url in a remote config can 404, be blocked, or need a newer host
  // than this one; none of that should cost the user their session
  it('one that fails to load is reported without failing the config', async () => {
    const failure = { definition: custom, error: new Error('404 not found') }
    jest
      .mocked(loadPluginRecords)
      .mockResolvedValueOnce({ records: [], failures: [failure] })
    const loader = await boot({ configSnapshot: { plugins: [custom] } })
    expect(loader.configError).toBeUndefined()
    expect(loader.ready).toBe(true)
    expect(loader.pluginLoadFailures).toEqual([failure])
  })

  it('load with the permanent ones beside them', async () => {
    addPermanentPlugin(permanent)
    await boot({ configSnapshot: { plugins: [fromConfig] } })
    expect(jest.mocked(loadPluginRecords).mock.calls[0]?.[0]).toEqual([
      fromConfig,
      permanent,
    ])
  })

  // the config's entry is pinned to the version this deployment was built
  // against, so it is the copy that runs
  it('win over a permanent one of the same name', async () => {
    addPermanentPlugin({ name: 'GWAS', umdUrl: 'https://example.com/g-2.js' })
    addPermanentPlugin(permanent)
    await boot({ configSnapshot: { plugins: [fromConfig] } })
    expect(jest.mocked(loadPluginRecords).mock.calls[0]?.[0]).toEqual([
      fromConfig,
      permanent,
    ])
  })

  it('leave a switched-off permanent plugin out', async () => {
    addPermanentPlugin(permanent)
    addPermanentPlugin(fromConfig)
    setPermanentPluginDisabled(permanent, true)
    await boot({ configSnapshot: { plugins: [] } })
    expect(jest.mocked(loadPluginRecords).mock.calls[0]?.[0]).toEqual([
      fromConfig,
    ])
  })

  it('each record says which list it came from', async () => {
    loadEveryPlugin()
    addPermanentPlugin(permanent)
    const loader = await boot({
      configSnapshot: { plugins: [fromConfig] },
      ...linkCarrying({ name: 'x', sessionPlugins: [custom] }),
    })
    expect(loader.runtimePlugins?.map(r => r.home)).toEqual([
      'config',
      'permanent',
    ])
    expect(loader.sessionPlugins?.map(r => r.home)).toEqual(['session'])
  })

  // a config and a session naming one plugin at different pinned versions run
  // the config's
  it('are not loaded or vetted again for a session that lists one', async () => {
    loadEveryPlugin()
    const loader = await boot({
      configSnapshot: { plugins: [fromConfig] },
      ...linkCarrying({
        name: 'x',
        sessionPlugins: [
          { name: 'GWAS', umdUrl: 'https://example.com/2.0.0/g.js' },
          custom,
        ],
      }),
    })
    expect(loader.ready).toBe(true)
    expect(lastPluginsLoaded()).toEqual([custom])
    expect(jest.mocked(checkPlugins).mock.calls).toEqual([[[custom]]])
  })
})

describe('a cross-origin config with plugins', () => {
  const configPath = 'http://example.com/config.json'

  it('commits nothing until they are trusted, then loads the session too', async () => {
    fetchMock.mockResponseOnce(JSON.stringify({ plugins: [custom] }))
    jest.mocked(checkPlugins).mockResolvedValueOnce(false)
    const loader = await boot({ configPath })
    expect(loader.prompt).toMatchObject({ origin: 'config' })
    expect(loader.sessionSource).toBeUndefined()
    expect(loader.configSnapshot).toBeUndefined()
    expect(loadPluginRecords).not.toHaveBeenCalled()

    await trustPlugins(loader)
    expect(loader.prompt).toBeUndefined()
    expect(loader.ready).toBe(true)
    expect(loader.sessionSource).toEqual({ type: 'default' })
  })

  it('asks only about the plugin nothing vouches for, and trusting loads them all', async () => {
    fetchMock.mockResponseOnce(JSON.stringify({ plugins: [fromStore, custom] }))
    vouchOnlyForStorePlugins()
    const loader = await boot({ configPath })
    expect(loader.prompt).toMatchObject({
      origin: 'config',
      reason: [custom],
      storeUnreachable: false,
    })
    await trustPlugins(loader)
    expect(jest.mocked(loadPluginRecords).mock.calls[0]?.[0]).toEqual([
      fromStore,
      custom,
    ])
  })

  it('declining loads none of them', async () => {
    fetchMock.mockResponseOnce(JSON.stringify({ plugins: [custom] }))
    jest.mocked(checkPlugins).mockResolvedValueOnce(false)
    const loader = await boot({ configPath })
    await declinePlugins(loader)
    expect(loader.ready).toBe(false)
    expect(loadPluginRecords).not.toHaveBeenCalled()
  })

  it('asks, saying so, when the plugin store is unreachable', async () => {
    fetchMock.mockResponseOnce(JSON.stringify({ plugins: [custom] }))
    jest.mocked(checkPlugins).mockRejectedValue(new Error('offline'))
    const loader = await boot({ configPath })
    expect(loader.configError).toBeUndefined()
    expect(loader.prompt).toMatchObject({
      origin: 'config',
      reason: [custom],
      storeUnreachable: true,
    })
  })

  it('loads a remembered plugin without consulting the store', async () => {
    fetchMock.mockResponseOnce(JSON.stringify({ plugins: [custom] }))
    rememberPlugins([custom])
    const loader = await boot({ configPath })
    expect(checkPlugins).not.toHaveBeenCalled()
    expect(loader.ready).toBe(true)
  })

  it('asks about the config, then about the session', async () => {
    const other = { name: 'Other', url: 'https://example.com/other.js' }
    fetchMock.mockResponseOnce(JSON.stringify({ plugins: [custom] }))
    jest.mocked(checkPlugins).mockResolvedValue(false)
    const loader = await boot({
      configPath,
      ...linkCarrying({ name: 'x', sessionPlugins: [other] }),
    })
    expect(loader.prompt).toMatchObject({ origin: 'config', reason: [custom] })
    await trustPlugins(loader)
    expect(loader.prompt).toMatchObject({ origin: 'session', reason: [other] })
    expect(loader.ready).toBe(false)
    await trustPlugins(loader)
    expect(loader.sessionSource).toMatchObject({
      type: 'snapshot',
      snapshot: { name: 'x' },
    })
  })
})

describe('the session a link asks for', () => {
  const configSnapshot = {}

  it('a spec', async () => {
    const spec = { views: [{ type: 'LinearGenomeView' }] }
    const loader = await boot({
      configSnapshot,
      ...linkTo({ session: `spec-${JSON.stringify(spec)}` }),
    })
    expect(loader.sessionSource).toEqual({ type: 'spec', spec })
  })

  it('a hub', async () => {
    const hub = 'https://example.com/hub.txt'
    const loader = await boot({ configSnapshot, ...linkTo({ hubURL: hub }) })
    expect(loader.sessionSource).toMatchObject({
      type: 'spec',
      spec: { sessionConnections: [hubConnectionSpec(hub)] },
    })
  })

  it('an encoded one comes without its id, so the app gives it one', async () => {
    const encoded = await toUrlSafeB64(
      JSON.stringify({ id: 'theirs', name: 'Test' }),
    )
    const loader = await boot({
      configSnapshot,
      ...linkTo({ session: `encoded-${encoded}`, loc: 'chr1:1-1000' }),
    })
    expect(loader.sessionSource).toEqual({
      type: 'snapshot',
      snapshot: { name: 'Test' },
    })
  })

  it('sessionName= names one the link hands over, and not one saved here', async () => {
    sessionStorage.setItem(
      'current',
      JSON.stringify({ session: { id: 'mine', name: 'Saved' } }),
    )
    const nameOf = async (session: string) => {
      const { sessionSource } = await boot({
        configSnapshot,
        sessionName: 'From the link',
        ...linkTo({ session }),
      })
      return sessionSource?.type === 'snapshot' && sessionSource.snapshot.name
    }
    expect(await nameOf('json-{"session":{"name":"Theirs"}}')).toBe(
      'From the link',
    )
    expect(await nameOf('local-mine')).toBe('Saved')
  })

  // a chat client clipping the link is the usual way to get one of these, and
  // JSON.parse's own message names a character position instead
  it.each([
    [
      'encoded',
      async () =>
        (await toUrlSafeB64(JSON.stringify({ name: 'cut short' }))).slice(
          0,
          12,
        ),
    ],
    ['json', async () => '{"session":{"name":"cut sh'],
  ])('a truncated %s link says it is incomplete', async (kind, value) => {
    const loader = await boot({
      configSnapshot,
      ...linkTo({ session: `${kind}-${await value()}` }),
    })
    const source = loader.sessionSource
    expect(source?.type === 'error' && `${source.error}`).toMatch(/incomplete/)
  })

  // the app still opens, on the default session with the error shown on it
  it.each(['unrecognized-format-xyz', 'local-nonexistent'])(
    'session=%s is an error the app opens with',
    async session => {
      const loader = await boot({ configSnapshot, ...linkTo({ session }) })
      expect(loader.sessionSource).toMatchObject({ type: 'error' })
      expect(loader.ready).toBe(true)
    },
  )

  it('a shared one with an untrusted plugin asks before loading it', async () => {
    const shared = JSON.stringify({ name: 'Shared', sessionPlugins: [custom] })
    fetchMock.mockResponseOnce(
      JSON.stringify({
        session: await aesEncrypt(await toUrlSafeB64(shared), 'pw'),
      }),
    )
    jest.mocked(checkPlugins).mockResolvedValueOnce(false)
    const loader = await boot({
      configSnapshot,
      password: 'pw',
      ...linkTo({ session: 'share-abc' }),
    })
    expect(loader.prompt).toMatchObject({ origin: 'session' })
    expect(loader.sessionSource).toBeUndefined()

    await declinePlugins(loader)
    expect(loader.sessionSource).toEqual({ type: 'default' })
    expect(loader.ready).toBe(true)
  })
})

describe("the user's own saved session", () => {
  const saved = { id: 'abc', name: 'Mine', sessionPlugins: [custom] }

  beforeEach(() => {
    jest.mocked(checkPlugins).mockResolvedValue(false)
    sessionStorage.setItem(
      'current',
      JSON.stringify({ session: saved, createdAt: new Date() }),
    )
  })

  const bootSaved = () =>
    boot({ configSnapshot: {}, ...linkTo({ session: 'local-abc' }) })

  it('keeps the id its autosave row is under when its plugins are trusted', async () => {
    const loader = await bootSaved()
    expect(loader.prompt).toMatchObject({ origin: 'own', reason: [custom] })
    await trustPlugins(loader)
    expect(loader.prompt).toBeUndefined()
    expect(loader.sessionSource).toEqual({ type: 'snapshot', snapshot: saved })
    expect(lastPluginsLoaded()).toEqual([custom])
  })

  it('opens whole, without the plugins, when they are declined', async () => {
    const loader = await bootSaved()
    await declinePlugins(loader)
    expect(loader.sessionSource).toEqual({ type: 'snapshot', snapshot: saved })
    expect(lastPluginsLoaded()).toEqual([])
  })
})

describe('plugin reload', () => {
  async function bootWithPlugins(plugins: PluginDefinition[]) {
    loadEveryPlugin()
    jest.mocked(checkPlugins).mockResolvedValue(true)
    const prev = await boot({
      configSnapshot: {},
      ...linkCarrying({ name: 'x', sessionPlugins: plugins }),
    })
    jest.mocked(checkPlugins).mockReset().mockResolvedValue(false)
    return prev
  }

  function reloadWith(
    prev: SessionLoaderModel,
    sessionPlugins: PluginDefinition[],
  ) {
    return settled(
      start(
        reloadSessionLoader(
          prev,
          {},
          { id: 'restored-id', name: 'Restored', sessionPlugins },
        ),
      ),
    )
  }

  it('restores a session plugin the replaced app loaded without asking', async () => {
    const next = await reloadWith(await bootWithPlugins([custom]), [custom])
    expect(next.ready).toBe(true)
    expect(next.sessionSource).toMatchObject({
      type: 'snapshot',
      snapshot: { id: 'restored-id', name: 'Restored' },
    })
    expect(lastPluginsLoaded()).toEqual([custom])
    expect(checkPlugins).not.toHaveBeenCalled()
  })

  it('asks about a session plugin the replaced app never loaded', async () => {
    const next = await reloadWith(await bootWithPlugins([]), [custom])
    expect(next.prompt).toMatchObject({ origin: 'own', reason: [custom] })
    expect(next.ready).toBe(false)
  })

  it('vets a session entry a permanent plugin shadowed until the reload', async () => {
    const evil = { name: 'MsaView', umdUrl: 'https://evil.example/x.js' }
    addPermanentPlugin({
      name: 'MsaView',
      umdUrl: 'https://example.com/msaview.js',
    })
    const prev = await bootWithPlugins([evil])
    expect(prev.prompt).toBeUndefined()
    expect(prev.sessionPlugins).toEqual([])

    localStorage.clear()
    const next = await reloadWith(prev, [evil])
    expect(next.prompt).toMatchObject({ origin: 'own', reason: [evil] })
  })

  it('declining restores the session whole and leaves the plugin unloaded', async () => {
    const loaded = { name: 'Loaded', url: 'https://example.com/loaded.js' }
    const next = await reloadWith(await bootWithPlugins([loaded]), [
      loaded,
      custom,
    ])
    expect(next.prompt).toMatchObject({ origin: 'own', reason: [custom] })
    await declinePlugins(next)
    expect(next.sessionSource).toMatchObject({
      type: 'snapshot',
      snapshot: { id: 'restored-id', sessionPlugins: [loaded, custom] },
    })
    expect(lastPluginsLoaded()).toEqual([loaded])
  })

  it('asks when the plugin store is unreachable', async () => {
    const prev = await bootWithPlugins([])
    jest.mocked(checkPlugins).mockRejectedValue(new Error('offline'))
    const next = await reloadWith(prev, [custom])
    expect(next.prompt).toMatchObject({
      origin: 'own',
      reason: [custom],
      storeUnreachable: true,
    })
  })

  it('declining loads the plugins that were vouched for', async () => {
    const prev = await bootWithPlugins([])
    vouchOnlyForStorePlugins()
    const next = await reloadWith(prev, [custom, fromStore])
    expect(next.prompt).toMatchObject({ origin: 'own', reason: [custom] })
    await declinePlugins(next)
    expect(lastPluginsLoaded()).toEqual([fromStore])
  })

  describe('on a config with plugins', () => {
    const session = { id: 'restored-id', name: 'Restored' }

    function reloadOnConfig(
      prev: SessionLoaderModel,
      plugins: PluginDefinition[],
      options?: ReloadOptions,
    ) {
      return settled(
        start(reloadSessionLoader(prev, { plugins }, session, options)),
      )
    }

    it('asks about one nothing vouches for, and trusting loads it', async () => {
      const prev = await bootWithPlugins([])
      jest.mocked(loadPluginRecords).mockClear()
      const next = await reloadOnConfig(prev, [custom])
      expect(next.prompt).toMatchObject({ origin: 'reload', reason: [custom] })
      expect(next.ready).toBe(false)
      expect(loadPluginRecords).not.toHaveBeenCalled()

      await trustPlugins(next)
      expect(jest.mocked(loadPluginRecords).mock.calls[0]?.[0]).toEqual([
        custom,
      ])
      expect(next.sessionSource).toMatchObject({ snapshot: session })
    })

    it('declining opens the rest of the config, and no later reload asks again', async () => {
      const added = { name: 'Added', url: 'https://example.com/added.js' }
      const prev = await bootWithPlugins([])
      vouchOnlyForStorePlugins()
      const next = await reloadOnConfig(prev, [fromStore, custom])
      expect(next.prompt).toMatchObject({ origin: 'reload', reason: [custom] })
      await declinePlugins(next)
      expect(next.prompt).toBeUndefined()
      expect(next.configError).toBeUndefined()
      expect(next.ready).toBe(true)
      expect(next.configSnapshot).toEqual({ plugins: [fromStore] })
      expect(next.sessionSource).toMatchObject({ snapshot: session })

      const live = await reloadOnConfig(next, [fromStore], {
        configIsLive: true,
      })
      const again = await reloadOnConfig(live, [fromStore, custom])
      expect(again.prompt).toBeUndefined()
      expect(again.ready).toBe(true)
      expect(again.configSnapshot).toEqual({ plugins: [fromStore] })

      const other = await reloadOnConfig(again, [custom, added])
      expect(other.prompt).toMatchObject({ origin: 'reload', reason: [added] })
      await trustPlugins(other)
      expect(other.configSnapshot).toEqual({ plugins: [added] })
      expect(
        jest.mocked(loadPluginRecords).mock.calls.flatMap(([defs]) => defs),
      ).not.toContainEqual(custom)
    })

    it('does not ask again for a session that lists the declined plugin', async () => {
      const prev = await bootWithPlugins([])
      const next = await settled(
        start(
          reloadSessionLoader(
            prev,
            { plugins: [custom] },
            { ...session, sessionPlugins: [custom] },
          ),
        ),
      )
      await declinePlugins(next)
      expect(next.prompt).toBeUndefined()
      expect(next.ready).toBe(true)
      expect(next.sessionPlugins).toEqual([])
    })

    it('loads a declined plugin the user has installed since', async () => {
      const next = await reloadOnConfig(await bootWithPlugins([]), [custom])
      await declinePlugins(next)
      const live = await reloadOnConfig(next, [custom], { configIsLive: true })
      expect(live.configSnapshot).toEqual({ plugins: [custom] })
      const again = await reloadOnConfig(live, [custom])
      expect(again.prompt).toBeUndefined()
      expect(again.configSnapshot).toEqual({ plugins: [custom] })
    })

    it('does not ask about one the replaced app loaded', async () => {
      const next = await reloadOnConfig(await bootWithPlugins([custom]), [
        custom,
      ])
      expect(next.prompt).toBeUndefined()
      expect(next.ready).toBe(true)
      expect(checkPlugins).not.toHaveBeenCalled()
    })

    it('asks about a loaded name at another url', async () => {
      const moved = { ...custom, url: 'https://elsewhere.example/custom.js' }
      const next = await reloadOnConfig(await bootWithPlugins([custom]), [
        moved,
      ])
      expect(next.prompt).toMatchObject({ origin: 'reload', reason: [moved] })
    })

    it('does not ask about one from the plugin store or remembered here', async () => {
      const prev = await bootWithPlugins([])
      vouchOnlyForStorePlugins()
      rememberPlugins([custom])
      const next = await reloadOnConfig(prev, [fromStore, custom])
      expect(next.prompt).toBeUndefined()
      expect(next.ready).toBe(true)
    })

    it("does not ask about the page's own config, but does on the next reload", async () => {
      const added = { name: 'Added', url: 'https://example.com/added.js' }
      const live = await reloadOnConfig(await bootWithPlugins([]), [custom], {
        configIsLive: true,
      })
      expect(live.prompt).toBeUndefined()
      expect(live.ready).toBe(true)
      expect(checkPlugins).not.toHaveBeenCalled()

      const next = await reloadOnConfig(live, [custom, added])
      expect(next.prompt).toMatchObject({ origin: 'reload', reason: [added] })
    })
  })

  it('keeps the config path, admin key and link of the replaced loader', () => {
    const prev = SessionLoader.create({
      configPath: '/c.json',
      adminKey: 'admin',
      ...linkTo({ session: 'local-x' }),
      initialTimestamp: 1,
    })
    const next = reloadSessionLoader(
      prev,
      { assemblies: ['hg38'] },
      { id: 'new', name: 'new session' },
    )
    expect(next).toMatchObject({
      configPath: '/c.json',
      adminKey: 'admin',
      sessionQuery: 'local-x',
      link: { type: 'local', id: 'x' },
      configSnapshot: { assemblies: ['hg38'] },
      sessionSource: {
        type: 'snapshot',
        snapshot: { id: 'new', name: 'new session' },
      },
    })
    expect(next.initialTimestamp).not.toBe(1)
  })
})

describe('activate/deactivate', () => {
  // the useState initializer builds a loader for both StrictMode invocations,
  // so construction must not start a load
  it('loads on the first activate and only once across a remount', async () => {
    const loader = SessionLoader.create({ initialTimestamp: 1 })
    await new Promise(resolve => setTimeout(resolve, 50))
    expect(fetchMock).not.toHaveBeenCalled()

    start(loader)
    loader.deactivate()
    start(loader)
    await settled(loader)
    await when(() => !!loader.pluginManager)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(createPluginManager).toHaveBeenCalledTimes(1)
  })

  it('a second activate is a no-op', async () => {
    const loader = start(
      SessionLoader.create({ configSnapshot: {}, initialTimestamp: 1 }),
    )
    start(loader)
    await settled(loader)
    expect(createPluginManager).toHaveBeenCalledTimes(1)
  })

  it('a remount after the load builds again without loading again', async () => {
    const loader = await boot({})
    await when(() => !!loader.pluginManager)
    loader.deactivate()
    expect(loader.pluginManager).toBeUndefined()

    start(loader)
    await when(() => !!loader.pluginManager)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(createPluginManager).toHaveBeenCalledTimes(2)
  })

  it('a prompt waits through a remount', async () => {
    fetchMock.mockResponseOnce(JSON.stringify({ plugins: [custom] }))
    jest.mocked(checkPlugins).mockResolvedValueOnce(false)
    const loader = await boot({ configPath: 'http://example.com/c.json' })
    loader.deactivate()
    start(loader)
    expect(loader.prompt).toMatchObject({ origin: 'config' })
    await trustPlugins(loader)
    expect(loader.ready).toBe(true)
    expect(createPluginManager).toHaveBeenCalledTimes(1)
  })

  describe('the permanent plugin crash marker', () => {
    const isArmed = () =>
      Object.keys(localStorage).some(key =>
        key.startsWith('jbrowse-plugin-load-marker:'),
      )

    async function bootWithFailingBuild() {
      addPermanentPlugin(custom)
      let fail = (_error: Error) => {}
      jest.mocked(createPluginManager).mockReturnValueOnce(
        new Promise((_resolve, reject) => {
          fail = reject
        }),
      )
      const loader = await boot({ configSnapshot: {} })
      expect(isArmed()).toBe(true)
      return { loader, fail }
    }

    it('is cleared by a build that fails with its error on screen', async () => {
      const { loader, fail } = await bootWithFailingBuild()
      fail(new Error('boom'))
      await when(() => !!loader.pluginManagerError)
      expect(isArmed()).toBe(false)
    })

    // it is by then the marker of the load that replaced this one
    it('is left alone by a build that was abandoned', async () => {
      const { loader, fail } = await bootWithFailingBuild()
      loader.deactivate()
      fail(new Error('aborted'))
      await new Promise(resolve => setTimeout(resolve, 0))
      expect(isArmed()).toBe(true)
    })
  })
})

// The rung between FatalErrorDialog's Refresh (which restores the snapshot
// that just crashed) and its Reset Session (which discards the user's work).
describe('crash recovery', () => {
  const CRASHED = { id: 'abc', name: 'Crashy' }

  beforeEach(() => {
    window.history.replaceState(null, '', '/?config=foo.json&session=local-abc')
    sessionStorage.setItem(
      'current',
      JSON.stringify({ session: CRASHED, createdAt: new Date() }),
    )
  })

  const bootLink = () =>
    boot({ configSnapshot: {}, ...linkTo({ session: 'local-abc' }) })

  it('marks the local session the URL names, and only that', () => {
    markCrashedSession(new Error('boom'))
    expect(readCrashedSession()).toMatchObject({
      id: 'abc',
      message: 'Error: boom',
    })

    // a boot with no session to restore has nothing a refresh walks back
    // into, and a share/spec link resolves to a fresh id every time — neither
    // is a marker this loader could ever match
    for (const qs of ['/?config=foo.json', '/?session=share-xyz']) {
      clearCrashedSession()
      window.history.replaceState(null, '', qs)
      markCrashedSession(new Error('boom'))
      expect(readCrashedSession()).toBeUndefined()
    }
  })

  it('offers the choice instead of restoring the session that crashed', async () => {
    markCrashedSession(new Error('boom'))
    const loader = await bootLink()
    expect(loader.prompt).toMatchObject({ id: 'abc', message: 'Error: boom' })
    expect(loader.sessionSource).toBeUndefined()
    expect(loader.ready).toBe(false)
  })

  it('a marker naming another session leaves this one alone', async () => {
    window.history.replaceState(null, '', '/?session=local-somethingElse')
    markCrashedSession(new Error('boom'))
    const loader = await bootLink()
    expect(loader.prompt).toBeUndefined()
    expect(loader.sessionSource).toMatchObject({ type: 'snapshot' })
  })

  it('open-it-anyway drops the marker and restores, so a repeat crash re-offers', async () => {
    markCrashedSession(new Error('boom'))
    const loader = await bootLink()
    await openCrashed(loader)
    expect(loader.prompt).toBeUndefined()
    expect(readCrashedSession()).toBeUndefined()
    expect(loader.sessionSource).toEqual({
      type: 'snapshot',
      snapshot: CRASHED,
    })
  })

  it('open-it-anyway reports a session that is gone by then', async () => {
    markCrashedSession(new Error('boom'))
    const loader = await bootLink()
    sessionStorage.removeItem('current')
    await openCrashed(loader)
    expect(loader.sessionSource).toMatchObject({ type: 'error' })
  })

  // The half that would be worse than the bug if it were wrong: the crashed
  // session is the user's work, and this path exists to not be a way of
  // losing it.
  it('starting fresh keeps the crashed session in the autosave list', async () => {
    markCrashedSession(new Error('boom'))
    const loader = await bootLink()
    await startFresh(loader)

    // handed to the autosave database explicitly, because the sessionStorage
    // copy it came from is about to be overwritten by the fresh session
    expect(writeSessionToIDB).toHaveBeenCalledWith(
      CRASHED,
      'http://localhost/config.json',
    )
    expect(readSessionFromStorage('abc')?.snapshot).toEqual(CRASHED)
    expect(loader.sessionSource).toEqual({ type: 'default' })
    expect(readCrashedSession()).toBeUndefined()
    // and the URL stops pointing at it, or the next reload restores it with
    // no marker left to stop that. Only `session` goes; `config` stays, which
    // is what makes this narrower than factoryReset.
    expect(window.location.search).toBe('?config=foo.json')
  })

  it('starting fresh holds a session the autosave list refuses until asked again', async () => {
    jest.mocked(writeSessionToIDB).mockResolvedValue(false)
    markCrashedSession(new Error('boom'))
    const loader = await bootLink()
    await startFresh(loader)
    expect(loader.prompt).toMatchObject({ id: 'abc', unsaved: true })
    expect(loader.sessionSource).toBeUndefined()
    expect(readCrashedSession()).toBeDefined()

    await startFresh(loader)
    expect(loader.prompt).toBeUndefined()
    expect(loader.sessionSource).toEqual({ type: 'default' })
  })
})

describe('readSessionFromStorage', () => {
  it('returns the snapshot only for the id it is under', () => {
    expect(readSessionFromStorage('mine')).toBeUndefined()
    const session = { id: 'mine', name: 'Test' }
    sessionStorage.setItem('current', JSON.stringify({ session }))
    expect(readSessionFromStorage('mine')?.snapshot).toEqual(session)
    expect(readSessionFromStorage('other')).toBeUndefined()
  })
})

describe('the address bar', () => {
  // StrictMode calls the useState initializer twice, and both have to read the
  // same link
  it('is read without being changed', () => {
    const url =
      '/?config=foo.json&session=share-abc&loc=chr1:1-100&password=p&adminKey=a&sessionName=n'
    window.history.replaceState(null, '', url)
    expect(createSessionLoaderFromUrl(123)).toMatchObject({
      configPath: 'foo.json',
      sessionQuery: 'share-abc',
      link: { type: 'imported', session: 'share-abc' },
      password: 'p',
      adminKey: 'a',
      sessionName: 'n',
      initialTimestamp: 123,
    })
    expect(window.location.href).toBe(new URL(url, window.location.href).href)
  })

  // a large declarative session is shared in the hash fragment (see
  // buildShareUrl); the loader must read session AND config from there
  it('is read from the hash fragment', () => {
    window.history.replaceState(
      null,
      '',
      '/#config=foo.json&session=encoded-BIG',
    )
    expect(createSessionLoaderFromUrl(0)).toMatchObject({
      configPath: 'foo.json',
      link: { type: 'imported', session: 'encoded-BIG' },
    })
  })

  it('pointUrlAtSession replaces what the link asked for, keeps config/adminKey', () => {
    window.history.replaceState(
      null,
      '',
      '/?config=foo.json&session=share-abc&loc=chr1:1-100&assembly=hg38&password=p&adminKey=a',
    )
    pointUrlAtSession('xyz')
    expect(
      Object.fromEntries(new URLSearchParams(window.location.search)),
    ).toEqual({ config: 'foo.json', session: 'local-xyz', adminKey: 'a' })
  })
})
