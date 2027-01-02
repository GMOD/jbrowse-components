import { getUnionSubtypes, types } from '@jbrowse/mobx-state-tree'

import Plugin from './Plugin.ts'
import PluginManager, { runtimePluginRecords } from './PluginManager.ts'
import { ConfigurationSchema } from './configuration/index.ts'
import DisplayType from './pluggableElementTypes/DisplayType.ts'
import TrackType from './pluggableElementTypes/TrackType.ts'
import ViewType from './pluggableElementTypes/ViewType.ts'
import { createBaseTrackConfig } from './pluggableElementTypes/models/index.ts'

import type { AnyReactComponentType } from './util/index.ts'

// Two separately-built copies of one plugin: what a product that bundles a
// plugin gets when a config also names its hosted url. They are different
// classes from different bundles, which is why identity cannot tell them apart
// and the name has to.
function pluginPair() {
  const installed: string[] = []
  class Bundled extends Plugin {
    name = 'DuplicatePlugin'
    install() {
      installed.push('bundled')
    }
  }
  class Downloaded extends Plugin {
    name = 'DuplicatePlugin'
    install() {
      installed.push('downloaded')
    }
  }
  return { installed, bundled: new Bundled(), downloaded: new Downloaded() }
}

test('installs a plugin once, whichever copy arrives first', () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const { installed, bundled, downloaded } = pluginPair()
  const pluginManager = new PluginManager([bundled])
  pluginManager.addPlugin(downloaded)

  // the core copy is added first and is the one that stays; install() running
  // twice is what doubles a plugin's menu items, since appendToMenu has no
  // dedup of its own
  expect(installed).toEqual(['bundled'])
  expect(
    pluginManager.plugins.filter(p => p.name === 'DuplicatePlugin'),
  ).toEqual([bundled])
  expect(pluginManager.getPlugin('DuplicatePlugin')).toBe(bundled)
  expect(warn).toHaveBeenCalledWith(
    expect.stringContaining('already installed'),
  )
  warn.mockRestore()
})

// the plugin store finds a loaded plugin's list entry by this url, so losing
// it turns uninstall and update into silent no-ops
test('a runtime plugin is described by its definition', () => {
  const { downloaded } = pluginPair()
  const definition = { name: 'Duplicate', url: 'https://example.com/dup.js' }
  const fromDefinition = new PluginManager([{ plugin: downloaded, definition }])
  expect(fromDefinition.pluginMetadata.DuplicatePlugin).toEqual({
    name: 'Duplicate',
    url: 'https://example.com/dup.js',
  })
  const withMetadata = new PluginManager([
    { plugin: downloaded, definition, metadata: { isGlobal: true } },
  ])
  expect(withMetadata.pluginMetadata.DuplicatePlugin).toEqual({
    name: 'Duplicate',
    url: 'https://example.com/dup.js',
    isGlobal: true,
  })
})

test('a skipped duplicate is not reported as an installed runtime plugin', () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const { bundled, downloaded } = pluginPair()
  const pluginManager = new PluginManager([bundled])
  pluginManager.addPlugin({
    plugin: downloaded,
    definition: { name: 'Duplicate', url: 'https://example.com/dup.js' },
    metadata: { url: 'https://example.com/dup.js' },
  })

  expect(pluginManager.runtimePluginDefinitions).toEqual([])
  expect(warn).toHaveBeenCalledWith(
    expect.stringContaining('already installed'),
  )
  warn.mockRestore()
})

test('still installs plugins that differ by name', () => {
  const { installed, bundled } = pluginPair()
  class Other extends Plugin {
    name = 'OtherPlugin'
    install() {
      installed.push('other')
    }
  }
  const pluginManager = new PluginManager([bundled])
  pluginManager.addPlugin(new Other())

  expect(installed).toEqual(['bundled', 'other'])
})

// A build with a different plugin set — every embedded product lets a consumer
// supply their own array — fails at a registration-time cross-plugin lookup
// (`pm.getDisplayType('LinearAlignmentsDisplay')` from a track's install), and
// that throw is the entire message the user gets: jbrowse-web parks it in
// `pluginManagerError` and renders nothing else.
describe('a missing pluggable type says what is missing', () => {
  function managerWithViews(names: string[]) {
    class ViewsPlugin extends Plugin {
      name = 'ViewsPlugin'
      install(pluginManager: PluginManager) {
        for (const name of names) {
          pluginManager.addViewType(
            () =>
              new ViewType({
                name,
                stateModel: types.model(name, {
                  id: types.optional(types.identifier, name),
                  type: types.literal(name),
                }),
                ReactComponent: () => null,
              }),
          )
        }
      }
    }
    return new PluginManager([new ViewsPlugin()])
      .createPluggableElements()
      .configure()
  }

  it('names the type, its group, and what is registered', () => {
    const pm = managerWithViews(['LinearGenomeView', 'DotplotView'])

    expect(() => pm.getViewType('SpreadsheetView')).toThrow(
      /ViewType 'SpreadsheetView' is not registered/,
    )
    // the half that answers "which plugin": a build short one plugin is short
    // that plugin's group of names
    expect(() => pm.getViewType('SpreadsheetView')).toThrow(
      /Registered ViewTypes: DotplotView, LinearGenomeView/,
    )
  })

  it('refuses an element with no name', () => {
    expect(() => managerWithViews([''])).toThrow(
      'cannot add a view with no name',
    )
  })

  // The other way to reach an empty record, and a different bug from a missing
  // plugin: nothing is registered until createPluggableElements() runs
  it('distinguishes a lookup made before createPluggableElements', () => {
    expect(() => new PluginManager([]).getViewType('LinearGenomeView')).toThrow(
      /before createPluggableElements/,
    )
  })
})

function lazyViewPlugin(onExtend: (pm: PluginManager) => void) {
  class LazyPlugin extends Plugin {
    name = 'LazyPlugin'
    install(pm: PluginManager) {
      pm.addViewType(
        () =>
          new ViewType({
            name: 'EagerView',
            stateModel: types.model('EagerView', { type: 'EagerView' }),
            ReactComponent: () => null,
          }),
      )
      pm.addViewType(
        () =>
          new ViewType({
            name: 'LazyView',
            stateModel: () =>
              Promise.resolve(types.model('LazyView', { type: 'LazyView' })),
            ReactComponent: () => null,
          }),
      )
      pm.addDisplayType(
        () =>
          new DisplayType({
            name: 'LazyDisplay',
            stateModel: () =>
              Promise.resolve(
                types.model('LazyDisplay', { type: 'LazyDisplay' }),
              ),
            configSchema: ConfigurationSchema(
              'LazyDisplay',
              {},
              { closed: true },
            ),
            trackType: 'FakeTrack',
            viewType: 'LazyView',
            ReactComponent: () => null,
          }),
      )
      onExtend(pm)
    }
  }
  return new PluginManager([new LazyPlugin()])
}

describe('Core-extendPluggableElement on a lazily registered state model', () => {
  test('a callback that reads and reassigns stateModel runs once the loader resolves', async () => {
    const seen: string[] = []
    const pm = lazyViewPlugin(pm => {
      pm.addToExtensionPoint('Core-extendPluggableElement', (elt, props) => {
        if (props.group === 'view') {
          seen.push(elt.name)
        }
        if (elt.name === 'LazyView') {
          const view = elt as ViewType
          view.stateModel = view.stateModel.views(() => ({
            get extended() {
              return 'yes'
            },
          }))
        }
        return elt
      })
    })
      .createPluggableElements()
      .configure()
    expect(seen).toEqual(['EagerView'])
    const loaded = await pm.getViewType('LazyView').loadStateModel()
    expect(seen).toEqual(['EagerView', 'LazyView'])
    const instance = loaded.create({}) as { extended?: string }
    expect(instance.extended).toBe('yes')
    expect(pm.getViewType('LazyView').stateModel).toBe(loaded)
  })

  test('the point fires once however many times the model is loaded', async () => {
    let fired = 0
    const pm = lazyViewPlugin(pm => {
      pm.addToExtensionPoint('Core-extendPluggableElement', elt => {
        if (elt.name === 'LazyView') {
          fired++
        }
        return elt
      })
    })
      .createPluggableElements()
      .configure()
    const viewType = pm.getViewType('LazyView')
    await Promise.all([viewType.loadStateModel(), viewType.loadStateModel()])
    await viewType.loadStateModel()
    expect(fired).toBe(1)
  })

  test('a callback returning a different element replaces the registered one', async () => {
    const pm = lazyViewPlugin(pm => {
      pm.addToExtensionPoint('Core-extendPluggableElement', elt =>
        elt.name === 'LazyView'
          ? new ViewType({
              name: 'LazyView',
              stateModel: types.model('Replaced', { type: 'LazyView' }),
              ReactComponent: () => null,
            })
          : elt,
      )
    })
      .createPluggableElements()
      .configure()
    const original = pm.getViewType('LazyView')
    const loaded = await original.loadStateModel()
    expect(loaded.name).toBe('Replaced')
    expect(pm.getViewType('LazyView')).not.toBe(original)
    expect(pm.getViewType('LazyView').stateModel).toBe(loaded)
  })
})

describe('preloadSessionTypes', () => {
  test('finds a display under a view-typed prop the key set never named', async () => {
    const pm = lazyViewPlugin(() => {})
      .createPluggableElements()
      .configure()
    const snapshot = {
      views: [
        {
          type: 'EagerView',
          circularView: {
            type: 'LazyView',
            tracks: [
              { type: 'FakeTrack', displays: [{ type: 'LazyDisplay' }] },
            ],
          },
        },
      ],
    }
    expect(pm.unloadedSessionTypes(snapshot).sort()).toEqual([
      'LazyDisplay',
      'LazyView',
    ])
    await pm.preloadSessionTypes(snapshot)
    expect(pm.unloadedSessionTypes(snapshot)).toEqual([])
  })

  test('finds the types a held node names', async () => {
    const pm = lazyViewPlugin(() => {})
      .createPluggableElements()
      .configure()
    const snapshot = {
      views: [],
      heldForMissingPlugins: [
        {
          group: 'display',
          parent: 't1',
          index: 0,
          snapshot: { type: 'LazyDisplay', configuration: 'c1' },
        },
      ],
    }
    expect(pm.unloadedSessionTypes(snapshot)).toEqual(['LazyDisplay'])
    await pm.preloadSessionTypes(snapshot)
    expect(pm.getDisplayType('LazyDisplay').isStateModelLoaded).toBe(true)
  })
})

describe('an unloaded lazy state model', () => {
  test('reading stateModel says what to await', () => {
    const pm = lazyViewPlugin(() => {})
      .createPluggableElements()
      .configure()
    expect(() => pm.getViewType('LazyView').stateModel).toThrow(
      /await getViewType\('LazyView'\).loadStateModel\(\)/,
    )
    expect(() => pm.getDisplayType('LazyDisplay').stateModel).toThrow(
      /await getDisplayType\('LazyDisplay'\).loadStateModel\(\)/,
    )
  })

  test('is left out of the pluggable union until it loads', async () => {
    const pm = lazyViewPlugin(() => {})
      .createPluggableElements()
      .configure()
    const union = pm.pluggableMstType('view', 'stateModel')
    const members = () => getUnionSubtypes(union).map(t => t.name)
    expect(members()).toEqual(['EagerView'])
    await pm.getViewType('LazyView').loadStateModel()
    expect(members()).toEqual(['EagerView', 'LazyView'])
  })

  test('a model extended after it loads replaces the old one in the union', async () => {
    const pm = lazyViewPlugin(() => {})
      .createPluggableElements()
      .configure()
    const union = pm.pluggableMstType('view', 'stateModel')
    const members = () => getUnionSubtypes(union)
    await pm.getViewType('LazyView').loadStateModel()
    const before = members()
    const extended = types.model('LazyViewExtended', { type: 'LazyView' })
    pm.getViewType('LazyView').extendStateModel(() => extended)
    expect(members()).not.toEqual(before)
    expect(members()).toContain(extended)
  })

  test('the member list is not rebuilt while nothing changed', async () => {
    const pm = lazyViewPlugin(() => {})
      .createPluggableElements()
      .configure()
    const union = pm.pluggableMstType('view', 'stateModel')
    await pm.getViewType('LazyView').loadStateModel()
    expect(getUnionSubtypes(union)).toBe(getUnionSubtypes(union))
  })
})

// A display that reads a field every feature adapter serves belongs to more
// than one track type, and `trackType` says so as a list. The one reader is
// `addTrackType`, which attaches the display to each named track.
test('a display naming several track types attaches to each of them', () => {
  const ReactComponent = (() => null) as unknown as AnyReactComponentType
  const pm = new PluginManager([])
  pm.addDisplayType(
    () =>
      new DisplayType({
        name: 'SharedDisplay',
        configSchema: ConfigurationSchema(
          'SharedDisplay',
          {},
          { closed: true },
        ),
        stateModel: types.model('SharedDisplay', {}),
        trackType: ['TrackA', 'TrackB'],
        viewType: 'SomeView',
        ReactComponent,
      }),
  )
  for (const name of ['TrackA', 'TrackB', 'TrackC']) {
    pm.addTrackType(() => {
      const configSchema = ConfigurationSchema(
        name,
        {},
        {
          baseConfiguration: createBaseTrackConfig(pm),
          explicitIdentifier: 'trackId',
        },
      )
      return new TrackType({
        name,
        configSchema,
        stateModel: types.model(name, {}),
      })
    })
  }
  pm.createPluggableElements()
  const displaysOf = (name: string) =>
    pm.getTrackType(name).displayTypes.map(d => d.name)
  expect(displaysOf('TrackA')).toEqual(['SharedDisplay'])
  expect(displaysOf('TrackB')).toEqual(['SharedDisplay'])
  expect(displaysOf('TrackC')).toEqual([])
})

test('a v4 plugin registering a renderer is told renderers are gone', () => {
  class RendererPlugin extends Plugin {
    name = 'RendererPlugin'
    install(pluginManager: PluginManager) {
      ;(
        pluginManager as unknown as {
          addRendererType: (cb: () => unknown) => void
        }
      ).addRendererType(() => ({}))
    }
  }
  expect(() => new PluginManager([new RendererPlugin()])).toThrow(
    /addRendererType was removed in JBrowse 5/,
  )
})

describe('a runtime plugin whose install() throws', () => {
  function viewType(name: string) {
    return new ViewType({
      name,
      stateModel: types.model(name, {
        id: types.optional(types.identifier, name),
        type: types.literal(name),
      }),
      ReactComponent: () => null,
    })
  }
  class EarlierPlugin extends Plugin {
    name = 'EarlierPlugin'
    install(pluginManager: PluginManager) {
      pluginManager.addViewType(() => viewType('EarlierView'))
      pluginManager.addToExtensionPoint('Test-point', (value: string[]) => [
        ...value,
        'earlier',
      ])
    }
  }
  class HalfInstalledPlugin extends Plugin {
    name = 'HalfInstalledPlugin'
    install(pluginManager: PluginManager) {
      pluginManager.addViewType(() => viewType('HalfView'))
      pluginManager.addToExtensionPoint('Test-point', (value: string[]) => [
        ...value,
        'half',
      ])
      pluginManager.addToExtensionPoint('Test-fresh', (value: string) => value)
      pluginManager.addRendererType(() => ({}))
    }
  }
  class LaterPlugin extends Plugin {
    name = 'LaterPlugin'
    install(pluginManager: PluginManager) {
      pluginManager.addViewType(() => viewType('LaterView'))
      pluginManager.addToExtensionPoint('Test-point', (value: string[]) => [
        ...value,
        'later',
      ])
    }
  }
  const earlier = { name: 'Earlier', url: 'https://example.com/earlier.js' }
  const halfInstalled = { name: 'Half', url: 'https://example.com/half.js' }
  const later = { name: 'Later', url: 'https://example.com/later.js' }

  it('costs only that plugin, and leaves nothing it registered', () => {
    const pm = new PluginManager([
      { plugin: new EarlierPlugin(), definition: earlier },
      { plugin: new HalfInstalledPlugin(), definition: halfInstalled },
      { plugin: new LaterPlugin(), definition: later },
    ])
      .createPluggableElements()
      .configure()

    expect(pm.installFailures).toEqual([
      {
        definition: halfInstalled,
        error: expect.objectContaining({
          message: expect.stringMatching(/addRendererType was removed/),
        }),
      },
    ])
    expect(pm.hasPlugin('HalfInstalledPlugin')).toBe(false)
    expect(pm.pluginMetadata.HalfInstalledPlugin).toBeUndefined()
    expect(pm.runtimePluginDefinitions).toEqual([earlier, later])
    const views = pm.getViewElements().map(v => v.name)
    expect(views).toEqual(expect.arrayContaining(['EarlierView', 'LaterView']))
    expect(views).not.toContain('HalfView')
    expect(pm.evaluateExtensionPoint('Test-point', [])).toEqual([
      'earlier',
      'later',
    ])
    expect(pm.extensionPoints.has('Test-fresh')).toBe(false)
  })

  it('still throws for a plugin the build bundles', () => {
    expect(() => new PluginManager([new HalfInstalledPlugin()])).toThrow(
      /addRendererType was removed in JBrowse 5/,
    )
  })
})

describe('a runtime plugin that throws after install()', () => {
  function viewType(name: string) {
    return new ViewType({
      name,
      stateModel: types.model(name, {
        id: types.optional(types.identifier, name),
        type: types.literal(name),
      }),
      ReactComponent: () => null,
    })
  }
  const configured: string[] = []
  class EarlierPlugin extends Plugin {
    name = 'EarlierPlugin'
    install(pluginManager: PluginManager) {
      pluginManager.addViewType(() => viewType('EarlierView'))
      pluginManager.addToExtensionPoint('Test-point', (value: string[]) => [
        ...value,
        'earlier',
      ])
    }
    configure() {
      configured.push('earlier')
    }
  }
  class ThrowingThunkPlugin extends Plugin {
    name = 'ThrowingThunkPlugin'
    install(pluginManager: PluginManager) {
      pluginManager.addViewType(() => viewType('FirstThunkView'))
      pluginManager.addViewType(() => {
        throw new Error('LinearGenomeViewPlugin exports are undefined')
      })
      pluginManager.addViewType(() => {
        throw new Error('a second broken thunk')
      })
      pluginManager.addToExtensionPoint('Test-point', (value: string[]) => [
        ...value,
        'thunk',
      ])
    }
    configure() {
      configured.push('thunk')
    }
  }
  class ThrowingConfigurePlugin extends Plugin {
    name = 'ThrowingConfigurePlugin'
    install(pluginManager: PluginManager) {
      pluginManager.addViewType(() => viewType('ConfigureView'))
    }
    configure() {
      throw new Error('no root model to read')
    }
  }
  class LaterPlugin extends Plugin {
    name = 'LaterPlugin'
    install(pluginManager: PluginManager) {
      pluginManager.addViewType(() => viewType('LaterView'))
      pluginManager.addToExtensionPoint('Test-point', (value: string[]) => [
        ...value,
        'later',
      ])
    }
    configure() {
      configured.push('later')
    }
  }
  const earlier = { name: 'Earlier', url: 'https://example.com/earlier.js' }
  const thunk = { name: 'Thunk', url: 'https://example.com/thunk.js' }
  const configure = { name: 'Configure', url: 'https://example.com/conf.js' }
  const later = { name: 'Later', url: 'https://example.com/later.js' }

  beforeEach(() => {
    configured.length = 0
  })

  it('reports each one once, naming it, and costs no other plugin', () => {
    const pm = new PluginManager([
      { plugin: new EarlierPlugin(), definition: earlier },
      { plugin: new ThrowingThunkPlugin(), definition: thunk },
      { plugin: new ThrowingConfigurePlugin(), definition: configure },
      { plugin: new LaterPlugin(), definition: later },
    ])
      .createPluggableElements()
      .configure()

    expect(pm.installFailures).toEqual([
      {
        definition: thunk,
        error: expect.objectContaining({
          message: expect.stringMatching(
            /^plugin ThrowingThunkPlugin failed while creating its elements: LinearGenomeViewPlugin exports are undefined$/,
          ),
          cause: expect.objectContaining({
            message: 'LinearGenomeViewPlugin exports are undefined',
          }),
        }),
      },
      {
        definition: configure,
        error: expect.objectContaining({
          message: expect.stringMatching(
            /^plugin ThrowingConfigurePlugin failed while configuring: no root model to read$/,
          ),
        }),
      },
    ])
    expect(configured).toEqual(['earlier', 'later'])
    expect(pm.configured).toBe(true)
    const views = pm.getViewElements().map(v => v.name)
    expect(views).toEqual(
      expect.arrayContaining([
        'EarlierView',
        'FirstThunkView',
        'ConfigureView',
        'LaterView',
      ]),
    )
    expect(pm.evaluateExtensionPoint('Test-point', [])).toEqual([
      'earlier',
      'thunk',
      'later',
    ])
  })

  it('still throws for a thunk in a plugin the build bundles', () => {
    expect(() =>
      new PluginManager([
        new EarlierPlugin(),
        new ThrowingThunkPlugin(),
      ]).createPluggableElements(),
    ).toThrow(
      new AggregateError(
        [],
        'Errors during pluggable element creation: Error: LinearGenomeViewPlugin exports are undefined; Error: a second broken thunk',
      ),
    )
  })

  it('still throws for configure() in a plugin the build bundles', () => {
    const pm = new PluginManager([
      new ThrowingConfigurePlugin(),
    ]).createPluggableElements()
    expect(() => pm.configure()).toThrow('no root model to read')
  })
})

test('a runtime plugin that throws an error with no message is reported by its type', () => {
  class BlankPlugin extends Plugin {
    name = 'BlankPlugin'
    configure() {
      throw Object.assign(new TypeError('cleared below'), { message: '' })
    }
  }
  const pm = new PluginManager([
    {
      plugin: new BlankPlugin(),
      definition: { name: 'Blank', url: 'https://example.com/blank.js' },
    },
  ])
    .createPluggableElements()
    .configure()

  expect(pm.installFailures).toEqual([
    expect.objectContaining({
      error: expect.objectContaining({
        message: 'plugin BlankPlugin failed while configuring: TypeError',
      }),
    }),
  ])
})

test("a loaded record's home is in the plugin's metadata", () => {
  class HomedPlugin extends Plugin {
    name = 'HomedPlugin'
  }
  const pm = new PluginManager(
    runtimePluginRecords([
      {
        plugin: HomedPlugin,
        definition: { name: 'Homed', url: 'https://example.com/homed.js' },
        home: 'permanent',
      },
    ]),
  )

  expect(pm.pluginMetadata.HomedPlugin).toMatchObject({ home: 'permanent' })
})

describe('two runtime plugins sharing a class name', () => {
  class TemplatePlugin extends Plugin {
    name = 'TemplatePlugin'
  }

  it('installs both when their definitions name different plugins, the later under its own', () => {
    const first = { name: 'Template', url: 'https://example.com/a.js' }
    const second = { name: 'AlphaGenome', url: 'https://example.com/b.js' }
    const pm = new PluginManager([
      { plugin: new TemplatePlugin(), definition: first },
      { plugin: new TemplatePlugin(), definition: second },
    ])

    expect(pm.installFailures).toEqual([])
    expect(pm.runtimePluginDefinitions).toEqual([first, second])
    expect(pm.pluginMetadata.TemplatePlugin?.url).toBe(first.url)
    expect(pm.getPlugin('AlphaGenome')).toBe(pm.plugins.at(-1))
    expect(pm.pluginMetadata.AlphaGenome?.url).toBe(second.url)
  })

  it('leaves out a second copy of the later plugin', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const second = { name: 'AlphaGenome', url: 'https://example.com/b.js' }
    const pm = new PluginManager([
      {
        plugin: new TemplatePlugin(),
        definition: { name: 'Template', url: 'https://example.com/a.js' },
      },
      { plugin: new TemplatePlugin(), definition: second },
      { plugin: new TemplatePlugin(), definition: second },
    ])

    expect(pm.runtimePluginDefinitions).toHaveLength(2)
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('already installed'),
    )
    warn.mockRestore()
  })

  it('stays a console warning when one definition has no name to compare', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const pm = new PluginManager([
      {
        plugin: new TemplatePlugin(),
        definition: { name: 'MsaView', url: 'https://example.com/a.js' },
      },
      {
        plugin: new TemplatePlugin(),
        definition: { esmUrl: 'https://example.com/b.js' },
      },
    ])

    expect(pm.installFailures).toEqual([])
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('already installed'),
    )
    warn.mockRestore()
  })

  it('stays a console warning when the installed copy is one the build bundles', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const pm = new PluginManager([
      new TemplatePlugin(),
      {
        plugin: new TemplatePlugin(),
        definition: { name: 'Template', url: 'https://example.com/a.js' },
      },
    ])

    expect(pm.installFailures).toEqual([])
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('already installed'),
    )
    warn.mockRestore()
  })
})
