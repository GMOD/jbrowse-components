import Plugin from '@jbrowse/core/Plugin'
import { getEnv } from '@jbrowse/core/util'
import { getRoot } from '@jbrowse/mobx-state-tree'
import { createTestSession } from '@jbrowse/web/testUtils'

import {
  installedPluginInfo,
  setPluginPermanent,
  uninstallPlugin,
  unloadedPermanentPlugins,
  unloadedSessionPlugins,
} from './util.ts'

import type { JBrowsePlugin } from '@jbrowse/core/util/types'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const fooUrl = (version: string) =>
  `https://jbrowse.org/plugins/jbrowse-plugin-foo/${version}/dist/jbrowse-plugin-foo.umd.production.min.js`

const fooStoreEntry: JBrowsePlugin = {
  name: 'Foo',
  packageName: 'jbrowse-plugin-foo',
  authors: [],
  description: 'foo',
  location: 'https://example.com',
  license: 'MIT',
  url: fooUrl('2.0.0'),
  versions: [
    { pluginVersion: '2.0.0', jbrowseRange: '*', url: fooUrl('2.0.0') },
  ],
}

const barStoreEntry: JBrowsePlugin = {
  name: 'Bar',
  packageName: 'jbrowse-plugin-bar',
  authors: [],
  description: 'bar',
  location: 'https://example.com',
  license: 'MIT',
  url: 'https://jbrowse.org/plugins/jbrowse-plugin-bar/1.0.0/dist/bar.umd.js',
}

class FooRuntimePlugin extends Plugin {
  name = 'FooRuntimePlugin'
  version = '0.9.0'
}

function sessionWithSessionPlugin(definition: { name: string; url: string }) {
  const plugin = new FooRuntimePlugin()
  const session = createTestSession({
    sessionSnapshot: { sessionPlugins: [definition] },
    runtimePlugins: [{ plugin, definition }],
  })
  return { session, plugin }
}

test('a plugin installed from the store at an older version than the store offers', () => {
  const definition = { name: 'Foo', url: fooUrl('1.0.0') }
  const { session, plugin } = sessionWithSessionPlugin(definition)

  const info = installedPluginInfo(plugin, session, [
    barStoreEntry,
    fooStoreEntry,
  ])

  expect(info.definition).toEqual(definition)
  expect(info.storeEntry).toBe(fooStoreEntry)
  expect(info.installedVersion).toBe('1.0.0')
  expect(info.home).toBe('session')
  expect(info.isGlobal).toBe(false)
})

test('a plugin installed from a url the store does not list', () => {
  const definition = { name: 'Foo', url: 'https://example.com/foo.umd.js' }
  const { session, plugin } = sessionWithSessionPlugin(definition)

  const info = installedPluginInfo(plugin, session, [
    barStoreEntry,
    fooStoreEntry,
  ])

  expect(info.definition).toEqual(definition)
  expect(info.storeEntry).toBeUndefined()
  expect(info.installedVersion).toBeUndefined()
  expect(info.home).toBe('session')
})

test('with no store listing the plugin still has its definition and home', () => {
  const definition = { name: 'Foo', url: fooUrl('1.0.0') }
  const { session, plugin } = sessionWithSessionPlugin(definition)

  const info = installedPluginInfo(plugin, session, undefined)

  expect(info.definition).toEqual(definition)
  expect(info.storeEntry).toBeUndefined()
  expect(info.installedVersion).toBeUndefined()
  expect(info.home).toBe('session')
})

test('a global plugin has no home, so nothing offers to remove it', () => {
  const definition = { name: 'Foo', url: fooUrl('1.0.0') }
  const { session, plugin } = sessionWithSessionPlugin(definition)
  const { pluginManager } = getEnv(session)
  pluginManager.pluginMetadata[plugin.name] = {
    ...pluginManager.pluginMetadata[plugin.name],
    isGlobal: true,
  }

  const info = installedPluginInfo(plugin, session, [fooStoreEntry])

  expect(info.isGlobal).toBe(true)
  expect(info.home).toBeUndefined()
  expect(info.definition).toEqual(definition)
  expect(info.installedVersion).toBe('1.0.0')
})

test('a kept plugin an older session still lists is at home in the permanent list', () => {
  localStorage.clear()
  const definition = { name: 'Foo', url: fooUrl('1.0.0') }
  const { session, plugin } = sessionWithSessionPlugin(definition)
  // @ts-expect-error
  getRoot(session).setReloadPluginManagerCallback(() => {})
  session.addPermanentPlugin(definition)

  expect(installedPluginInfo(plugin, session, undefined).home).toBe('permanent')
  localStorage.clear()
})

test('a session plugin that loaded beside a switched-off kept copy is at home in the session', () => {
  localStorage.clear()
  const definition = { name: 'Foo', url: fooUrl('1.0.0') }
  const plugin = new FooRuntimePlugin()
  const session = createTestSession({
    sessionSnapshot: { sessionPlugins: [definition] },
    runtimePlugins: [{ plugin, definition, home: 'session' }],
  })
  // @ts-expect-error
  getRoot(session).setReloadPluginManagerCallback(() => {})
  session.addPermanentPlugin(definition)
  session.setPermanentPluginDisabled(definition, true)

  expect(installedPluginInfo(plugin, session, undefined).home).toBe('session')
  expect(unloadedPermanentPlugins(session)).toEqual([
    { ...definition, disabled: true },
  ])
  localStorage.clear()
})

test('uninstalling a kept plugin also takes out the session copy it shadowed', () => {
  localStorage.clear()
  const definition = { name: 'Foo', url: fooUrl('1.0.0') }
  const plugin = new FooRuntimePlugin()
  const session = createTestSession({
    sessionSnapshot: { sessionPlugins: [definition] },
    runtimePlugins: [{ plugin, definition, home: 'permanent' }],
  })
  // @ts-expect-error
  getRoot(session).setReloadPluginManagerCallback(() => {})
  session.addPermanentPlugin(definition)

  uninstallPlugin(session, 'permanent', definition)

  expect(session.permanentPlugins).toEqual([])
  expect(session.sessionPlugins).toEqual([])
  localStorage.clear()
})

test("a config's plugin that a non-admin's session also lists has no home this user can edit", () => {
  const definition = { name: 'Foo', url: fooUrl('1.0.0') }
  const plugin = new FooRuntimePlugin()
  const session = createTestSession({
    jbrowseConfig: { plugins: [definition] },
    sessionSnapshot: { sessionPlugins: [definition] },
    runtimePlugins: [{ plugin, definition }],
  })

  expect(installedPluginInfo(plugin, session, undefined).home).toBeUndefined()
})

test('a session entry nothing loaded from is listed as not loaded', () => {
  const broken = { name: 'Broken', url: 'https://example.com/broken.js' }
  const session = createTestSession({
    sessionSnapshot: { sessionPlugins: [broken] },
  })

  expect(unloadedSessionPlugins(session)).toEqual([broken])
})

test('a session entry a loaded session plugin came from is not listed', () => {
  const definition = { name: 'Foo', url: fooUrl('1.0.0') }
  const session = createTestSession({
    sessionSnapshot: { sessionPlugins: [definition] },
    runtimePlugins: [
      { plugin: new FooRuntimePlugin(), definition, home: 'session' },
    ],
  })

  expect(unloadedSessionPlugins(session)).toEqual([])
})

function pluginsUpdated(session: ReturnType<typeof createTestSession>) {
  return getRoot<{ pluginsUpdated: boolean }>(session).pluginsUpdated
}

test('a session entry at the url a loaded config plugin came from is not listed', () => {
  const definition = { name: 'Foo', url: fooUrl('2.0.0') }
  const session = createTestSession({
    jbrowseConfig: { plugins: [definition] },
    sessionSnapshot: { sessionPlugins: [definition] },
    runtimePlugins: [
      { plugin: new FooRuntimePlugin(), definition, home: 'config' },
    ],
  })

  expect(unloadedSessionPlugins(session)).toEqual([])
})

test('a session entry a loaded config plugin shadowed at another url is a row, and taking it out does not rebuild the app', () => {
  const definition = { name: 'Foo', url: fooUrl('2.0.0') }
  const shadowed = { name: 'Foo', url: fooUrl('1.0.0') }
  const session = createTestSession({
    jbrowseConfig: { plugins: [definition] },
    sessionSnapshot: { sessionPlugins: [shadowed] },
    runtimePlugins: [
      { plugin: new FooRuntimePlugin(), definition, home: 'config' },
    ],
  })

  expect(unloadedSessionPlugins(session)).toEqual([shadowed])
  session.removeSessionPlugin(shadowed)
  expect(session.sessionPlugins).toEqual([])
  expect(pluginsUpdated(session)).toBe(false)
})

test('a session entry at the url a loaded kept plugin came from is not listed', () => {
  localStorage.clear()
  const definition = { name: 'Foo', url: fooUrl('2.0.0') }
  const session = createTestSession({
    sessionSnapshot: { sessionPlugins: [definition] },
    runtimePlugins: [
      { plugin: new FooRuntimePlugin(), definition, home: 'permanent' },
    ],
  })
  // @ts-expect-error
  getRoot(session).setReloadPluginManagerCallback(() => {})
  session.addPermanentPlugin(definition)

  expect(unloadedSessionPlugins(session)).toEqual([])
  localStorage.clear()
})

test('a session entry a loaded kept plugin shadowed at another url is a row', () => {
  localStorage.clear()
  const definition = { name: 'Foo', url: fooUrl('2.0.0') }
  const shadowed = { name: 'Foo', url: fooUrl('1.0.0') }
  const session = createTestSession({
    sessionSnapshot: { sessionPlugins: [shadowed] },
    runtimePlugins: [
      { plugin: new FooRuntimePlugin(), definition, home: 'permanent' },
    ],
  })
  // @ts-expect-error
  getRoot(session).setReloadPluginManagerCallback(() => {})
  session.addPermanentPlugin(definition)

  expect(unloadedSessionPlugins(session)).toEqual([shadowed])
  localStorage.clear()
})

test('a declined session copy beside a store copy of the same plugin that loaded is a row', () => {
  const store = { name: 'Foo', url: fooUrl('2.0.0') }
  const lab = { name: 'Foo', url: 'https://lab.example.com/foo.umd.js' }
  const session = createTestSession({
    sessionSnapshot: { sessionPlugins: [store, lab] },
    runtimePlugins: [
      { plugin: new FooRuntimePlugin(), definition: store, home: 'session' },
    ],
  })

  expect(unloadedSessionPlugins(session)).toEqual([lab])
  session.removeSessionPlugin(lab)
  expect(session.sessionPlugins).toEqual([store])
  expect(pluginsUpdated(session)).toBe(false)
})

test('uninstalling a kept plugin takes out every session copy of it, the one at its url included', () => {
  localStorage.clear()
  const definition = { name: 'Foo', url: fooUrl('2.0.0') }
  const session = createTestSession({
    sessionSnapshot: {
      sessionPlugins: [definition, { name: 'Foo', url: fooUrl('1.0.0') }],
    },
    runtimePlugins: [
      { plugin: new FooRuntimePlugin(), definition, home: 'permanent' },
    ],
  })
  // @ts-expect-error
  getRoot(session).setReloadPluginManagerCallback(() => {})
  session.addPermanentPlugin(definition)

  uninstallPlugin(session, 'permanent', definition)

  expect(session.permanentPlugins).toEqual([])
  expect(session.sessionPlugins).toEqual([])
  expect(pluginsUpdated(session)).toBe(true)
  localStorage.clear()
})

test("uninstalling an admin's config plugin takes out every session copy of it", () => {
  const definition = { name: 'Foo', url: fooUrl('2.0.0') }
  const session = createTestSession({
    adminMode: true,
    jbrowseConfig: { plugins: [definition] },
    sessionSnapshot: {
      sessionPlugins: [definition, { name: 'Foo', url: fooUrl('1.0.0') }],
    },
    runtimePlugins: [
      { plugin: new FooRuntimePlugin(), definition, home: 'config' },
    ],
  })

  uninstallPlugin(session, 'config', definition)

  expect(session.sessionPlugins).toEqual([])
})

test('uninstalling a session plugin also takes out its copies at other urls', () => {
  const store = { name: 'Foo', url: fooUrl('2.0.0') }
  const lab = { name: 'Foo', url: 'https://lab.example.com/foo.umd.js' }
  const older = { name: 'Foo', url: fooUrl('1.0.0') }
  const session = createTestSession({
    sessionSnapshot: { sessionPlugins: [store, lab, older] },
    runtimePlugins: [
      { plugin: new FooRuntimePlugin(), definition: store, home: 'session' },
    ],
  })
  // @ts-expect-error
  getRoot(session).setReloadPluginManagerCallback(() => {})

  uninstallPlugin(session, 'session', store)

  expect(session.sessionPlugins).toEqual([])
  expect(pluginsUpdated(session)).toBe(true)
})

test('a session entry naming a vendored plugin is not listed', () => {
  const session = createTestSession({
    sessionSnapshot: {
      sessionPlugins: [{ name: 'GWAS', url: 'https://example.com/gwas.js' }],
    },
  })

  expect(unloadedSessionPlugins(session)).toEqual([])
})

test('a session entry naming a vendored plugin by store ref is not listed', () => {
  const session = createTestSession({
    sessionSnapshot: { sessionPlugins: [{ storePlugin: 'GWAS' }] },
  })

  expect(unloadedSessionPlugins(session)).toEqual([])
})

test('keeping a plugin the browser cannot store leaves it in the session', () => {
  const definition = { name: 'Foo', url: fooUrl('1.0.0') }
  const { session } = sessionWithSessionPlugin(definition)
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const full = jest
    .spyOn(Object.getPrototypeOf(localStorage), 'setItem')
    .mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })

  setPluginPermanent(session, definition, true)
  full.mockRestore()
  warn.mockRestore()

  expect(session.sessionPlugins).toEqual([definition])
  expect(session.snackbarMessages.map(m => m.message)).toEqual([
    expect.stringMatching(/could not be kept/),
  ])
})
