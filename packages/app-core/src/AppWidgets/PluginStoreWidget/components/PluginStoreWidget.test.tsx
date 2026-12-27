import Plugin from '@jbrowse/core/Plugin'
import { forgetFetchedPlugins } from '@jbrowse/core/checkPlugins'
import { createJBrowseTheme } from '@jbrowse/core/ui'
import { editableConfig } from '@jbrowse/core/util'
import { getParent, getRoot, getSnapshot } from '@jbrowse/mobx-state-tree'
import { createTestSession } from '@jbrowse/web/testUtils'
import { ThemeProvider } from '@mui/material'
import { render, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import { DialogQueue } from '../../../ui/index.ts'
import PluginStoreWidget from './PluginStoreWidget.tsx'
import { setPluginPermanent } from './util.ts'

import type { PluginStoreModel } from '../model.ts'
import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const plugins = {
  plugins: [
    {
      name: 'MsaView',
      authors: ['Colin Diesh'],
      description: 'multiple sequence alignment browser plugin for JBrowse 2',
      location: 'https://github.com/GMOD/jbrowse-plugin-msaview',
      url: 'https://unpkg.com/jbrowse-plugin-msaview/dist/jbrowse-plugin-msaview.umd.production.min.js',
      license: 'Apache License 2.0',
      image:
        'https://raw.githubusercontent.com/GMOD/jbrowse-plugin-list/main/img/msaview-screenshot-fs8.png',
    },
  ],
}

jest.spyOn(global, 'fetch').mockImplementation(async () => {
  return new Response(JSON.stringify(plugins))
})

// `fetchPlugins` memoizes the manifest for the life of the page, so a case that
// swaps the mocked store for its own has to start from an unfetched one — the
// first case's listing would otherwise be what every later one renders.
beforeEach(() => {
  forgetFetchedPlugins()
})

function setup(sessionSnapshot?: Record<string, unknown>, adminMode?: boolean) {
  const user = userEvent.setup()
  const session = createTestSession({ sessionSnapshot, adminMode })
  const model = session.addWidget(
    'PluginStoreWidget',
    'pluginStoreWidget',
  ) as PluginStoreModel
  const root = getRoot(session)
  const reloadPluginManagerMock = jest.fn()
  // @ts-expect-error
  root.setReloadPluginManagerCallback(reloadPluginManagerMock)
  return { model, session, user, reloadPluginManagerMock }
}

test('renders with the available plugins', async () => {
  const { model, session } = setup()
  const { container, findByText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DialogQueue session={session} />
      <PluginStoreWidget model={model} />
    </ThemeProvider>,
  )
  await findByText('multiple sequence alignment browser plugin for JBrowse 2')
  expect(container).toMatchSnapshot()
})

test('Installs a session plugin', async () => {
  const { user, session, model, reloadPluginManagerMock } = setup()
  const { findByText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DialogQueue session={session} />
      <PluginStoreWidget model={model} />
    </ThemeProvider>,
  )
  await user.click(await findByText('Install'))
  await waitFor(() => {
    expect(reloadPluginManagerMock).toHaveBeenCalled()
  })
  // installs the resolved, installable definition (name + url) rather than the
  // full store metadata entry
  expect(getSnapshot(session.sessionPlugins)[0]).toEqual({
    name: plugins.plugins[0]!.name,
    url: plugins.plugins[0]!.url,
  })
})

test('removeSessionPlugin removes a plugin that carries a second build url', () => {
  const { session } = setup()
  const plugin = {
    name: 'MsaView',
    url: 'https://example.com/msaview.umd.js',
    esmUrl: 'https://example.com/msaview.esm.js',
  }
  session.addSessionPlugin(plugin)
  expect(getSnapshot(session.sessionPlugins)).toHaveLength(1)

  // mirrors what InstalledPlugin passes: pluginManager metadata carries only
  // the resolved url, and the two builds resolve to different ones, so removal
  // must match on the stored name rather than on a url
  session.removeSessionPlugin({ name: plugin.name, url: plugin.url })
  expect(getSnapshot(session.sessionPlugins)).toHaveLength(0)
})

// A session snapshot can carry a bare ref, which `addSessionPlugin`'s
// name check never saw: it resolves to a build whose url the entry never held,
// and a remove keyed on name alone filtered nothing while still asking for the
// whole-app reload.
test('removeSessionPlugin removes a bare store ref by the entry it resolved to', () => {
  const { session } = setup({ sessionPlugins: [{ storePlugin: 'MsaView' }] })
  expect(getSnapshot(session.sessionPlugins)).toHaveLength(1)

  session.removeSessionPlugin({
    name: 'MsaView',
    url: 'https://example.com/msaview.umd.js',
    storePlugin: 'MsaView',
  })
  expect(getSnapshot(session.sessionPlugins)).toHaveLength(0)
})

test('installing a plugin the session already lists replaces its entry', () => {
  const { session } = setup({
    sessionPlugins: [{ name: 'MsaView', url: 'https://example.com/old.js' }],
  })
  const reinstalled = { name: 'MsaView', url: 'https://example.com/new.js' }

  session.addSessionPlugin(reinstalled)

  expect(getSnapshot(session.sessionPlugins)).toEqual([reinstalled])
})

test('unpinning a kept plugin an older session also lists keeps one session entry', () => {
  localStorage.clear()
  const { session } = setup({
    sessionPlugins: [{ name: 'MsaView', url: 'https://example.com/old.js' }],
  })
  const kept = { name: 'MsaView', url: 'https://example.com/new.js' }
  session.addPermanentPlugin(kept)

  setPluginPermanent(session, kept, false)

  expect(getSnapshot(session.sessionPlugins)).toEqual([kept])
  expect(session.permanentPlugins).toEqual([])
  localStorage.clear()
})

test('uninstalls a session plugin through the full UI flow', async () => {
  const user = userEvent.setup()
  // a store-style definition, loaded into the plugin manager so it appears as
  // installed
  const definition = {
    name: 'MsaView',
    url: 'https://example.com/msaview.umd.js',
  }
  class MsaViewPlugin extends Plugin {
    name = 'MsaView'
    version = '1.0.0'
  }
  const session = createTestSession({
    sessionSnapshot: { sessionPlugins: [definition] },
    runtimePlugins: [{ plugin: new MsaViewPlugin(), definition }],
  })
  const model = session.addWidget(
    'PluginStoreWidget',
    'pluginStoreWidget',
  ) as PluginStoreModel
  // the debounced autosave reloads the plugin manager after removal; give it a
  // no-op so it doesn't hit the default "unimplemented" handler post-teardown
  // @ts-expect-error
  getRoot(session).setReloadPluginManagerCallback(() => {})

  const { findByText, findByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DialogQueue session={session} />
      <PluginStoreWidget model={model} />
    </ThemeProvider>,
  )

  // the loaded session plugin shows an uninstall button
  expect(getSnapshot(session.sessionPlugins)).toHaveLength(1)
  await user.click(await findByTestId('removePlugin-MsaView'))
  await user.click(await findByText('Remove'))

  await waitFor(() => {
    expect(getSnapshot(session.sessionPlugins)).toHaveLength(0)
  })
})

// The keep toggle is the whole permanent-plugin surface for installs: a plugin
// lands in the session first, and the pin beside it says how long it lasts. It
// moves rather than copies, because two lists naming one plugin is a duplicate
// PluginManager refuses by name.
test('the keep toggle moves a plugin between the session and the permanent list', async () => {
  const user = userEvent.setup()
  localStorage.clear()
  const definition = {
    name: 'MsaView',
    url: 'https://example.com/msaview.umd.js',
  }
  class MsaViewPlugin extends Plugin {
    name = 'MsaView'
    version = '1.0.0'
  }
  const session = createTestSession({
    sessionSnapshot: { sessionPlugins: [definition] },
    runtimePlugins: [{ plugin: new MsaViewPlugin(), definition }],
  })
  const model = session.addWidget(
    'PluginStoreWidget',
    'pluginStoreWidget',
  ) as PluginStoreModel
  // @ts-expect-error
  getRoot(session).setReloadPluginManagerCallback(() => {})

  const { findByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DialogQueue session={session} />
      <PluginStoreWidget model={model} />
    </ThemeProvider>,
  )

  await user.click(await findByTestId('keepPlugin-MsaView'))
  await waitFor(() => {
    expect(session.permanentPlugins).toEqual([definition])
  })
  expect(getSnapshot(session.sessionPlugins)).toHaveLength(0)

  await user.click(await findByTestId('keepPlugin-MsaView'))
  await waitFor(() => {
    expect(session.permanentPlugins).toEqual([])
  })
  expect(getSnapshot(session.sessionPlugins)).toEqual([definition])
  localStorage.clear()
})

// The permanent list used to be a Tools-menu dialog of its own. It is the same
// list as the pin above, so it belongs here: an entry no loaded plugin came from
// — switched off, or skipped because safe mode is on — is a row with a switch,
// which is what makes a plugin that crashed the app findable without
// reinstalling the innocent ones. Safe mode itself is decided when the web
// permanentPlugins module is first imported, so the banner's two forms stay
// pinned where that decision is made (permanentPlugins.test.ts).
test('a kept plugin that did not load is a row that can be switched off and taken out', async () => {
  const user = userEvent.setup()
  localStorage.clear()
  const definition = { name: 'GWAS', url: 'https://example.com/gwas.js' }
  // no runtimePlugins, so nothing loaded from this definition
  const session = createTestSession({})
  const model = session.addWidget(
    'PluginStoreWidget',
    'pluginStoreWidget',
  ) as PluginStoreModel
  // @ts-expect-error
  getRoot(session).setReloadPluginManagerCallback(() => {})
  session.addPermanentPlugin(definition)

  const { findByText, findByRole, findByTestId, queryByText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DialogQueue session={session} />
      <PluginStoreWidget model={model} />
    </ThemeProvider>,
  )
  await findByText('GWAS')

  // switching off keeps the entry, so the innocent ones need no reinstall
  await user.click(await findByRole('switch', { name: 'Keep loading GWAS' }))
  await waitFor(() => {
    expect(session.permanentPlugins).toEqual([
      { ...definition, disabled: true },
    ])
  })

  await user.click(await findByTestId('removeKeptPlugin-GWAS'))
  await waitFor(() => {
    expect(session.permanentPlugins).toEqual([])
  })
  expect(queryByText('GWAS')).toBeNull()
  localStorage.clear()
})

test('taking out a kept plugin that did not load does not rebuild the app', async () => {
  const user = userEvent.setup()
  localStorage.clear()
  const definition = { name: 'GWAS', url: 'https://example.com/gwas.js' }
  const earlierVisit = createTestSession({})
  // @ts-expect-error
  getRoot(earlierVisit).setReloadPluginManagerCallback(() => {})
  earlierVisit.addPermanentPlugin(definition)

  const { model, session, reloadPluginManagerMock } = setup()
  const { findByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DialogQueue session={session} />
      <PluginStoreWidget model={model} />
    </ThemeProvider>,
  )
  await user.click(await findByTestId('removeKeptPlugin-GWAS'))
  await waitFor(() => {
    expect(session.permanentPlugins).toEqual([])
  })
  await new Promise(resolve => setTimeout(resolve, 600))
  expect(reloadPluginManagerMock).not.toHaveBeenCalled()
  localStorage.clear()
})

test('taking out a kept plugin that loaded rebuilds the app', async () => {
  localStorage.clear()
  const definition = { name: 'MsaView', url: 'https://example.com/msaview.js' }
  class MsaViewPlugin extends Plugin {
    name = 'MsaView'
  }
  const earlierVisit = createTestSession({})
  // @ts-expect-error
  getRoot(earlierVisit).setReloadPluginManagerCallback(() => {})
  earlierVisit.addPermanentPlugin(definition)
  const session = createTestSession({
    runtimePlugins: [
      { plugin: new MsaViewPlugin(), definition, home: 'permanent' },
    ],
  })
  const reloadPluginManagerMock = jest.fn()
  // @ts-expect-error
  getRoot(session).setReloadPluginManagerCallback(reloadPluginManagerMock)

  session.removePermanentPlugin(definition)

  await waitFor(() => {
    expect(reloadPluginManagerMock).toHaveBeenCalled()
  })
  expect(session.permanentPlugins).toEqual([])
  localStorage.clear()
})

test('a session plugin that is not loaded is a row, and taking it out does not rebuild the app', async () => {
  const { model, session, user } = setup({
    sessionPlugins: [{ name: 'Broken', url: 'https://example.com/broken.js' }],
  })
  const { findByTestId, findByText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DialogQueue session={session} />
      <PluginStoreWidget model={model} />
    </ThemeProvider>,
  )
  await findByText('Listed in this session, not loaded')
  await user.click(await findByTestId('removeSessionPlugin-Broken'))
  expect(getSnapshot(session.sessionPlugins)).toEqual([])
  expect(getRoot<{ pluginsUpdated: boolean }>(session).pluginsUpdated).toBe(
    false,
  )
})

test('taking out a session plugin that loaded rebuilds the app', () => {
  const definition = { name: 'MsaView', url: 'https://example.com/msaview.js' }
  class MsaViewPlugin extends Plugin {
    name = 'MsaView'
  }
  const session = createTestSession({
    sessionSnapshot: { sessionPlugins: [definition] },
    runtimePlugins: [
      { plugin: new MsaViewPlugin(), definition, home: 'session' },
    ],
  })
  // @ts-expect-error
  getRoot(session).setReloadPluginManagerCallback(() => {})

  session.removeSessionPlugin(definition)

  expect(getSnapshot(session.sessionPlugins)).toEqual([])
  expect(getRoot<{ pluginsUpdated: boolean }>(session).pluginsUpdated).toBe(
    true,
  )
})

// A session opened in-app replaces the list without a rebuild, so the plugin
// the old session loaded is still a row offering Uninstall that the new list
// does not hold.
test('uninstalling a session plugin the current session no longer lists rebuilds the app', () => {
  const definition = { name: 'MsaView', url: 'https://example.com/msaview.js' }
  class MsaViewPlugin extends Plugin {
    name = 'MsaView'
  }
  const session = createTestSession({
    runtimePlugins: [
      { plugin: new MsaViewPlugin(), definition, home: 'session' },
    ],
  })
  // @ts-expect-error
  getRoot(session).setReloadPluginManagerCallback(() => {})

  session.removeSessionPlugin(definition)

  expect(getRoot<{ pluginsUpdated: boolean }>(session).pluginsUpdated).toBe(
    true,
  )
})

test("taking out a kept plugin the config's copy shadowed does not rebuild the app", () => {
  localStorage.clear()
  const definition = { name: 'MsaView', url: 'https://example.com/msaview.js' }
  class MsaViewPlugin extends Plugin {
    name = 'MsaView'
  }
  const earlierVisit = createTestSession({})
  // @ts-expect-error
  getRoot(earlierVisit).setReloadPluginManagerCallback(() => {})
  earlierVisit.addPermanentPlugin(definition)
  const session = createTestSession({
    jbrowseConfig: { plugins: [definition] },
    runtimePlugins: [
      { plugin: new MsaViewPlugin(), definition, home: 'config' },
    ],
  })

  session.removePermanentPlugin(definition)

  expect(session.permanentPlugins).toEqual([])
  expect(getRoot<{ pluginsUpdated: boolean }>(session).pluginsUpdated).toBe(
    false,
  )
  localStorage.clear()
})

// The pin is the row's own control for a plugin that did load, so the same
// plugin must not also appear as a kept-but-not-loaded row underneath it.
test('a kept plugin that loaded is one row, not two', async () => {
  localStorage.clear()
  const definition = {
    name: 'MsaView',
    url: 'https://example.com/msaview.umd.js',
  }
  class MsaViewPlugin extends Plugin {
    name = 'MsaView'
    version = '1.0.0'
  }
  const session = createTestSession({
    runtimePlugins: [{ plugin: new MsaViewPlugin(), definition }],
  })
  const model = session.addWidget(
    'PluginStoreWidget',
    'pluginStoreWidget',
  ) as PluginStoreModel
  // @ts-expect-error
  getRoot(session).setReloadPluginManagerCallback(() => {})
  session.addPermanentPlugin(definition)

  const { findByTestId, queryByRole } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DialogQueue session={session} />
      <PluginStoreWidget model={model} />
    </ThemeProvider>,
  )
  // the pin reads back as filled, and there is no second row with a switch
  await findByTestId('keepPlugin-MsaView')
  expect(queryByRole('switch')).toBeNull()
  localStorage.clear()
})

test('a kept plugin an older session still lists reads as kept, in one row', async () => {
  localStorage.clear()
  const definition = {
    name: 'MsaView',
    url: 'https://example.com/msaview.umd.js',
  }
  class MsaViewPlugin extends Plugin {
    name = 'MsaView'
    version = '1.0.0'
  }
  const session = createTestSession({
    sessionSnapshot: { sessionPlugins: [definition] },
    runtimePlugins: [{ plugin: new MsaViewPlugin(), definition }],
  })
  const model = session.addWidget(
    'PluginStoreWidget',
    'pluginStoreWidget',
  ) as PluginStoreModel
  // @ts-expect-error
  getRoot(session).setReloadPluginManagerCallback(() => {})
  session.addPermanentPlugin(definition)

  const { findByTestId, queryByRole } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DialogQueue session={session} />
      <PluginStoreWidget model={model} />
    </ThemeProvider>,
  )
  const pin = await findByTestId('keepPlugin-MsaView')
  expect(pin.getAttribute('aria-pressed')).toBe('true')
  expect(queryByRole('switch')).toBeNull()
  localStorage.clear()
})

test('plugin store admin - adds a custom plugin correctly', async () => {
  const { user, session, model, reloadPluginManagerMock } = setup({}, true)
  const { findByText, findByLabelText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DialogQueue session={session} />
      <PluginStoreWidget model={model} />
    </ThemeProvider>,
  )
  await user.click(await findByText('Add custom plugin'))
  await user.type(await findByLabelText('Plugin URL'), 'msaview.js')
  await user.type(await findByLabelText('Plugin name'), 'MsaView')
  await user.click(await findByText('Submit'))

  await waitFor(() => {
    expect(reloadPluginManagerMock).toHaveBeenCalled()
  })

  expect(getSnapshot(getParent(session)).jbrowse.plugins).toEqual([
    {
      name: 'MsaView',
      umdUrl: 'msaview.js',
    },
  ])
}, 20000)

function adminSessionWithConfigPlugin(definition: PluginDefinition) {
  class CustomTrackPlugin extends Plugin {
    name = 'CustomTrackPlugin'
  }
  const session = createTestSession({
    adminMode: true,
    jbrowseConfig: { plugins: [definition] },
    runtimePlugins: [{ plugin: new CustomTrackPlugin(), definition }],
  })
  const model = session.addWidget(
    'PluginStoreWidget',
    'pluginStoreWidget',
  ) as PluginStoreModel
  // @ts-expect-error
  getRoot(session).setReloadPluginManagerCallback(() => {})
  const notify = jest.spyOn(session, 'notify')
  return { session, model, notify }
}

test('plugin store admin - re-adding a UMD plugin the config holds is refused', async () => {
  const user = userEvent.setup()
  const definition = {
    name: 'CustomTrack',
    url: 'https://example.com/custom-track.umd.js',
  }
  const { session, model, notify } = adminSessionWithConfigPlugin(definition)
  const { findByText, findByLabelText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DialogQueue session={session} />
      <PluginStoreWidget model={model} />
    </ThemeProvider>,
  )
  await user.click(await findByText('Add custom plugin'))
  await user.type(await findByLabelText('Plugin URL'), 'custom-track-copy.js')
  await user.type(await findByLabelText('Plugin name'), 'CustomTrack')
  await user.click(await findByText('Submit'))

  expect(notify).toHaveBeenCalledWith(
    expect.stringContaining('already installed'),
    'error',
  )
  expect(getSnapshot(getParent(session)).jbrowse.plugins).toEqual([definition])
})

test('plugin store admin - re-adding an ESM plugin the config holds is refused', async () => {
  const user = userEvent.setup()
  const definition = { esmUrl: 'https://example.com/custom-track.esm.js' }
  const { session, model, notify } = adminSessionWithConfigPlugin(definition)
  const { findByText, findByLabelText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DialogQueue session={session} />
      <PluginStoreWidget model={model} />
    </ThemeProvider>,
  )
  await user.click(await findByText('Add custom plugin'))
  await user.click(await findByText('More options'))
  await user.type(await findByLabelText('ESM build URL'), definition.esmUrl)
  await user.click(await findByText('Submit'))

  expect(notify).toHaveBeenCalledWith(
    expect.stringContaining('already installed'),
    'error',
  )
  expect(getSnapshot(getParent(session)).jbrowse.plugins).toEqual([definition])
})

test('plugin store admin - a plugin only the session holds can be added to the config', async () => {
  const user = userEvent.setup()
  const definition = {
    name: 'CustomTrack',
    url: 'https://example.com/custom-track.umd.js',
  }
  class CustomTrackPlugin extends Plugin {
    name = 'CustomTrackPlugin'
  }
  const session = createTestSession({
    adminMode: true,
    sessionSnapshot: { sessionPlugins: [definition] },
    runtimePlugins: [
      { plugin: new CustomTrackPlugin(), definition, home: 'session' },
    ],
  })
  const model = session.addWidget(
    'PluginStoreWidget',
    'pluginStoreWidget',
  ) as PluginStoreModel
  // @ts-expect-error
  getRoot(session).setReloadPluginManagerCallback(() => {})
  const { findByText, findByLabelText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DialogQueue session={session} />
      <PluginStoreWidget model={model} />
    </ThemeProvider>,
  )
  await user.click(await findByText('Add custom plugin'))
  await user.type(await findByLabelText('Plugin URL'), definition.url)
  await user.type(await findByLabelText('Plugin name'), 'CustomTrack')
  await user.click(await findByText('Submit'))

  await waitFor(() => {
    expect(getSnapshot(getParent(session)).jbrowse.plugins).toEqual([
      { name: 'CustomTrack', umdUrl: definition.url },
    ])
  })
})

const fooStore = {
  plugins: [
    {
      name: 'Foo',
      packageName: 'jbrowse-plugin-foo',
      authors: [],
      description: 'foo',
      location: 'https://example.com',
      license: 'MIT',
      url: 'https://jbrowse.org/plugins/jbrowse-plugin-foo/2.0.0/dist/jbrowse-plugin-foo.umd.production.min.js',
      integrity: 'sha384-new',
      versions: [
        {
          pluginVersion: '2.0.0',
          jbrowseRange: '*',
          url: 'https://jbrowse.org/plugins/jbrowse-plugin-foo/2.0.0/dist/jbrowse-plugin-foo.umd.production.min.js',
          integrity: 'sha384-new',
        },
      ],
    },
  ],
}

test('offers an update when the store name differs from the plugin class name', async () => {
  const user = userEvent.setup()
  // installed at v1; the runtime plugin registers under its Plugin *class* name
  // ("FooRuntimePlugin"), which is not the store name ("Foo", the UMD global).
  // The store entry must still be matched — by packageName in the pinned url —
  // so the update is offered despite the name divergence.
  const definition = {
    name: 'Foo',
    url: 'https://jbrowse.org/plugins/jbrowse-plugin-foo/1.0.0/dist/jbrowse-plugin-foo.umd.production.min.js',
  }
  class FooRuntimePlugin extends Plugin {
    name = 'FooRuntimePlugin'
    version = '1.0.0'
  }
  jest
    .spyOn(global, 'fetch')
    .mockImplementation(async () => new Response(JSON.stringify(fooStore)))

  const session = createTestSession({
    adminMode: true,
    jbrowseConfig: { plugins: [definition] },
    runtimePlugins: [{ plugin: new FooRuntimePlugin(), definition }],
  })
  const model = session.addWidget(
    'PluginStoreWidget',
    'pluginStoreWidget',
  ) as PluginStoreModel
  // @ts-expect-error
  getRoot(session).setReloadPluginManagerCallback(() => {})

  const { findByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DialogQueue session={session} />
      <PluginStoreWidget model={model} />
    </ThemeProvider>,
  )
  // the update button keys off the runtime class name; it only renders when the
  // store entry was matched despite the store-name/class-name divergence
  await user.click(await findByTestId('updatePlugin-FooRuntimePlugin'))
  // the installed definition is swapped to the newer pinned url, and keeps the
  // store's UMD-global name ("Foo") — not the runtime class name — so it loads
  expect(getSnapshot(getParent(session)).jbrowse.plugins).toEqual([
    {
      name: 'Foo',
      url: 'https://jbrowse.org/plugins/jbrowse-plugin-foo/2.0.0/dist/jbrowse-plugin-foo.umd.production.min.js',
      integrity: 'sha384-new',
    },
  ])
})

test('a kept plugin whose update cannot be stored stays kept', async () => {
  localStorage.clear()
  const user = userEvent.setup()
  const definition = {
    name: 'Foo',
    url: 'https://jbrowse.org/plugins/jbrowse-plugin-foo/1.0.0/dist/jbrowse-plugin-foo.umd.production.min.js',
  }
  class FooRuntimePlugin extends Plugin {
    name = 'FooRuntimePlugin'
    version = '1.0.0'
  }
  jest
    .spyOn(global, 'fetch')
    .mockImplementation(async () => new Response(JSON.stringify(fooStore)))
  const session = createTestSession({
    runtimePlugins: [
      { plugin: new FooRuntimePlugin(), definition, home: 'permanent' },
    ],
  })
  const model = session.addWidget(
    'PluginStoreWidget',
    'pluginStoreWidget',
  ) as PluginStoreModel
  // @ts-expect-error
  getRoot(session).setReloadPluginManagerCallback(() => {})
  session.addPermanentPlugin(definition)
  const { findByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DialogQueue session={session} />
      <PluginStoreWidget model={model} />
    </ThemeProvider>,
  )
  const button = await findByTestId('updatePlugin-FooRuntimePlugin')

  // the shorter list a removal leaves still fits, and the newer entry does not
  const storage = Object.getPrototypeOf(localStorage) as Storage
  const write = storage.setItem
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const full = jest
    .spyOn(storage, 'setItem')
    .mockImplementation(function (this: Storage, key, value) {
      if (value.includes('2.0.0')) {
        throw new DOMException('full', 'QuotaExceededError')
      }
      write.call(this, key, value)
    })
  await user.click(button)
  full.mockRestore()
  warn.mockRestore()

  expect(session.permanentPlugins).toEqual([definition])
  expect(session.snackbarMessages.map(m => m.message)).toEqual([
    expect.stringMatching(/could not be kept/),
  ])
  localStorage.clear()
})

test('plugin store admin - removes a custom plugin correctly', async () => {
  const user = userEvent.setup()
  const definition = {
    name: 'MsaView',
    url: 'https://example.com/msaview.umd.js',
  }
  class MsaViewPlugin extends Plugin {
    name = 'MsaView'
    version = '1.0.0'
  }
  const session = createTestSession({
    adminMode: true,
    jbrowseConfig: { plugins: [definition] },
    runtimePlugins: [{ plugin: new MsaViewPlugin(), definition }],
  })
  const model = session.addWidget(
    'PluginStoreWidget',
    'pluginStoreWidget',
  ) as PluginStoreModel
  // @ts-expect-error
  getRoot(session).setReloadPluginManagerCallback(() => {})

  const { findByText, findByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DialogQueue session={session} />
      <PluginStoreWidget model={model} />
    </ThemeProvider>,
  )
  expect(editableConfig(session).plugins).toHaveLength(1)
  await user.click(await findByTestId('removePlugin-MsaView'))
  await user.click(await findByText('Remove'))
  await waitFor(() => {
    expect(editableConfig(session).plugins).toHaveLength(0)
  })
})

// Tags come from the store manifest as free-form strings, so the widget has to
// discover the vocabulary from whatever it fetched rather than know it up front.
function taggedStore() {
  const entry = (name: string, tags: string[]) => ({
    name,
    packageName: `jbrowse-plugin-${name.toLowerCase()}`,
    authors: [],
    description: `${name} description`,
    location: 'https://example.com',
    license: 'MIT',
    url: `https://jbrowse.org/plugins/jbrowse-plugin-${name.toLowerCase()}/1.0.0/dist/x.umd.js`,
    tags,
  })
  return {
    plugins: [
      entry('MsaView', ['plug-and-play', 'alignment']),
      entry('TView', ['bring-your-own-data', 'alignment']),
      entry('Apollo', ['needs-setup', 'annotation']),
    ],
  }
}

test('filters the available plugin list by tag, ANDing multiple tags', async () => {
  jest
    .spyOn(global, 'fetch')
    .mockImplementation(async () => new Response(JSON.stringify(taggedStore())))
  const { model, session, user } = setup()
  const { findByText, findByTestId, queryByText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DialogQueue session={session} />
      <PluginStoreWidget model={model} />
    </ThemeProvider>,
  )
  // everything is listed before any tag is picked
  await findByText('MsaView description')
  expect(queryByText('TView description')).not.toBeNull()
  expect(queryByText('Apollo description')).not.toBeNull()

  // one tag narrows to the plugins carrying it
  await user.click(await findByTestId('tagFilter-alignment'))
  await waitFor(() => {
    expect(queryByText('Apollo description')).toBeNull()
  })
  expect(queryByText('MsaView description')).not.toBeNull()
  expect(queryByText('TView description')).not.toBeNull()

  // a second tag narrows further rather than widening — AND, not OR
  await user.click(await findByTestId('tagFilter-plug-and-play'))
  await waitFor(() => {
    expect(queryByText('TView description')).toBeNull()
  })
  expect(queryByText('MsaView description')).not.toBeNull()
  expect(model.tagFilters.slice()).toEqual(['alignment', 'plug-and-play'])

  // clicking a selected tag again deselects it
  await user.click(await findByTestId('tagFilter-plug-and-play'))
  await waitFor(() => {
    expect(queryByText('TView description')).not.toBeNull()
  })

  // and Clear tags drops the rest
  await user.click(await findByText('Clear tags'))
  await waitFor(() => {
    expect(queryByText('Apollo description')).not.toBeNull()
  })
  expect(model.tagFilters.slice()).toEqual([])
})

test('a tag combination matching nothing says so instead of rendering blank', async () => {
  jest
    .spyOn(global, 'fetch')
    .mockImplementation(async () => new Response(JSON.stringify(taggedStore())))
  const { model, session, user } = setup()
  const { findByText, findByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <DialogQueue session={session} />
      <PluginStoreWidget model={model} />
    </ThemeProvider>,
  )
  await findByText('MsaView description')
  await user.click(await findByTestId('tagFilter-alignment'))
  // no plugin is both alignment and annotation; the selected chips must stay
  // clickable so the user can undo it
  await user.click(await findByTestId('tagFilter-annotation'))
  await findByText('No plugins match these filters.')
  expect(model.tagFilters.slice()).toEqual(['alignment', 'annotation'])
  await user.click(await findByTestId('tagFilter-annotation'))
  await findByText('MsaView description')
})
