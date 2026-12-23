import PluginManager from '@jbrowse/core/PluginManager'
import { assemblyConfigSchemaFactory } from '@jbrowse/core/assemblyManager'
import { ConfigurationSchema } from '@jbrowse/core/configuration'
import {
  AdapterType,
  TrackType,
  createBaseTrackConfig,
  ViewType,
} from '@jbrowse/core/pluggableElementTypes'
import RpcManager from '@jbrowse/core/rpc/RpcManager'
import { destroy, isAlive, types } from '@jbrowse/mobx-state-tree'

import { BaseRootModelFactory } from './BaseRootModel.ts'

import type {
  AbstractSessionModel,
  EditableJBrowseConfigModel,
} from '@jbrowse/core/util'
import type { IType, Instance } from '@jbrowse/mobx-state-tree'

// A build with exactly one registered view type, so a snapshot naming it gets
// past pruneUnbuildableNodes and is refused by MST instead — the malformed
// snapshot of a type this build *does* have.
function makeRootType() {
  const pluginManager = new PluginManager()
  // named by assemblyConfigSchema's own refNameAliases default, and unlike
  // CytobandAdapter it is not one of CorePlugin's
  pluginManager.addAdapterType(
    () =>
      new AdapterType({
        name: 'RefNameAliasAdapter',
        configSchema: ConfigurationSchema(
          'RefNameAliasAdapter',
          {},
          { explicitlyTyped: true },
        ),
        getAdapterClass: () => {
          throw new Error('no adapter is instantiated in this test')
        },
      }),
  )
  pluginManager.addTrackType(() => {
    const configSchema = ConfigurationSchema(
      'ReferenceSequenceTrack',
      {},
      {
        baseConfiguration: createBaseTrackConfig(pluginManager),
        explicitIdentifier: 'trackId',
      },
    )
    return new TrackType({
      name: 'ReferenceSequenceTrack',
      configSchema,
      stateModel: types.model('ReferenceSequenceTrack', {}),
    })
  })
  pluginManager.addViewType(
    () =>
      new ViewType({
        name: 'TestView',
        stateModel: types.model('TestView', {
          id: types.identifier,
          type: types.literal('TestView'),
          bpPerPx: types.number,
        }),
        ReactComponent: () => null,
      }),
  )
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const assemblyConfigSchema = assemblyConfigSchemaFactory(pluginManager)
  const sessionModelType = types
    .model('TestSession', {
      name: types.string,
      views: types.array(pluginManager.pluggableMstType('view', 'stateModel')),
    })
    .volatile(() => ({
      notifications: [] as string[],
    }))
    .actions(self => ({
      notify(message: string) {
        self.notifications.push(message)
      },
      setName(name: string) {
        self.name = name
      },
    }))
  return BaseRootModelFactory({
    pluginManager,
    // a stub: the root under test reads only its configuration and assemblies
    jbrowseModelType: types.model('TestConfig', {
      configuration: ConfigurationSchema('Root', {
        rpc: RpcManager.configSchema,
      }),
      assemblies: types.array(assemblyConfigSchema),
      defaultSession: types.frozen<Record<string, unknown>>({}),
    }) as unknown as IType<any, any, EditableJBrowseConfigModel>,
    // a stub: it implements only the slice of a session this test reads
    sessionModelType: sessionModelType as unknown as IType<
      any,
      any,
      Instance<typeof sessionModelType> & AbstractSessionModel
    >,
  })
}

function makeRoot() {
  return makeRootType().create({
    jbrowse: { configuration: {}, assemblies: [] },
    session: { name: 'old session', views: [] },
  })
}

const goodView = { id: 'v1', type: 'TestView', bpPerPx: 1 }
// registered view type, numeric prop given a string: pruneUnbuildableNodes keeps
// it, MST refuses it
const badView = { id: 'v1', type: 'TestView', bpPerPx: 'not a number' }

test('a new session keeps the default session name as it is', () => {
  const root = makeRootType().create({
    jbrowse: {
      configuration: {},
      assemblies: [],
      defaultSession: { name: 'Curated', views: [] },
    },
  })
  root.setDefaultSession()
  root.setDefaultSession()
  expect(root.session!.name).toBe('Curated')
})

test('swaps in a new session', () => {
  const root = makeRoot()
  const oldSession = root.session
  root.setSession({ name: 'new session', views: [goodView] })
  expect(root.session!.name).toBe('new session')
  expect(root.session).not.toBe(oldSession)
})

// The old session is detached before the assignment (ADR-069), so an assignment
// that throws must put it back: otherwise the root is left with no session at
// all and the old tree stays detached-and-alive, autoruns running and
// `beforeDestroy` never fired. The only view is malformed, so there is nothing
// to load without it.
test('keeps the old session when the new snapshot fails to build', () => {
  const root = makeRoot()
  const oldSession = root.session
  expect(() => {
    root.setSession({ name: 'new session', views: [badView] })
  }).toThrow(/not assignable to type/)
  expect(root.session).toBe(oldSession)
  expect(root.session!.name).toBe('old session')
  expect(isAlive(oldSession)).toBe(true)
})

describe('a malformed view beside one that loads', () => {
  const secondView = { id: 'v2', type: 'TestView', bpPerPx: 2 }

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    jest.restoreAllMocks()
  })

  function notificationsOf(root: ReturnType<typeof makeRoot>) {
    return (root.session as unknown as { notifications: string[] })
      .notifications
  }

  test('is removed, and the message names the bad value', () => {
    const root = makeRoot()
    root.setSession({ name: 'new session', views: [badView, secondView] })
    expect(root.session!.name).toBe('new session')
    expect(root.session!.views.map(v => v.id)).toEqual(['v2'])
    expect(notificationsOf(root)).toEqual([
      'Removed 1 view that could not be loaded: TestView (bpPerPx is "not a number")',
    ])
  })

  test('is reported whatever is wrong with it', () => {
    const root = makeRoot()
    root.setSession({
      name: 'new session',
      views: [{ id: 'v1', type: 'TestView' }, null, secondView],
    })
    expect(root.session!.views.map(v => v.id)).toEqual(['v2'])
    expect(notificationsOf(root)).toEqual([
      'Removed 2 views that could not be loaded: TestView (bpPerPx is missing), unknown (not a view)',
    ])
  })

  test('is not blamed when the session is refused for something else', () => {
    const root = makeRoot()
    const oldSession = root.session
    expect(() => {
      root.setSession({ name: 5, views: [badView, secondView] })
    }).toThrow(/not assignable to type/)
    expect(root.session).toBe(oldSession)
    expect(notificationsOf(root)).toEqual([])
  })

  test('a session that loads whole reports nothing', () => {
    const root = makeRoot()
    root.setSession({ name: 'new session', views: [goodView, secondView] })
    expect(root.session!.views).toHaveLength(2)
    expect(notificationsOf(root)).toEqual([])
    expect(console.error).not.toHaveBeenCalled()
  })
})

test('does not destroy the restored session after the reaction flush', async () => {
  const root = makeRoot()
  const oldSession = root.session
  expect(() => {
    root.setSession({ name: 'new session', views: [badView] })
  }).toThrow()
  await new Promise(resolve => {
    setTimeout(resolve, 0)
  })
  expect(isAlive(oldSession)).toBe(true)
  expect(root.session).toBe(oldSession)
})

test('a detach disposer runs at the detach, and not again at the destroy', () => {
  const root = makeRoot()
  const disposer = jest.fn()
  root.addDetachDisposer(disposer)
  root.detach()
  expect(disposer).toHaveBeenCalledTimes(1)
  destroy(root)
  expect(disposer).toHaveBeenCalledTimes(1)
})

test('a detach disposer registered after the detach runs at the destroy', () => {
  const root = makeRoot()
  root.detach()
  const disposer = jest.fn()
  root.addDetachDisposer(disposer)
  expect(disposer).not.toHaveBeenCalled()
  destroy(root)
  expect(disposer).toHaveBeenCalledTimes(1)
})

test('a detach disposer runs when the root is destroyed without a detach', () => {
  const root = makeRoot()
  const disposer = jest.fn()
  root.addDetachDisposer(disposer)
  destroy(root)
  expect(disposer).toHaveBeenCalledTimes(1)
})
