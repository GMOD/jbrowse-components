import { hubConnectionSpec } from '@jbrowse/app-core'
import Plugin from '@jbrowse/core/Plugin'
import { aesEncrypt, toUrlSafeB64 } from '@jbrowse/core/util'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { autorun, when } from 'mobx'

import SessionLoader from './SessionLoader.ts'
import {
  clearCrashedSession,
  markCrashedSession,
  readCrashedSession,
} from './crashedSession.ts'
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
import type { SessionSource } from './types.ts'
import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'

// Mock dependencies
jest.mock('./util', () => ({
  addRelativeUris: jest.fn(),
  checkPlugins: jest.fn().mockResolvedValue(true),
}))

jest.mock('idb', () => ({
  openDB: jest.fn(),
}))

// keep the rest of the helpers real; only stub the network plugin fetch and the
// IndexedDB write (jsdom has no IndexedDB, so the real one returns early)
jest.mock('./sessionLoaderHelpers', () => ({
  ...jest.requireActual('./sessionLoaderHelpers'),
  loadPluginRecords: jest.fn().mockResolvedValue({ records: [], failures: [] }),
  writeSessionToIDB: jest.fn().mockResolvedValue(true),
}))

jest.mock('./createPluginManager', () => ({
  // async in production (it preloads lazy view state models); a bare jest.fn()
  // returns undefined and buildPluginManager's .then would throw on it
  createPluginManager: jest.fn().mockResolvedValue({}),
}))

describe('SessionLoader', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    sessionStorage.clear()
    forgetTrustedPlugins()
    localStorage.clear()
    fetchMock.mockResponse('{}')
    jest.spyOn(console, 'error').mockImplementation(() => {})
    jest.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  describe('session type detection getters', () => {
    it('detects session query type from the prefix', () => {
      const type = (sessionQuery: string) =>
        SessionLoader.create({ sessionQuery, initialTimestamp: Date.now() })
          .sessionQueryType
      expect(type('share-abc123')).toBe('share')
      expect(type('local-abc123')).toBe('local')
      expect(type('encoded-abc123')).toBe('encoded')
      expect(type('json-{"session":{}}')).toBe('json')
      expect(type('spec-{"views":[]}')).toBe('spec')
    })

    it('detects hub session', () => {
      const loader = SessionLoader.create({
        hubURL: ['https://example.com/hub.txt'],
        initialTimestamp: Date.now(),
      })
      expect(loader.isHubSession).toBe(true)
    })

    it('detects JB1 style session with loc', () => {
      const loader = SessionLoader.create({
        loc: 'chr1:1-1000',
        initialTimestamp: Date.now(),
      })
      expect(loader.isJb1StyleSession).toBe(true)
    })

    it('detects JB1 style session with assembly', () => {
      const loader = SessionLoader.create({
        assembly: 'hg38',
        initialTimestamp: Date.now(),
      })
      expect(loader.isJb1StyleSession).toBe(true)
    })

    it('extendDefaultSession reads the extendSession URL param', () => {
      expect(
        SessionLoader.create({
          loc: 'chr1:1-1000',
          initialTimestamp: Date.now(),
        }).extendDefaultSession,
      ).toBe(false)

      expect(
        SessionLoader.create({
          loc: 'chr1:1-1000',
          extendSession: true,
          initialTimestamp: Date.now(),
        }).extendDefaultSession,
      ).toBe(true)
    })

    it('builds defaultSessionViewInit from loc when extendSession enabled', () => {
      const loader = SessionLoader.create({
        loc: 'chr1:1-1000',
        tracks: 'a,b',
        highlight: 'chr1:5-10',
        extendSession: true,
        initialTimestamp: Date.now(),
      })
      expect(loader.defaultSessionViewInit).toEqual({
        loc: 'chr1:1-1000',
        assembly: undefined,
        tracks: ['a', 'b'],
        tracklist: undefined,
        nav: undefined,
        highlight: ['chr1:5-10'],
      })
    })

    it('defaultSessionViewInit is undefined when extendSession disabled', () => {
      expect(
        SessionLoader.create({
          loc: 'chr1:1-1000',
          initialTimestamp: Date.now(),
        }).defaultSessionViewInit,
      ).toBeUndefined()
    })

    it('extendSession routes loc to default session instead of a spec', async () => {
      const loader = SessionLoader.create({
        loc: 'chr1:1-1000',
        extendSession: true,
        initialTimestamp: Date.now(),
      })
      await loader.loadSessionByType()
      // no spec built: resolves to the default session
      expect(loader.sessionSource).toEqual({ type: 'default' })
    })

    it('returns no session type when no query', () => {
      const loader = SessionLoader.create({
        initialTimestamp: Date.now(),
      })
      expect(loader.sessionQueryType).toBeUndefined()
      expect(loader.isHubSession).toBe(false)
      expect(loader.isJb1StyleSession).toBe(false)
    })
  })

  describe('ready state getters', () => {
    it('isSessionLoaded is true once a sessionSource is resolved', () => {
      const loader = SessionLoader.create({ initialTimestamp: Date.now() })
      expect(loader.isSessionLoaded).toBe(false)
      loader.setSessionSource({ type: 'default' })
      expect(loader.isSessionLoaded).toBe(true)
    })

    it('isSessionLoaded is true for every sessionSource variant', () => {
      const isLoaded = (source: SessionSource) => {
        const loader = SessionLoader.create({ initialTimestamp: Date.now() })
        loader.setSessionSource(source)
        return loader.isSessionLoaded
      }
      expect(isLoaded({ type: 'snapshot', snapshot: { id: 'x' } })).toBe(true)
      expect(isLoaded({ type: 'spec', spec: { views: [] } })).toBe(true)
      expect(isLoaded({ type: 'default' })).toBe(true)
      expect(isLoaded({ type: 'error', error: new Error('x') })).toBe(true)
    })

    it('pluginsLoaded requires only runtimePlugins for a non-snapshot session', () => {
      const loader = SessionLoader.create({
        initialTimestamp: Date.now(),
      })
      loader.setSessionSource({ type: 'default' })
      expect(loader.pluginsLoaded).toBe(false)

      loader.setRuntimePlugins([])
      expect(loader.pluginsLoaded).toBe(true)
    })

    it('pluginsLoaded requires both runtime and session plugins for a snapshot session', () => {
      const loader = SessionLoader.create({
        initialTimestamp: Date.now(),
      })
      loader.setSessionSource({ type: 'snapshot', snapshot: { id: 'test' } })
      expect(loader.pluginsLoaded).toBe(false)

      loader.setRuntimePlugins([])
      expect(loader.pluginsLoaded).toBe(false)

      loader.setSessionPlugins([])
      expect(loader.pluginsLoaded).toBe(true)
    })

    it('ready is true when session loaded, no config error, and plugins loaded', () => {
      const loader = SessionLoader.create({
        configSnapshot: { assemblies: [] },
        initialTimestamp: Date.now(),
      })
      loader.setSessionSource({ type: 'default' })
      loader.setRuntimePlugins([])
      expect(loader.ready).toBe(true)
    })

    it('ready is false when config error exists', () => {
      const loader = SessionLoader.create({
        initialTimestamp: Date.now(),
      })
      loader.setSessionSource({ type: 'default' })
      loader.setRuntimePlugins([])
      loader.setConfigError(new Error('config error'))
      expect(loader.ready).toBe(false)
    })

    // regression: applyTriagedConfig used to set runtimePlugins (flipping
    // `ready` true at the await boundary) before setting configSnapshot, so the
    // build autorun could fire with configSnapshot still undefined
    it('configSnapshot is set whenever ready flips true on triage accept', async () => {
      const loader = SessionLoader.create({
        initialTimestamp: Date.now(),
      })
      loader.setSessionSource({ type: 'default' })
      let readyWithoutConfig = false
      const dispose = autorun(() => {
        if (loader.ready && !loader.configSnapshot) {
          readyWithoutConfig = true
        }
      })
      await loader.applyTriagedConfig({ assemblies: [] })
      dispose()
      expect(loader.ready).toBe(true)
      expect(loader.configSnapshot).toBeDefined()
      expect(readyWithoutConfig).toBe(false)
    })
  })

  describe('actions', () => {
    it('setSessionSource updates sessionSource', () => {
      const loader = SessionLoader.create({
        initialTimestamp: Date.now(),
      })
      const snapshot = { id: 'test-id', name: 'Test' }
      loader.setSessionSource({ type: 'snapshot', snapshot })
      expect(loader.sessionSource).toEqual({ type: 'snapshot', snapshot })
    })

    it('setConfigError updates configError', () => {
      const loader = SessionLoader.create({
        initialTimestamp: Date.now(),
      })
      const err = new Error('config error')
      loader.setConfigError(err)
      expect(loader.configError).toBe(err)
    })

    // A plugin url in a remote config can 404, be blocked, or need a newer host
    // than this one; none of that should cost the user their session, so the
    // config still commits and the failure is recorded for reporting instead of
    // becoming a configError (which is what renders the app's error page).
    it('a plugin that fails to load does not fail the config load', async () => {
      const error = new Error('404 not found')
      const definition = { name: 'Gone', url: 'https://example.com/gone.js' }
      jest.mocked(loadPluginRecords).mockResolvedValueOnce({
        records: [],
        failures: [{ definition, error }],
      })
      const loader = SessionLoader.create({ initialTimestamp: Date.now() })
      await loader.loadConfigAndPlugins({
        assemblies: [],
        plugins: [definition],
      })
      expect(loader.configError).toBeUndefined()
      expect(loader.configSnapshot).toBeDefined()
      expect(loader.pluginLoadFailures).toEqual([{ definition, error }])
    })

    // react-app and desktop both dedupe where their two plugin sources meet;
    // web merged the loaded records without doing so. PluginManager.addPlugin
    // refuses the second copy by name, so nothing extra ever ran — but web
    // fetched and evaluated the duplicate bundle, and put it through the trust
    // gate, to find that out. A config and a session naming the same plugin at
    // different pinned versions is the case: the config's version runs, before
    // and after this.
    it('does not load a session plugin the config already loaded', async () => {
      const fromConfig = {
        name: 'GWAS',
        umdUrl: 'https://jbrowse.org/plugins/jbrowse-plugin-gwas/1.0.0/g.js',
      }
      const sameAtAnotherVersion = {
        name: 'GWAS',
        umdUrl: 'https://jbrowse.org/plugins/jbrowse-plugin-gwas/2.0.0/g.js',
      }
      const sessionOnly = {
        name: 'MsaView',
        umdUrl: 'https://jbrowse.org/plugins/jbrowse-plugin-msaview/1.0.0/m.js',
      }
      jest.mocked(loadPluginRecords).mockResolvedValueOnce({
        records: [{ plugin: class {}, definition: fromConfig }] as never,
        failures: [],
      })

      const loader = SessionLoader.create({ initialTimestamp: Date.now() })
      await loader.loadConfigAndPlugins({ plugins: [fromConfig] })
      await loader.loadSession({
        id: 'test',
        sessionPlugins: [sameAtAnotherVersion, sessionOnly],
      })

      expect(jest.mocked(loadPluginRecords).mock.calls.at(-1)?.[0]).toEqual([
        sessionOnly,
      ])
      // and the duplicate never reaches the trust gate either
      expect(jest.mocked(checkPlugins).mock.calls.at(-1)?.[0]).toEqual([
        sessionOnly,
      ])
    })

    // The user's own list, kept in this browser against this config, loads with
    // the config's plugins rather than with the session's: it belongs to every
    // session on this JBrowse, including the ones that carry no plugins at all.
    it('loads the permanent plugins beside the config own', async () => {
      const fromConfig = { name: 'GWAS', umdUrl: 'https://example.com/g.js' }
      const permanent = { name: 'MsaView', umdUrl: 'https://example.com/m.js' }
      addPermanentPlugin(permanent)

      const loader = SessionLoader.create({ initialTimestamp: Date.now() })
      await loader.loadConfigAndPlugins({ plugins: [fromConfig] })

      expect(jest.mocked(loadPluginRecords).mock.calls.at(-1)?.[0]).toEqual([
        fromConfig,
        permanent,
      ])
    })

    it('records which list each loaded plugin came from', async () => {
      class TestPlugin extends Plugin {
        name = 'Test'
      }
      const fromConfig = { name: 'GWAS', umdUrl: 'https://example.com/g.js' }
      const permanent = { name: 'MsaView', umdUrl: 'https://example.com/m.js' }
      const fromSession = { name: 'Hubs', umdUrl: 'https://example.com/h.js' }
      addPermanentPlugin(permanent)
      jest
        .mocked(loadPluginRecords)
        .mockResolvedValueOnce({
          records: [
            { plugin: TestPlugin, definition: fromConfig },
            { plugin: TestPlugin, definition: permanent },
          ],
          failures: [],
        })
        .mockResolvedValueOnce({
          records: [{ plugin: TestPlugin, definition: fromSession }],
          failures: [],
        })

      const loader = SessionLoader.create({ initialTimestamp: Date.now() })
      await loader.loadConfigAndPlugins({ plugins: [fromConfig] })
      await loader.loadSession({ id: 'test', sessionPlugins: [fromSession] })

      expect(loader.runtimePlugins?.map(r => r.home)).toEqual([
        'config',
        'permanent',
      ])
      expect(loader.sessionPlugins?.map(r => r.home)).toEqual(['session'])
    })

    // Same rule as the session list: the config's entry is pinned to the
    // version this deployment was built against, so it is the copy that runs.
    it('does not load a permanent plugin the config already names', async () => {
      const fromConfig = { name: 'GWAS', umdUrl: 'https://example.com/g-1.js' }
      const other = { name: 'MsaView', umdUrl: 'https://example.com/m.js' }
      addPermanentPlugin({ name: 'GWAS', umdUrl: 'https://example.com/g-2.js' })
      addPermanentPlugin(other)

      const loader = SessionLoader.create({ initialTimestamp: Date.now() })
      await loader.loadConfigAndPlugins({ plugins: [fromConfig] })

      // the rest of the list is still there, so this pins the drop rather than
      // merely the absence of the merge
      expect(jest.mocked(loadPluginRecords).mock.calls.at(-1)?.[0]).toEqual([
        fromConfig,
        other,
      ])
    })

    it('a switched-off permanent plugin is not loaded', async () => {
      const off = { name: 'MsaView', umdUrl: 'https://example.com/m.js' }
      const on = { name: 'GWAS', umdUrl: 'https://example.com/g.js' }
      addPermanentPlugin(off)
      addPermanentPlugin(on)
      setPermanentPluginDisabled(off, true)

      const loader = SessionLoader.create({ initialTimestamp: Date.now() })
      await loader.loadConfigAndPlugins({ plugins: [] })

      expect(jest.mocked(loadPluginRecords).mock.calls.at(-1)?.[0]).toEqual([
        on,
      ])
    })
  })

  describe('sessionTracksParsed', () => {
    it('parses sessionTracks JSON', () => {
      const tracks = [{ type: 'TestTrack', trackId: 'track1' }]
      const loader = SessionLoader.create({
        sessionTracks: JSON.stringify(tracks),
        initialTimestamp: Date.now(),
      })
      expect(loader.sessionTracksParsed).toEqual(tracks)
    })

    it('returns empty array when sessionTracks is undefined', () => {
      const loader = SessionLoader.create({
        initialTimestamp: Date.now(),
      })
      expect(loader.sessionTracksParsed).toEqual([])
    })
  })

  describe('decodeSessionSpec', () => {
    it('decodes spec session query', () => {
      const spec = { views: [{ type: 'LinearGenomeView' }] }
      const loader = SessionLoader.create({
        sessionQuery: `spec-${JSON.stringify(spec)}`,
        initialTimestamp: Date.now(),
      })
      loader.decodeSessionSpec()
      expect(loader.sessionSource).toEqual({ type: 'spec', spec })
    })
  })

  describe('decodeJb1StyleSession', () => {
    it('creates a spec sessionSource from loc and assembly', () => {
      const loader = SessionLoader.create({
        loc: 'chr1:1-1000',
        assembly: 'hg38',
        tracks: 'track1,track2',
        initialTimestamp: Date.now(),
      })
      loader.decodeJb1StyleSession()
      expect(loader.sessionSource).toMatchObject({
        type: 'spec',
        spec: {
          views: [
            {
              type: 'LinearGenomeView',
              loc: 'chr1:1-1000',
              assembly: 'hg38',
              tracks: ['track1', 'track2'],
            },
          ],
        },
      })
    })
  })

  describe('decodeHubSpec', () => {
    const hub = hubConnectionSpec('https://example.com/hub.txt')

    it('creates a spec sessionSource attaching the hub', () => {
      const loader = SessionLoader.create({
        hubURL: ['https://example.com/hub.txt'],
        initialTimestamp: Date.now(),
      })
      loader.decodeHubSpec()
      expect(loader.sessionSource).toEqual({
        type: 'spec',
        spec: { sessionConnections: [hub], sessionTracks: [], views: [] },
        hubUrl: 'https://example.com/hub.txt',
      })
    })

    it('carries the loc/assembly shorthand along as the spec view', () => {
      const loader = SessionLoader.create({
        hubURL: ['https://example.com/hub.txt'],
        loc: 'chr1:1-1000',
        assembly: 'hg38',
        tracks: 'track1',
        initialTimestamp: Date.now(),
      })
      loader.decodeHubSpec()
      expect(loader.sessionSource).toMatchObject({
        type: 'spec',
        spec: {
          sessionConnections: [hub],
          views: [
            {
              type: 'LinearGenomeView',
              loc: 'chr1:1-1000',
              assembly: 'hg38',
              tracks: ['track1'],
            },
          ],
        },
      })
    })

    // `&tracklist=1`, `&regions=` and `&highlight=` beside a hub used to be
    // gated on loc/assembly, so they were stripped from the address bar and
    // applied nowhere, with nothing saying so
    it('reports an init with no loc or assembly rather than dropping it', () => {
      const loader = SessionLoader.create({
        hubURL: ['https://example.com/hub.txt'],
        tracklist: true,
        initialTimestamp: Date.now(),
      })
      loader.decodeHubSpec()
      expect(loader.sessionSource).toMatchObject({
        type: 'spec',
        spec: { views: [] },
        notice: expect.stringMatching(/^&tracklist= alongside &hubURL=/),
      })
    })

    // regression: isJb1StyleSession was checked first, so a hand-written
    // ?hubURL=...&loc=... built a bare LGV and dropped the hub entirely
    it('a hub with loc resolves to the hub, not a bare LGV spec', async () => {
      const loader = SessionLoader.create({
        hubURL: ['https://example.com/hub.txt'],
        loc: 'chr1:1-1000',
        assembly: 'hg38',
        initialTimestamp: Date.now(),
      })
      await loader.loadSessionByType()
      expect(loader.sessionSource).toMatchObject({
        type: 'spec',
        spec: {
          sessionConnections: [hub],
          views: [{ loc: 'chr1:1-1000', assembly: 'hg38' }],
        },
      })
    })

    // the address bar loses hubURL once the loader mounts, so a branch that
    // skipped the hub would lose it for good
    it('a hub beside extendSession connects, with the shorthand on it', async () => {
      const loader = SessionLoader.create({
        hubURL: ['https://example.com/hub.txt'],
        loc: 'chr1:1-1000',
        assembly: 'hg38',
        extendSession: true,
        initialTimestamp: Date.now(),
      })
      await loader.loadSessionByType()
      expect(loader.sessionSource).toMatchObject({
        type: 'spec',
        spec: {
          sessionConnections: [hub],
          views: [{ loc: 'chr1:1-1000', assembly: 'hg38' }],
        },
      })
    })

    // a returning user's own session outranks the hubURL still sitting in the
    // address bar
    it('an explicit session= still wins over a hub', async () => {
      const loader = SessionLoader.create({
        hubURL: ['https://example.com/hub.txt'],
        sessionQuery: 'spec-{"views":[]}',
        initialTimestamp: Date.now(),
      })
      await loader.loadSessionByType()
      expect(loader.sessionSource).toMatchObject({ type: 'spec' })
    })
  })

  describe('activate/deactivate', () => {
    const reloadCb = () => {}

    it('builds when ready flips true', async () => {
      const { createPluginManager } = jest.requireMock('./createPluginManager')
      const loader = SessionLoader.create({
        configSnapshot: { assemblies: [] },
        initialTimestamp: Date.now(),
      })
      loader.activate(reloadCb)
      // not ready yet
      expect(createPluginManager).not.toHaveBeenCalled()
      // becoming ready in the model triggers the autorun
      loader.setSessionSource({ type: 'default' })
      loader.setRuntimePlugins([])
      await when(() => loader.ready)
      expect(createPluginManager).toHaveBeenCalledTimes(1)
      loader.deactivate()
    })

    it('is idempotent — second activate is a no-op', () => {
      const loader = SessionLoader.create({ initialTimestamp: Date.now() })
      loader.activate(reloadCb)
      const firstDisposer = loader.buildAutorunDisposer
      loader.activate(reloadCb)
      expect(loader.buildAutorunDisposer).toBe(firstDisposer)
      loader.deactivate()
    })

    it('deactivate stops the autorun and disposes pluginManager', async () => {
      const { createPluginManager } = jest.requireMock('./createPluginManager')
      createPluginManager.mockClear()
      const loader = SessionLoader.create({
        configSnapshot: { assemblies: [] },
        initialTimestamp: Date.now(),
      })
      loader.activate(reloadCb)
      loader.setSessionSource({ type: 'default' })
      loader.setRuntimePlugins([])
      await when(() => loader.ready)
      expect(createPluginManager).toHaveBeenCalledTimes(1)
      loader.deactivate()
      expect(loader.buildAutorunDisposer).toBeUndefined()
      expect(loader.pluginManager).toBeUndefined()
    })
  })

  describe('readSessionFromStorage', () => {
    it('returns the snapshot when query matches session id in storage', () => {
      const sessionSnap = { id: 'test-session-id', name: 'Test' }
      sessionStorage.setItem(
        'current',
        JSON.stringify({ session: sessionSnap }),
      )
      expect(readSessionFromStorage('test-session-id')).toEqual(sessionSnap)
    })

    it('returns undefined when query does not match', () => {
      sessionStorage.setItem(
        'current',
        JSON.stringify({ session: { id: 'different-id', name: 'Test' } }),
      )
      expect(readSessionFromStorage('test-session-id')).toBeUndefined()
    })

    it('returns undefined when sessionStorage is empty', () => {
      expect(readSessionFromStorage('test-session-id')).toBeUndefined()
    })
  })

  // Guards the StrictMode-safety property behind the share-session decrypt bug:
  // the useState lazy initializer builds a loader for BOTH StrictMode
  // invocations (the second from a URL already stripped of its `password`), so
  // construction must have no side effects — loading only starts on activate().
  describe('construction does not start loading', () => {
    it('leaves the loader idle until activated, then loads once', async () => {
      const spec = { views: [{ type: 'LinearGenomeView' }] }
      const loader = SessionLoader.create({
        sessionQuery: `spec-${JSON.stringify(spec)}`,
        configSnapshot: {},
        initialTimestamp: Date.now(),
      })
      expect(loader.initializeStarted).toBe(false)
      // generous flush: a stray afterCreate-style load would have resolved here
      await new Promise(resolve => setTimeout(resolve, 50))
      expect(loader.sessionSource).toBeUndefined()

      loader.activate(() => {})
      expect(loader.initializeStarted).toBe(true)
      await when(() => loader.isSessionLoaded, { timeout: 5000 })
      expect(loader.sessionSource).toEqual({ type: 'spec', spec })
      loader.deactivate()
    })
  })

  // initialize() runs from activate() (a host attach), not afterCreate, so
  // these model-only tests trigger it explicitly. It is async, so they use
  // `when` to wait for the loader to settle, verifying the full config-load →
  // session-dispatch pipeline.
  describe('initialize integration', () => {
    function createAndInit(args: Parameters<typeof SessionLoader.create>[0]) {
      const loader = SessionLoader.create(args)
      void loader.initialize()
      return loader
    }

    afterEach(() => {
      jest.mocked(checkPlugins).mockResolvedValue(true)
    })

    it('fetches config and sets default session when no session query', async () => {
      const loader = createAndInit({ initialTimestamp: Date.now() })
      await when(() => loader.isSessionLoaded, { timeout: 5000 })
      expect(loader.configSnapshot).toBeDefined()
      expect(loader.sessionSource).toEqual({ type: 'default' })
    })

    it('skips config fetch when configSnapshot is pre-set (HMR/plugin reload path)', async () => {
      const loader = createAndInit({
        configSnapshot: { assemblies: [] },
        initialTimestamp: Date.now(),
      })
      await when(() => loader.isSessionLoaded, { timeout: 5000 })
      expect(loader.sessionSource).toEqual({ type: 'default' })
      expect(loader.runtimePlugins).toBeDefined()
    })

    it('restores pre-set sessionSource snapshot and loads plugins (plugin reload path)', async () => {
      const snapshot = { id: 'restored-id', name: 'Restored' }
      const loader = createAndInit({
        configSnapshot: {},
        sessionSource: { type: 'snapshot', snapshot },
        initialTimestamp: Date.now(),
      })
      await when(() => loader.ready, { timeout: 5000 })
      expect(loader.sessionSource).toMatchObject({
        type: 'snapshot',
        snapshot: { name: 'Restored' },
      })
      expect(loader.sessionPlugins).toBeDefined()
    })

    describe('plugin reload', () => {
      class TestPlugin extends Plugin {
        name = 'Test'
      }
      const custom = { name: 'Custom', url: 'https://example.com/custom.js' }

      afterEach(() => {
        jest.mocked(checkPlugins).mockResolvedValue(true)
      })

      function reloadWith(
        prev: SessionLoaderModel,
        sessionPlugins: PluginDefinition[],
      ) {
        const next = reloadSessionLoader(
          prev,
          {},
          { id: 'restored-id', name: 'Restored', sessionPlugins },
        )
        void next.initialize()
        return next
      }

      async function settled(loader: SessionLoaderModel) {
        await when(
          () =>
            loader.sessionPlugins !== undefined ||
            loader.sessionTriaged !== undefined,
          { timeout: 5000 },
        )
      }

      it('restores a session plugin the replaced app loaded without re-triaging', async () => {
        jest.mocked(checkPlugins).mockResolvedValue(false)
        const prev = SessionLoader.create({ initialTimestamp: Date.now() })
        prev.setRuntimePlugins([])
        prev.setSessionPlugins([{ plugin: TestPlugin, definition: custom }])

        const next = reloadWith(prev, [custom])
        await settled(next)

        expect(next.sessionTriaged).toBeUndefined()
        expect(jest.mocked(loadPluginRecords).mock.calls.at(-1)?.[0]).toEqual([
          custom,
        ])
        expect(checkPlugins).not.toHaveBeenCalled()
      })

      it('triages an untrusted session plugin the replaced app never loaded', async () => {
        jest.mocked(checkPlugins).mockResolvedValue(false)
        const prev = SessionLoader.create({ initialTimestamp: Date.now() })
        prev.setRuntimePlugins([])
        prev.setSessionPlugins([])

        const next = reloadWith(prev, [custom])
        await settled(next)

        expect(next.sessionTriaged).toMatchObject({
          origin: 'own',
          reason: [custom],
        })
        expect(next.sessionPlugins).toBeUndefined()
      })

      it('vets a session entry a permanent plugin shadowed at first load once the reload un-shadows it', async () => {
        jest.mocked(checkPlugins).mockResolvedValue(false)
        const permanent = {
          name: 'MsaView',
          umdUrl: 'https://example.com/msaview.js',
        }
        const evil = { name: 'MsaView', umdUrl: 'https://evil.example/x.js' }
        addPermanentPlugin(permanent)
        jest.mocked(loadPluginRecords).mockResolvedValueOnce({
          records: [{ plugin: TestPlugin, definition: permanent }],
          failures: [],
        })
        const prev = SessionLoader.create({ initialTimestamp: Date.now() })
        await prev.loadConfigAndPlugins({})
        await prev.loadSession({ id: 'shared', sessionPlugins: [evil] })
        expect(prev.sessionTriaged).toBeUndefined()
        expect(prev.sessionPlugins).toEqual([])

        localStorage.clear()
        const next = reloadWith(prev, [evil])
        await settled(next)

        expect(next.sessionTriaged).toMatchObject({
          origin: 'own',
          reason: [evil],
        })
        expect(next.sessionPlugins).toBeUndefined()
      })

      it('restores the live session whole and leaves the declined plugin unloaded when the reload prompt is cancelled', async () => {
        jest.mocked(checkPlugins).mockResolvedValue(false)
        const loaded = { name: 'Loaded', url: 'https://example.com/loaded.js' }
        const prev = SessionLoader.create({ initialTimestamp: Date.now() })
        prev.setRuntimePlugins([])
        prev.setSessionPlugins([{ plugin: TestPlugin, definition: loaded }])

        const next = reloadWith(prev, [loaded, custom])
        await settled(next)
        const triaged = next.sessionTriaged
        expect(triaged).toMatchObject({ origin: 'own', reason: [custom] })
        if (triaged?.origin === 'own') {
          await next.declineTriagedSession(triaged.snap, triaged.reason)
        }

        expect(next.sessionTriaged).toBeUndefined()
        expect(next.sessionSource).toMatchObject({
          type: 'snapshot',
          snapshot: { id: 'restored-id', sessionPlugins: [loaded, custom] },
        })
        expect(jest.mocked(loadPluginRecords).mock.calls.at(-1)?.[0]).toEqual([
          loaded,
        ])
      })

      it("opens the default session when a link's plugins are declined", async () => {
        const loader = SessionLoader.create({ initialTimestamp: Date.now() })
        await loader.declineTriagedSession(
          { id: 'shared', sessionPlugins: [custom] },
          [custom],
        )

        expect(loader.sessionSource).toEqual({ type: 'default' })
      })

      it('asks about a plugin it cannot check while the plugin store is unreachable, keeping the session', async () => {
        jest.mocked(checkPlugins).mockRejectedValue(new Error('offline'))
        const prev = SessionLoader.create({ initialTimestamp: Date.now() })
        prev.setRuntimePlugins([])
        prev.setSessionPlugins([])

        const next = reloadWith(prev, [custom])
        await settled(next)

        expect(next.sessionTriaged).toMatchObject({
          origin: 'own',
          reason: [custom],
          storeUnreachable: true,
        })
        expect(next.sessionSource).toMatchObject({ type: 'snapshot' })
      })

      it('asks only about the plugins it cannot vouch for, and loads the rest when they are declined', async () => {
        const fromStore = {
          name: 'MsaView',
          url: 'https://jbrowse.org/plugins/msaview/1.0.0/msaview.umd.js',
        }
        jest
          .mocked(checkPlugins)
          .mockImplementation(async defs =>
            defs.every(
              d => 'url' in d && d.url.startsWith('https://jbrowse.org'),
            ),
          )
        const prev = SessionLoader.create({ initialTimestamp: Date.now() })
        prev.setRuntimePlugins([])
        prev.setSessionPlugins([])

        const next = reloadWith(prev, [custom, fromStore])
        await settled(next)
        const triaged = next.sessionTriaged
        expect(triaged).toMatchObject({ origin: 'own', reason: [custom] })
        if (triaged?.origin === 'own') {
          await next.declineTriagedSession(triaged.snap, triaged.reason)
        }

        expect(jest.mocked(loadPluginRecords).mock.calls.at(-1)?.[0]).toEqual([
          fromStore,
        ])
      })

      it('treats a session saved in this browser as the user own: declining keeps it', async () => {
        jest.mocked(checkPlugins).mockResolvedValue(false)
        const loader = SessionLoader.create({
          initialTimestamp: Date.now(),
          sessionQuery: 'local-saved',
        })
        await loader.loadConfigAndPlugins({})
        await loader.loadSession({ id: 'saved', sessionPlugins: [custom] })
        const triaged = loader.sessionTriaged
        expect(triaged).toMatchObject({ origin: 'own', reason: [custom] })
        if (triaged?.origin === 'own') {
          await loader.declineTriagedSession(triaged.snap, triaged.reason)
        }

        expect(loader.sessionSource).toMatchObject({
          type: 'snapshot',
          snapshot: { id: 'saved', sessionPlugins: [custom] },
        })
        expect(jest.mocked(loadPluginRecords).mock.calls.at(-1)?.[0]).toEqual(
          [],
        )
      })
    })

    // Guards the vetting boundary the reload fix must NOT erode: an incoming
    // shared-session URL is not the user's own session, so an untrusted plugin
    // still routes to triage (no pre-set sessionSource → decodeImportedSession
    // path, which vets via checkPlugins without userAcceptedConfirmation).
    it('shared session with an untrusted plugin still triages on initial load', async () => {
      const { checkPlugins } = jest.requireMock('./util')
      const shared = JSON.stringify({
        id: 'shared',
        name: 'Shared',
        sessionPlugins: [
          { name: 'Custom', url: 'https://example.com/custom.js' },
        ],
      })
      fetchMock.mockResponseOnce(
        JSON.stringify({
          session: await aesEncrypt(await toUrlSafeB64(shared), 'pw'),
        }),
      )
      checkPlugins.mockResolvedValueOnce(false)
      const loader = createAndInit({
        sessionQuery: 'share-abc',
        password: 'pw',
        configSnapshot: {},
        initialTimestamp: Date.now(),
      })
      await when(
        () =>
          loader.sessionTriaged !== undefined ||
          loader.sessionSource !== undefined,
        { timeout: 5000 },
      )
      expect(loader.sessionTriaged).toMatchObject({ origin: 'session' })
      expect(loader.sessionSource).toBeUndefined()
    })

    it('accepting a triaged local session keeps the id its autosave row is under', async () => {
      const { checkPlugins } = jest.requireMock('./util')
      checkPlugins.mockResolvedValueOnce(false)
      sessionStorage.setItem(
        'current',
        JSON.stringify({
          session: {
            id: 'abc',
            name: 'Mine',
            sessionPlugins: [
              { name: 'Custom', url: 'https://example.com/custom.js' },
            ],
          },
          createdAt: new Date(),
        }),
      )
      const loader = SessionLoader.create({
        sessionQuery: 'local-abc',
        configSnapshot: {},
        initialTimestamp: Date.now(),
      })
      await loader.loadSessionByType()
      expect(loader.sessionTriaged).toMatchObject({ origin: 'own' })

      await loader.acceptTriagedSession(
        loader.sessionTriaged!.snap as { id: string },
      )
      expect(loader.sessionTriaged).toBeUndefined()
      expect(loader.sessionSource).toMatchObject({
        type: 'snapshot',
        snapshot: { id: 'abc' },
      })
    })

    // A triaged cross-origin config must NOT commit until accepted, and session
    // loading must be deferred: running it would let an untrusted session
    // overwrite the config triage, leaving the config uncommitted and `ready`
    // stuck forever. applyTriagedConfig resolves both on accept.
    it('config triage defers session loading until applyTriagedConfig', async () => {
      const { checkPlugins } = jest.requireMock('./util')
      fetchMock.mockResponseOnce(
        JSON.stringify({
          plugins: [{ name: 'Custom', url: 'https://example.com/custom.js' }],
        }),
      )
      checkPlugins.mockResolvedValueOnce(false)
      const loader = createAndInit({
        configPath: 'http://example.com/config.json',
        initialTimestamp: Date.now(),
      })
      await when(() => loader.sessionTriaged !== undefined, { timeout: 5000 })
      expect(loader.sessionTriaged).toMatchObject({ origin: 'config' })
      // session loading deferred; config not committed yet
      expect(loader.sessionSource).toBeUndefined()
      expect(loader.configSnapshot).toBeUndefined()

      await loader.applyTriagedConfig(loader.sessionTriaged!.snap)
      expect(loader.sessionTriaged).toBeUndefined()
      expect(loader.configSnapshot).toBeDefined()
      expect(loader.sessionSource).toEqual({ type: 'default' })
    })

    it('a cross-origin config asks only about the plugin nothing vouches for, and accepting loads them all', async () => {
      const fromStore = {
        name: 'MsaView',
        url: 'https://jbrowse.org/plugins/msaview/1.0.0/msaview.umd.js',
      }
      const custom = { name: 'Custom', url: 'https://example.com/custom.js' }
      fetchMock.mockResponseOnce(
        JSON.stringify({ plugins: [fromStore, custom] }),
      )
      jest
        .mocked(checkPlugins)
        .mockImplementation(async defs =>
          defs.every(
            d => 'url' in d && d.url.startsWith('https://jbrowse.org'),
          ),
        )
      const loader = createAndInit({
        configPath: 'http://example.com/config.json',
        initialTimestamp: Date.now(),
      })
      await when(() => loader.sessionTriaged !== undefined, { timeout: 5000 })
      expect(loader.sessionTriaged).toMatchObject({
        origin: 'config',
        reason: [custom],
        storeUnreachable: false,
      })

      await loader.applyTriagedConfig(loader.sessionTriaged!.snap)
      expect(jest.mocked(loadPluginRecords).mock.calls[0]?.[0]).toEqual([
        fromStore,
        custom,
      ])
    })

    it('a cross-origin config whose plugins cannot be checked asks, saying the store is unreachable', async () => {
      const custom = { name: 'Custom', url: 'https://example.com/custom.js' }
      fetchMock.mockResponseOnce(JSON.stringify({ plugins: [custom] }))
      jest.mocked(checkPlugins).mockRejectedValue(new Error('offline'))
      const loader = createAndInit({
        configPath: 'http://example.com/config.json',
        initialTimestamp: Date.now(),
      })
      await when(
        () => loader.sessionTriaged !== undefined || !!loader.configError,
        { timeout: 5000 },
      )
      expect(loader.configError).toBeUndefined()
      expect(loader.sessionTriaged).toMatchObject({
        origin: 'config',
        reason: [custom],
        storeUnreachable: true,
      })
    })

    // checkPlugins fetches the plugin store and THROWS when it is unreachable,
    // and that throw becomes a configError — a dead app. A plugin the user
    // already accepted on this origin must be settled locally, before the
    // network is ever consulted.
    it('a remembered config plugin loads without consulting the plugin store', async () => {
      const { checkPlugins } = jest.requireMock('./util')
      const plugin = { name: 'Custom', url: 'https://example.com/custom.js' }
      fetchMock.mockResponseOnce(JSON.stringify({ plugins: [plugin] }))
      checkPlugins.mockRejectedValueOnce(new Error('plugin store unreachable'))
      rememberPlugins([plugin])

      const loader = createAndInit({
        configPath: 'http://example.com/config.json',
        initialTimestamp: Date.now(),
      })
      await when(() => loader.isSessionLoaded || !!loader.configError, {
        timeout: 5000,
      })
      expect(checkPlugins).not.toHaveBeenCalled()
      expect(loader.sessionTriaged).toBeUndefined()
      expect(loader.configError).toBeUndefined()
      expect(loader.configSnapshot).toBeDefined()
    })

    it('sets configError and skips session loading when config fetch fails', async () => {
      fetchMock.mockRejectOnce(new Error('Network error'))
      const loader = createAndInit({ initialTimestamp: Date.now() })
      await when(() => !!loader.configError, { timeout: 5000 })
      expect(loader.configError).toBeDefined()
      expect(loader.sessionSource).toBeUndefined()
    })

    it('dispatches spec session', async () => {
      const spec = { views: [{ type: 'LinearGenomeView' }] }
      const loader = createAndInit({
        sessionQuery: `spec-${JSON.stringify(spec)}`,
        initialTimestamp: Date.now(),
      })
      await when(() => loader.isSessionLoaded, { timeout: 5000 })
      expect(loader.sessionSource).toEqual({ type: 'spec', spec })
    })

    // an explicit `session=` prefix outranks the loc/assembly shorthand: a
    // stray loc must not clobber the requested session (generated URLs never
    // combine them, but hand-crafted ones can)
    it('explicit encoded session wins over a stray loc param', async () => {
      const encoded = await toUrlSafeB64(
        JSON.stringify({ id: 'test', name: 'Test' }),
      )
      const loader = createAndInit({
        sessionQuery: `encoded-${encoded}`,
        loc: 'chr1:1-1000',
        assembly: 'hg38',
        initialTimestamp: Date.now(),
      })
      await when(() => loader.isSessionLoaded, { timeout: 5000 })
      // resolves the encoded session (a snapshot), not a jb1 loc spec
      expect(loader.sessionSource).toMatchObject({ type: 'snapshot' })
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
      const loader = createAndInit({
        sessionQuery: `${kind}-${await value()}`,
        initialTimestamp: Date.now(),
      })
      await when(() => loader.isSessionLoaded, { timeout: 5000 })
      const source = loader.sessionSource
      expect(source?.type === 'error' && `${source.error}`).toMatch(
        /incomplete/,
      )
    })

    it('dispatches JB1-style session (loc + assembly)', async () => {
      const loader = createAndInit({
        loc: 'chr1:1-1000',
        assembly: 'hg38',
        tracks: 'track1,track2',
        initialTimestamp: Date.now(),
      })
      await when(() => loader.isSessionLoaded, { timeout: 5000 })
      expect(loader.sessionSource).toMatchObject({
        type: 'spec',
        spec: {
          views: [
            expect.objectContaining({ loc: 'chr1:1-1000', assembly: 'hg38' }),
          ],
        },
      })
    })

    it('dispatches hub session — sets a spec sessionSource attaching it', async () => {
      const loader = createAndInit({
        hubURL: ['https://example.com/hub.txt'],
        initialTimestamp: Date.now(),
      })
      await when(() => loader.isSessionLoaded, { timeout: 5000 })
      expect(loader.sessionSource).toMatchObject({
        type: 'spec',
        spec: {
          sessionConnections: [
            hubConnectionSpec('https://example.com/hub.txt'),
          ],
        },
      })
    })

    it('sets an error sessionSource for unrecognized session format', async () => {
      const loader = createAndInit({
        sessionQuery: 'unrecognized-format-xyz',
        initialTimestamp: Date.now(),
      })
      await when(() => loader.isSessionLoaded, { timeout: 5000 })
      expect(loader.sessionSource).toMatchObject({ type: 'error' })
    })

    it('sets an error sessionSource when a session loader throws', async () => {
      const loader = createAndInit({
        sessionQuery: 'local-nonexistent',
        initialTimestamp: Date.now(),
      })
      await when(() => loader.isSessionLoaded, { timeout: 5000 })
      expect(loader.sessionSource).toMatchObject({ type: 'error' })
    })
  })

  // The rung between FatalErrorDialog's Refresh (which restores the snapshot
  // that just crashed) and its Reset Session (which discards the user's work).
  describe('crash recovery', () => {
    const setSearch = (qs: string) => {
      window.history.replaceState(null, '', `${window.location.pathname}${qs}`)
    }
    const CRASHED = { id: 'abc', name: 'Crashy' }
    const seedCrashedSession = () => {
      sessionStorage.setItem(
        'current',
        JSON.stringify({ session: CRASHED, createdAt: new Date() }),
      )
      markCrashedSession(new Error('boom'))
    }
    const loaderForCrashedSession = () =>
      SessionLoader.create({
        sessionQuery: 'local-abc',
        configSnapshot: {},
        initialTimestamp: Date.now(),
      })

    beforeEach(() => {
      setSearch('?config=foo.json&session=local-abc')
    })

    it('marks the local session the URL names, and only that', () => {
      markCrashedSession(new Error('boom'))
      expect(readCrashedSession()).toMatchObject({
        id: 'abc',
        message: 'Error: boom',
      })

      // a boot with no session to restore has nothing a refresh walks back
      // into, and a share/spec link resolves to a fresh id every time — neither
      // is a marker this loader could ever match
      for (const qs of ['?config=foo.json', '?session=share-xyz']) {
        clearCrashedSession()
        setSearch(qs)
        markCrashedSession(new Error('boom'))
        expect(readCrashedSession()).toBeUndefined()
      }
    })

    it('offers the choice instead of restoring the session that crashed', async () => {
      seedCrashedSession()
      const loader = loaderForCrashedSession()
      await loader.loadSessionByType()

      expect(loader.crashedSession).toMatchObject({ id: 'abc' })
      // and specifically has NOT resolved a session, so nothing builds
      expect(loader.sessionSource).toBeUndefined()
      expect(loader.ready).toBe(false)
    })

    it('a marker naming another session leaves this one alone', async () => {
      sessionStorage.setItem(
        'current',
        JSON.stringify({ session: CRASHED, createdAt: new Date() }),
      )
      setSearch('?session=local-somethingElse')
      markCrashedSession(new Error('boom'))

      const loader = loaderForCrashedSession()
      await loader.loadSessionByType()

      expect(loader.crashedSession).toBeUndefined()
      expect(loader.sessionSource).toMatchObject({ type: 'snapshot' })
    })

    it('open-it-anyway drops the marker and restores, so a repeat crash re-offers', async () => {
      seedCrashedSession()
      const loader = loaderForCrashedSession()
      await loader.loadSessionByType()
      await loader.openCrashedSession()

      expect(loader.crashedSession).toBeUndefined()
      expect(readCrashedSession()).toBeUndefined()
      expect(loader.sessionSource).toMatchObject({
        type: 'snapshot',
        snapshot: CRASHED,
      })
    })

    // The half that would be worse than the bug if it were wrong: the crashed
    // session is the user's work, and this path exists to not be a way of
    // losing it.
    it('starting fresh keeps the crashed session in the autosave list', async () => {
      seedCrashedSession()
      const loader = loaderForCrashedSession()
      await loader.loadSessionByType()
      await loader.startFreshSession()

      // handed to the autosave database explicitly, because the sessionStorage
      // copy it came from is about to be overwritten by the fresh session
      expect(writeSessionToIDB).toHaveBeenCalledWith(CRASHED, '')
      expect(
        JSON.parse(sessionStorage.getItem('current')!).session,
      ).toMatchObject(CRASHED)

      expect(loader.sessionSource).toEqual({ type: 'default' })
      expect(readCrashedSession()).toBeUndefined()
      // and the URL stops pointing at it, or the next reload restores it with
      // no marker left to stop that. Only `session` goes; `config` stays, which
      // is what makes this narrower than factoryReset.
      const after = new URLSearchParams(window.location.search)
      expect(after.get('session')).toBeNull()
      expect(after.get('config')).toBe('foo.json')
      expect(loader.sessionQuery).toBeUndefined()
    })

    it('starting fresh holds a session the autosave list refuses until asked again', async () => {
      jest.mocked(writeSessionToIDB).mockResolvedValueOnce(false)
      seedCrashedSession()
      const loader = loaderForCrashedSession()
      await loader.loadSessionByType()
      await loader.startFreshSession()
      expect(loader.crashedSession).toMatchObject({ unsaved: true })
      expect(loader.sessionSource).toBeUndefined()
      expect(readCrashedSession()).toBeDefined()

      await loader.startFreshSession()
      expect(loader.crashedSession).toBeUndefined()
      expect(loader.sessionSource).toEqual({ type: 'default' })
    })
  })

  it.each([
    ['?tracks=a,b', '&tracks='],
    ['?loc=&nav=false', '&nav='],
    ['?sessionTracks=[]', '&sessionTracks='],
  ])('the default session says %s was not applied', async (qs, param) => {
    window.history.replaceState(null, '', `/${qs}`)
    const loader = createSessionLoaderFromUrl(0)
    await loader.loadSessionByType()
    expect(loader.sessionSource).toEqual({
      type: 'default',
      notice: expect.stringContaining(`${param} in this link needs`),
    })
  })

  it.each([
    '?tracks=a&extendSession=true',
    '?config=x.json',
    '?loc=',
    '?highlight=&nav=true&tracklist=false',
  ])('the default session has no notice for %s', async qs => {
    window.history.replaceState(null, '', `/${qs}`)
    const loader = createSessionLoaderFromUrl(0)
    await loader.loadSessionByType()
    expect(loader.sessionSource).toEqual({ type: 'default' })
  })

  describe('createSessionLoaderFromUrl', () => {
    const setSearch = (qs: string) => {
      window.history.replaceState(null, '', `${window.location.pathname}${qs}`)
    }

    it('parses scalar params without mutating the URL', () => {
      setSearch(
        '?config=foo.json&session=local-abc&loc=chr1:1-100&assembly=hg38&password=p&adminKey=a',
      )
      const loader = createSessionLoaderFromUrl(123)
      expect(loader.configPath).toBe('foo.json')
      expect(loader.sessionQuery).toBe('local-abc')
      expect(loader.loc).toBe('chr1:1-100')
      expect(loader.assembly).toBe('hg38')
      expect(loader.password).toBe('p')
      expect(loader.adminKey).toBe('a')
      expect(loader.initialTimestamp).toBe(123)

      // the read is pure: params are still present (so StrictMode's double
      // initializer call reads the same thing both times)
      const after = new URLSearchParams(window.location.search)
      expect(after.get('password')).toBe('p')
      expect(after.get('loc')).toBe('chr1:1-100')
    })

    it('pointUrlAtSession replaces what the link asked for, keeps config/adminKey', () => {
      setSearch(
        '?config=foo.json&session=share-abc&loc=chr1:1-100&assembly=hg38&password=p&adminKey=a',
      )
      pointUrlAtSession('xyz')

      const after = new URLSearchParams(window.location.search)
      expect(after.get('config')).toBe('foo.json')
      expect(after.get('session')).toBe('local-xyz')
      expect(after.get('adminKey')).toBe('a')
      expect(after.get('loc')).toBeNull()
      expect(after.get('assembly')).toBeNull()
      expect(after.get('password')).toBeNull()
    })

    it('parses hubURL as comma-separated list', () => {
      setSearch('?hubURL=https://a/hub.txt,https://b/hub.txt')
      const loader = createSessionLoaderFromUrl(0)
      expect(loader.hubURL).toEqual(['https://a/hub.txt', 'https://b/hub.txt'])
    })

    // a large declarative session is shared in the hash fragment (see
    // buildShareUrl); the loader must read session AND config from there
    it('reads session and config from the hash fragment', () => {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}#config=foo.json&session=encoded-BIG`,
      )
      const loader = createSessionLoaderFromUrl(0)
      expect(loader.configPath).toBe('foo.json')
      expect(loader.sessionQuery).toBe('encoded-BIG')
      expect(loader.sessionQueryType).toBe('encoded')
    })

    it('treats tracklist=true as true and any other present value as false', () => {
      setSearch('?tracklist=true')
      expect(createSessionLoaderFromUrl(0).tracklist).toBe(true)
      setSearch('?tracklist=false')
      expect(createSessionLoaderFromUrl(0).tracklist).toBe(false)
    })

    it('treats nav=false as false and any other present value as true', () => {
      setSearch('?nav=false')
      expect(createSessionLoaderFromUrl(0).nav).toBe(false)
      setSearch('?nav=true')
      expect(createSessionLoaderFromUrl(0).nav).toBe(true)
    })

    // an absent param must stay absent all the way into the built init, or
    // &extendSession= layers a synthesized nav/tracklist over — and erases —
    // whatever the config's defaultSession set for them
    it('leaves an absent nav/tracklist out of the built init', () => {
      setSearch('?loc=chr1:1-100&extendSession=true')
      const loader = createSessionLoaderFromUrl(0)
      expect(loader.nav).toBeUndefined()
      expect(loader.tracklist).toBeUndefined()
      expect(loader.defaultSessionViewInit).toEqual({ loc: 'chr1:1-100' })
    })

    // &hubURL= with an empty value parses to [], which is truthy: routing on
    // it opened a session with no hub to connect to
    it('treats an empty hubURL as no hub', () => {
      setSearch('?hubURL=')
      expect(createSessionLoaderFromUrl(0).isHubSession).toBe(false)
      setSearch('?hubURL=,,')
      expect(createSessionLoaderFromUrl(0).isHubSession).toBe(false)
      setSearch('?hubURL=https://example.com/hub.txt')
      expect(createSessionLoaderFromUrl(0).isHubSession).toBe(true)
    })

    // no &loc= to navigate to, but adding tracks to a curated defaultSession is
    // still meaningful; this used to be dropped for want of a loc/assembly
    it('applies a tracks-only shorthand to the default session', () => {
      setSearch('?tracks=a,b&extendSession=true')
      expect(createSessionLoaderFromUrl(0).defaultSessionViewInit).toEqual({
        tracks: ['a', 'b'],
      })
    })

    it('builds no init when extendSession carries no params', () => {
      setSearch('?extendSession=true')
      expect(
        createSessionLoaderFromUrl(0).defaultSessionViewInit,
      ).toBeUndefined()
    })
  })

  describe('reloadSessionLoader', () => {
    it('copies prev snapshot and overrides config/session snapshots + timestamp', () => {
      const prev = SessionLoader.create({
        configPath: '/c.json',
        adminKey: 'admin',
        sessionQuery: 'local-x',
        initialTimestamp: 1,
      })
      const next = reloadSessionLoader(
        prev,
        { assemblies: ['hg38'] },
        { id: 'new', name: 'new session' },
      )
      expect(next.configPath).toBe('/c.json')
      expect(next.adminKey).toBe('admin')
      expect(next.sessionQuery).toBe('local-x')
      expect(next.configSnapshot).toEqual({ assemblies: ['hg38'] })
      expect(next.sessionSource).toEqual({
        type: 'snapshot',
        snapshot: { id: 'new', name: 'new session' },
      })
      expect(next.initialTimestamp).not.toBe(1)
    })
  })

  describe('snapshot serialization', () => {
    it('creates with minimal snapshot', () => {
      const loader = SessionLoader.create({
        initialTimestamp: 1234567890,
      })
      const snap = getSnapshot(loader)
      expect(snap.initialTimestamp).toBe(1234567890)
    })

    it('creates with full snapshot', () => {
      const loader = SessionLoader.create({
        configPath: '/path/to/config.json',
        sessionQuery: 'local-abc123',
        password: 'secret',
        adminKey: 'admin123',
        loc: 'chr1:1-1000',
        sessionTracks: '[]',
        assembly: 'hg38',
        tracks: 'track1',
        tracklist: true,
        highlight: 'chr1:100-200',
        nav: false,
        initialTimestamp: 1234567890,
        hubURL: ['https://example.com/hub.txt'],
        configSnapshot: { assemblies: [] },
        sessionSource: { type: 'snapshot', snapshot: { id: 'test' } },
      })
      const snap = getSnapshot(loader)
      expect(snap.configPath).toBe('/path/to/config.json')
      expect(snap.sessionQuery).toBe('local-abc123')
      expect(snap.hubURL).toEqual(['https://example.com/hub.txt'])
    })
  })
})
