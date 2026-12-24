// we use mainthread rpc so we mock the makeWorkerInstance to an empty file
import { resolveMenus } from '@jbrowse/app-core'
import PluginManager from '@jbrowse/core/PluginManager'
import { clickMenuItem } from '@jbrowse/display-test-utils'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { waitFor } from '@testing-library/react'

import corePlugins from '../corePlugins.ts'
import sessionModelFactory from '../sessionModel/index.ts'
import rootModelFactory from './rootModel.ts'

import type { LinearSyntenyViewModel } from '@jbrowse/plugin-linear-comparative-view'

jest.mock('../makeWorkerInstance', () => () => {})

function getRootModelWithPlugins() {
  const pluginManager = new PluginManager(corePlugins.map(P => new P()))
  pluginManager.createPluggableElements()
  pluginManager.configure()
  return {
    pluginManager,
    model: rootModelFactory({
      pluginManager,
      sessionModelFactory,
    }),
  }
}

function getRootModel() {
  return getRootModelWithPlugins().model
}
afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

const mainThreadConfig = {
  jbrowse: {
    configuration: {
      rpc: {
        defaultDriver: 'MainThreadRpcDriver',
      },
    },
  },
}

test('creates with defaults', () => {
  const root = getRootModel().create(mainThreadConfig)
  expect(root.session).toBeUndefined()
  root.setDefaultSession()
  expect(root.session).toBeTruthy()
  expect(root.jbrowse.assemblies.length).toBe(0)
  expect(getSnapshot(root.jbrowse.configuration)).toMatchSnapshot()
})

test('creates with a minimal session', () => {
  const root = getRootModel().create({
    ...mainThreadConfig,
    session: {
      name: 'testSession',
    },
  })
  expect(root.session).toBeTruthy()
})

// no localStorage setup: this used to seed a `localSaved-123` key and replace
// Storage.prototype.getItem outright, neither of which setSession reads — and
// the replacement was never restored, so every test after it in this file ran
// with a getItem that returned the same session snapshot for any key.
test('activates a session snapshot', () => {
  const session = { name: 'testSession' }
  const root = getRootModel().create(mainThreadConfig)
  expect(root.session).toBeUndefined()
  root.setSession(session)
  expect(root.session).toBeTruthy()
})

test('adds track and connection configs to an assembly', () => {
  const root = getRootModel().create({
    jbrowse: {
      ...mainThreadConfig.jbrowse,
      assemblies: [
        {
          name: 'assembly1',
          aliases: ['assemblyA'],
          sequence: {
            trackId: 'sequenceConfigId',
            type: 'ReferenceSequenceTrack',
            adapter: {
              type: 'FromConfigSequenceAdapter',
              adapterId: 'sequenceConfigAdapterId',
              features: [
                {
                  refName: 'ctgA',
                  uniqueId: 'firstId',
                  start: 0,
                  end: 10,
                  seq: 'cattgttgcg',
                },
              ],
            },
          },
        },
      ],
    },
  })
  expect(root.jbrowse.assemblies.length).toBe(1)
  expect(getSnapshot(root.jbrowse.assemblies[0]!)).toMatchSnapshot()
  const newTrackConf = root.jbrowse.addTrackConf({
    type: 'FeatureTrack',
    trackId: 'trackId0',
  })
  expect(newTrackConf).toMatchSnapshot()
  expect(root.jbrowse.tracks.length).toBe(1)
  const newConnectionConf = root.jbrowse.addConnectionConf({
    type: 'JBrowse1Connection',
    connectionId: 'connectionId0',
  })
  expect(getSnapshot(newConnectionConf)).toMatchSnapshot()
  expect(root.jbrowse.connections.length).toBe(1)
})

describe('getTrackById hydration', () => {
  function makeRoot() {
    const root = getRootModel().create({
      ...mainThreadConfig,
      jbrowse: {
        ...mainThreadConfig.jbrowse,
        tracks: [
          { type: 'FeatureTrack', trackId: 'frozenTrack1', name: 'first' },
          { type: 'FeatureTrack', trackId: 'frozenTrack2', name: 'second' },
        ],
      },
      session: { name: 'testSession' },
    })
    return root
  }

  test('returns the same MST instance across reads', () => {
    const session = makeRoot().session!
    const first = session.getTrackById('frozenTrack1')
    const second = session.getTrackById('frozenTrack1')
    expect(first).toBe(second)
    expect(first!.name).toBe('first')
  })

  test('yields a new instance after updateTrackConf replaces the frozen entry', () => {
    const root = makeRoot()
    const session = root.session!
    const before = session.getTrackById('frozenTrack1')
    root.jbrowse.updateTrackConf({
      type: 'FeatureTrack',
      trackId: 'frozenTrack1',
      name: 'renamed',
    })
    const after = session.getTrackById('frozenTrack1')
    expect(after).not.toBe(before)
    expect(after!.name).toBe('renamed')
  })

  test('unchanged entries keep identity when a sibling is edited', () => {
    const root = makeRoot()
    const session = root.session!
    const track2Before = session.getTrackById('frozenTrack2')
    root.jbrowse.updateTrackConf({
      type: 'FeatureTrack',
      trackId: 'frozenTrack1',
      name: 'renamed',
    })
    const track2After = session.getTrackById('frozenTrack2')
    expect(track2After).toBe(track2Before)
  })
})

describe('connection track persistence', () => {
  // hydrateConnection (below) replays connect() on a config with no
  // assemblyNames; connect() catches the resulting error and reports it via
  // session.notifyError, but also console.errors it along the way. The
  // rejection resolves asynchronously (after a dynamic import), possibly
  // after the test body returns, so the spy stays installed for the whole
  // describe block rather than a single test.
  let consoleError: jest.SpyInstance
  beforeAll(() => {
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterAll(() => {
    consoleError.mockRestore()
  })

  const assembly = {
    name: 'assembly1',
    sequence: {
      trackId: 'sequenceConfigId',
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        adapterId: 'sequenceConfigAdapterId',
        features: [
          {
            refName: 'ctgA',
            uniqueId: 'firstId',
            start: 0,
            end: 10,
            seq: 'cattgttgcg',
          },
        ],
      },
    },
  }

  // pass tracks in the connection's initialSnapshot so BaseConnectionModel's
  // afterAttach skips connect() — no network needed to simulate a live hub
  function makeRootWithConnection() {
    const root = getRootModel().create({
      ...mainThreadConfig,
      jbrowse: { ...mainThreadConfig.jbrowse, assemblies: [assembly] },
      session: { name: 'testSession' },
    })
    const session = root.session!
    const connConf = session.addConnectionConf({
      type: 'JBrowse1Connection',
      connectionId: 'conn1',
      name: 'Conn 1',
    })
    session.makeConnection(connConf, {
      tracks: [
        { type: 'FeatureTrack', trackId: 'connTrack1', name: 'Conn Track 1' },
      ],
    })
    return root
  }

  test('capturing an opened connection track persists it with provenance', () => {
    const session = makeRootWithConnection().session!
    session.captureConnectionTrack('connTrack1')
    expect(session.connectionTrackConfigs.connTrack1?.connectionId).toBe(
      'conn1',
    )
  })

  test('snapshot strips connection instances but keeps captured tracks', () => {
    const session = makeRootWithConnection().session!
    session.captureConnectionTrack('connTrack1')
    const snap: {
      connectionInstances?: unknown
      connectionTrackConfigs?: Record<string, unknown>
    } = JSON.parse(JSON.stringify(getSnapshot(session)))
    expect(snap.connectionInstances).toBeUndefined()
    expect(snap.connectionTrackConfigs?.connTrack1).toBeTruthy()
  })

  test('captured track resolves after reload without the connection', async () => {
    const session = makeRootWithConnection().session!
    session.captureConnectionTrack('connTrack1')
    const snap = JSON.parse(JSON.stringify(getSnapshot(session)))

    const { pluginManager, model } = getRootModelWithPlugins()
    const root2 = model.create({
      ...mainThreadConfig,
      jbrowse: { ...mainThreadConfig.jbrowse, assemblies: [assembly] },
    })
    await pluginManager.preloadSessionTypes(snap)
    root2.setSession(snap)
    const session2 = root2.session!
    expect(session2.connectionInstances.length).toBe(0)
    const resolved = session2.getTrackById('connTrack1')
    expect(resolved!.name).toBe('Conn Track 1')
  })

  test('an edit to a connection track is a delta over its captured copy', async () => {
    const session = makeRootWithConnection().session!
    session.captureConnectionTrack('connTrack1')
    session.updateTrackConfiguration({
      type: 'FeatureTrack',
      trackId: 'connTrack1',
      name: 'Edited Name',
    })
    expect(session.connectionTrackConfigs.connTrack1?.config.name).toBe(
      'Conn Track 1',
    )
    expect(session.trackConfigDeltas.connTrack1?.name).toBe('Edited Name')
    expect(session.getTrackById('connTrack1')!.name).toBe('Edited Name')
    expect(session.isTrackOverride('connTrack1')).toBe(true)

    const snap = JSON.parse(JSON.stringify(getSnapshot(session)))
    const { pluginManager, model } = getRootModelWithPlugins()
    const root2 = model.create({
      ...mainThreadConfig,
      jbrowse: { ...mainThreadConfig.jbrowse, assemblies: [assembly] },
    })
    await pluginManager.preloadSessionTypes(snap)
    root2.setSession(snap)
    expect(root2.session!.getTrackById('connTrack1')!.name).toBe('Edited Name')

    session.resetTrackConfiguration('connTrack1')
    expect(session.getTrackById('connTrack1')!.name).toBe('Conn Track 1')
  })

  test('an edit to a never-opened connection track keeps its copy, so deleting the dormant hub drops the edit', async () => {
    const session = makeRootWithConnection().session!
    session.updateTrackConfiguration({
      type: 'FeatureTrack',
      trackId: 'connTrack1',
      name: 'Edited Name',
    })
    expect(session.connectionTrackConfigs.connTrack1?.config.name).toBe(
      'Conn Track 1',
    )

    const snap = JSON.parse(JSON.stringify(getSnapshot(session)))
    const { pluginManager, model } = getRootModelWithPlugins()
    const root2 = model.create({
      ...mainThreadConfig,
      jbrowse: { ...mainThreadConfig.jbrowse, assemblies: [assembly] },
    })
    await pluginManager.preloadSessionTypes(snap)
    root2.setSession(snap)
    const session2 = root2.session!
    expect(session2.getTrackById('connTrack1')!.name).toBe('Edited Name')
    session2.deleteConnection(
      session2.connections.find(c => c.connectionId === 'conn1')!,
    )
    expect(session2.trackConfigDeltas.connTrack1).toBeUndefined()
    expect(session2.getTrackById('connTrack1')).toBeUndefined()
  })

  test('a config track wins over a connection track of the same id', () => {
    const root = makeRootWithConnection()
    root.jbrowse.addTrackConf({
      type: 'FeatureTrack',
      trackId: 'connTrack1',
      name: 'Config Track',
      assemblyNames: ['assembly1'],
      adapter: { type: 'FromConfigAdapter', features: [] },
    })
    const session = root.session!
    expect(session.getTrackById('connTrack1')!.name).toBe('Config Track')
    session.captureConnectionTrack('connTrack1')
    expect(session.connectionTrackConfigs.connTrack1).toBeUndefined()
  })

  test('pruning drops an unreferenced connection track config', () => {
    const session = makeRootWithConnection().session!
    session.captureConnectionTrack('connTrack1')
    expect(session.connectionTrackConfigs.connTrack1).toBeTruthy()
    session.pruneConnectionTrackConfig('connTrack1')
    expect(session.connectionTrackConfigs.connTrack1).toBeUndefined()
  })

  test('a user-made connection is not marked silent', () => {
    const session = makeRootWithConnection().session!
    const conn = session.connectionInstances.find(
      (c: { connectionId: string }) => c.connectionId === 'conn1',
    )
    expect(conn?.silent).toBe(false)
  })

  test('hydrateConnection is a no-op when already live', () => {
    const session = makeRootWithConnection().session!
    expect(session.connectionInstances.length).toBe(1)
    session.hydrateConnection('conn1')
    expect(session.connectionInstances.length).toBe(1)
  })

  test('hydrateConnection silently re-establishes a dormant connection', () => {
    const session = makeRootWithConnection().session!
    const conf = session.connections.find(
      (c: { connectionId: string }) => c.connectionId === 'conn1',
    )!
    session.breakConnection(conf)
    expect(session.connectionInstances.length).toBe(0)

    session.hydrateConnection('conn1')
    const conn = session.connectionInstances.find(
      (c: { connectionId: string }) => c.connectionId === 'conn1',
    )
    expect(conn?.silent).toBe(true)
  })
})

test('throws if session is invalid', () => {
  expect(() => {
    getRootModel().create({
      ...mainThreadConfig,
      session: {} as { name: string },
    })
  }).toThrow()
})

test('throws if session snapshot is invalid', () => {
  const root = getRootModel().create(mainThreadConfig)
  expect(() => {
    root.setSession({})
  }).toThrow()
})

test('adds menus', () => {
  const root = getRootModel().create(mainThreadConfig)
  expect(resolveMenus(root.menus())).toMatchSnapshot()
  root.appendMenu('Third Menu')
  root.insertMenu('Second Menu', -1)
  root.appendToMenu('Second Menu', {
    label: 'Second Menu Item',
    onClick: () => {},
  })
  root.insertInMenu(
    'Second Menu',
    {
      label: 'First Menu Item',
      onClick: () => {},
    },
    -1,
  )
  root.appendToSubMenu(['Second Menu', 'First Sub Menu'], {
    label: 'Second Sub Menu Item',
    onClick: () => {},
  })
  root.insertInSubMenu(
    ['Second Menu', 'First Sub Menu'],
    {
      label: 'First Sub Menu Item',
      onClick: () => {},
    },
    -1,
  )
  expect(resolveMenus(root.menus())).toMatchSnapshot()
})

// the autosave database is keyed by session id, so a session opened from a
// template that kept the template's id would autosave over the last one opened
describe('sessions opened from a config template get their own id', () => {
  const templateConfig = {
    jbrowse: {
      ...mainThreadConfig.jbrowse,
      defaultSession: { name: 'Template', id: 'templateId' },
      preConfiguredSessions: [{ name: 'Preset', id: 'presetId' }],
    },
  }

  test('defaultSession', () => {
    const root = getRootModel().create(templateConfig)
    root.setDefaultSession()
    const first = root.session!.id
    root.setDefaultSession()
    expect(first).not.toBe('templateId')
    expect(root.session!.id).not.toBe(first)
  })

  test('preConfiguredSessions', async () => {
    const root = getRootModel().create(templateConfig)
    root.setDefaultSession()
    const file = resolveMenus(root.menus()).find(m => m.label === 'File')!
    const preset = file.menuItems.find(
      i => 'label' in i && i.label === 'Pre-configured sessions',
    ) as { subMenu: { onClick: () => void }[] }
    preset.subMenu[0]!.onClick()
    await waitFor(() => {
      expect(root.session!.name).toBe('Preset')
    })
    expect(root.session!.id).not.toBe('presetId')
  })
})

test('File > New session opens a linear genome view on its import form', async () => {
  const root = getRootModel().create({
    jbrowse: {
      ...mainThreadConfig.jbrowse,
      assemblies: [
        {
          name: 'volvox',
          sequence: {
            type: 'ReferenceSequenceTrack',
            trackId: 'volvox_refseq',
            adapter: {
              type: 'FromConfigSequenceAdapter',
              features: [],
            },
          },
        },
      ],
    },
  })
  root.setDefaultSession()
  expect(root.session!.views).toHaveLength(0)
  const file = resolveMenus(root.menus()).find(m => m.label === 'File')!
  clickMenuItem(file.menuItems, 'New session')
  await waitFor(() => {
    expect(root.session!.views.map(v => v.type)).toEqual(['LinearGenomeView'])
  })
})

describe('a defaultSession laid out in the shape a session spec takes', () => {
  function openDefault(defaultSession: object) {
    const { pluginManager, model } = getRootModelWithPlugins()
    const root = model.create(
      { jbrowse: { ...mainThreadConfig.jbrowse, defaultSession } },
      { pluginManager },
    )
    root.setDefaultSession()
    const session = root.session!
    return {
      session,
      messages: session.snackbarMessages.map(m => m.message),
      cells: session.panels.map(panel =>
        panel.tabs.map(tab =>
          tab.viewIds.map(
            id => session.views.find(v => v.id === id)?.displayName,
          ),
        ),
      ),
    }
  }
  const view = (displayName: string) => ({
    type: 'LinearGenomeView',
    displayName,
  })

  test('opens its views in the panels it states', () => {
    const { session, cells, messages } = openDefault({
      name: 'demo',
      views: [view('a'), view('b'), { ...view('c'), id: 'c' }],
      layout: {
        direction: 'horizontal',
        children: [{ views: [1, 0], size: 70 }, { views: ['c'] }],
      },
    })
    expect(cells).toEqual([[['b', 'a']], [['c']]])
    expect(session.panels.map(p => p.size)).toEqual([0.7, 0.3])
    expect(messages).toEqual([])
  })

  test('counts a view this build cannot open, and seats the others', () => {
    const { cells, messages } = openDefault({
      name: 'demo',
      views: [{ type: 'NoSuchView' }, view('a'), view('b')],
      layout: {
        direction: 'horizontal',
        children: [{ views: [0, 1] }, { views: [2] }],
      },
    })
    expect(cells).toEqual([[['a']], [['b']]])
    expect(messages).toEqual([expect.stringContaining('NoSuchView')])
  })

  test('reports an index no view has, and opens the rest', () => {
    const { cells, messages } = openDefault({
      name: 'demo',
      views: [view('a'), view('b')],
      layout: {
        direction: 'horizontal',
        children: [{ views: [0] }, { views: [1, 5] }],
      },
    })
    expect(cells).toEqual([[['a']], [['b']]])
    expect(messages).toEqual([
      'Session layout references view index 5, but the session was given 2 view(s).',
    ])
  })

  test.each([
    [{}],
    [{ direction: 'row', children: [{ views: [0] }] }],
    [{ children: [null] }],
  ])('opens the session and says what is wrong with %j', layout => {
    const printed = jest.spyOn(console, 'error').mockImplementation(() => {})
    const { cells, messages } = openDefault({
      name: 'demo',
      views: [view('a')],
      layout,
    })
    expect(cells).toEqual([[['a']]])
    expect(messages).toEqual([expect.stringMatching(/^Session layout: /)])
    expect(printed).toHaveBeenCalledTimes(1)
    printed.mockRestore()
  })

  test('leaves the layout of a saved session as it was', () => {
    const { session } = openDefault({
      name: 'demo',
      views: [view('a'), view('b')],
      layout: {
        direction: 'horizontal',
        children: [{ views: [0] }, { views: [1] }],
      },
    })
    const saved = getSnapshot(session)!
    const reopened = openDefault(structuredClone(saved))
    expect(getSnapshot(reopened.session.layout)).toEqual(saved.layout)
  })
})

test('clearing the default session works whatever the open session is named', () => {
  const root = getRootModel().create(mainThreadConfig)
  root.setSession({ name: 'New session' })
  root.jbrowse.setDefaultSessionConf({ name: 'New session' })
  expect(root.jbrowse.defaultSession).toEqual({ name: 'New session' })
})

describe('upsertSessionMetadata', () => {
  const meta = (id: string, updatedAt: Date, configPath = '') => ({
    id,
    name: id,
    createdAt: new Date(0),
    updatedAt,
    configPath,
    favorite: false,
  })

  test('moves the rewritten row to the top without re-reading the store', () => {
    const root = getRootModel().create(mainThreadConfig)
    const older = meta('older', new Date(1000))
    const newer = meta('newer', new Date(2000))
    root.setSavedSessionMetadata([newer, older])

    root.upsertSessionMetadata(meta('older', new Date(3000)))

    expect(root.savedSessionMetadata?.map(m => m.id)).toEqual([
      'older',
      'newer',
    ])
    // replaced, not appended alongside the row it supersedes
    expect(root.savedSessionMetadata).toHaveLength(2)
  })

  test('adds a row the list has not seen yet', () => {
    const root = getRootModel().create(mainThreadConfig)
    root.setSavedSessionMetadata([meta('existing', new Date(1000))])

    root.upsertSessionMetadata(meta('fresh', new Date(2000)))

    expect(root.savedSessionMetadata?.map(m => m.id)).toEqual([
      'fresh',
      'existing',
    ])
  })

  test('ignores a row belonging to another config', () => {
    const root = getRootModel().create(mainThreadConfig)
    const existing = meta('existing', new Date(1000))
    root.setSavedSessionMetadata([existing])

    root.upsertSessionMetadata(meta('other', new Date(2000), 'other.json'))

    expect(root.savedSessionMetadata).toEqual([existing])
  })
})

describe('deleteSavedSession', () => {
  test('refuses to delete the open session rather than letting it come back', async () => {
    const root = getRootModel().create(mainThreadConfig)
    root.setSession({ name: 'testSession' })
    const session = root.session!

    // the autosave autorun rewrites the open session's rows every 400ms, so a
    // delete would only make it vanish until the next edit — and lose its
    // favorite flag, which lives in the row deleted
    await root.deleteSavedSession(session.id)

    expect(
      session.snackbarMessages.map((m: { message: string }) => m.message),
    ).toEqual(['Cannot delete the session that is currently open'])
  })
})

// that tab's next autosave would put the row back, star lost, or write its own
// name back over the rename
describe('a session open in another tab', () => {
  beforeEach(() => {
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: {
        request: () => new Promise(() => {}),
        query: async () => ({ held: [{ name: 'jbrowse-session:other' }] }),
      },
    })
  })
  afterEach(() => {
    // @ts-expect-error removing the stub
    delete navigator.locks
  })

  const OPEN_ELSEWHERE =
    'That session is open in another tab, so change it from that tab'
  const messages = (session: { snackbarMessages: { message: string }[] }) =>
    session.snackbarMessages.map(m => m.message)

  function setup() {
    const root = getRootModel().create(mainThreadConfig)
    root.setSession({ name: 'testSession' })
    return { root, session: root.session! }
  }

  test('is not deleted here', async () => {
    const { root, session } = setup()
    await root.deleteSavedSession('other')
    expect(messages(session)).toEqual([OPEN_ELSEWHERE])
  })

  test('is not renamed here', async () => {
    const { root, session } = setup()
    await root.renameSavedSession('other', 'new name')
    expect(messages(session)).toEqual([OPEN_ELSEWHERE])
  })
})

describe('deleteSavedSessions', () => {
  // a bulk delete is not aimed at any one row, so the open session is dropped
  // from the batch silently rather than reported on -- but it must still be
  // dropped, or the batch would delete it and lose its star
  test('skips the open session without a snackbar', async () => {
    const root = getRootModel().create(mainThreadConfig)
    root.setSession({ name: 'testSession' })
    const session = root.session!

    await expect(root.deleteSavedSessions([session.id])).resolves.toBe(0)

    expect(session.snackbarMessages).toHaveLength(0)
  })

  // deleting nothing must not open a transaction, so that a "delete old
  // sessions" run that matches nothing is genuinely a no-op
  test('does nothing when the batch is empty', async () => {
    const root = getRootModel().create(mainThreadConfig)
    root.setSession({ name: 'testSession' })

    await expect(root.deleteSavedSessions([])).resolves.toBe(0)
  })
})

// A shared session carries the drawer as the sender left it, including widgets
// a runtime plugin registered there (BLAT's UcscResultsWidget, left behind by
// every BLAT / in-silico PCR search, where a hub config loads BLAT) that the
// recipient's config never loads. `widgets` is a bare union with no
// dispatcher, so one entry web cannot build used to throw out of `cast` — past
// the filter that handles unloadable tracks — and cost the recipient the whole
// session, under a message telling them to ask for a Share link they had
// already been sent.
test('keeps a session whose drawer holds a widget this build has no plugin for', () => {
  const { pluginManager, model } = getRootModelWithPlugins()
  const root = model.create(mainThreadConfig, { pluginManager })
  root.setSession({
    name: 'from desktop',
    widgets: {
      ucscResults: {
        id: 'ucscResults',
        type: 'UcscResultsWidget',
        features: [],
      },
      hierarchicalTrackSelector: {
        id: 'hierarchicalTrackSelector',
        type: 'HierarchicalTrackSelectorWidget',
      },
    },
    activeWidgets: { ucscResults: 'ucscResults' },
  })
  const session = root.session!
  expect(session.name).toBe('from desktop')
  expect([...session.widgets.keys()]).toEqual(['hierarchicalTrackSelector'])
  expect([...session.activeWidgets.keys()]).toEqual([])
  // and the recipient is told which plugin they are missing
  expect(session.snackbarMessages.at(-1)?.message).toContain(
    'UcscResultsWidget',
  )
})

// A synteny view keeps its tracks under `levels[].tracks`, two containers below
// `session.views` — so a prune that read `view.tracks` and `view.views` found
// nothing to do, the union short-circuited on the registered VIEW name, and the
// unbuildable track went straight into `cast`. The whole session was lost on one
// of the two routes this module exists to keep open.
test('keeps a synteny session whose level holds a track this build cannot make', async () => {
  const { pluginManager, model } = getRootModelWithPlugins()
  const root = model.create(mainThreadConfig)
  const snapshot = {
    name: 'from a colleague',
    views: [
      {
        id: 'syn',
        type: 'LinearSyntenyView',
        views: [
          { id: 'row0', type: 'LinearGenomeView' },
          { id: 'row1', type: 'LinearGenomeView' },
        ],
        levels: [
          {
            id: 'level0',
            tracks: [{ id: 'imagined', type: 'ImaginarySyntenyTrack' }],
          },
        ],
      },
    ],
  }
  await pluginManager.preloadSessionTypes(snapshot)
  root.setSession(snapshot)
  const session = root.session!
  expect(session.views.map((v: { id: string }) => v.id)).toEqual(['syn'])
  const view = session.views[0] as LinearSyntenyViewModel
  expect(view.levels[0]!.tracks.length).toBe(0)
  expect(session.snackbarMessages.at(-1)?.message).toContain(
    'ImaginarySyntenyTrack',
  )
  // and the level, not the view, is the anchor it comes back to
  const snap = getSnapshot(session) as Record<string, unknown>
  expect(snap.heldForMissingPlugins).toEqual([
    {
      group: 'track',
      parent: 'level0',
      index: 0,
      snapshot: { id: 'imagined', type: 'ImaginarySyntenyTrack' },
    },
  ])
})
