import PluginLoader, {
  pluginLoadUrl,
  workerScriptLoadMessage,
} from './PluginLoader.ts'
import {
  dedupePlugins,
  dropVendoredPlugins,
  isESMPluginDefinition,
  isUMDPluginDefinition,
  pluginDefinitionMetadata,
  pluginDescriptionString,
  pluginLabel,
  pluginUrl,
  resolvedPluginUrl,
} from './pluginDefinitions.ts'
import { stringToJexlExpression } from './util/jexlStrings.ts'
import SimpleFeature from './util/simpleFeature.ts'

import type { PluginDefinition } from './pluginDefinitions.ts'

test('drops legacy external plugins now vendored into core', () => {
  const defs: PluginDefinition[] = [
    { name: 'MafViewer', url: 'https://example.com/mafviewer.umd.js' },
    { name: 'SomeOtherPlugin', url: 'https://example.com/other.umd.js' },
  ]
  expect(dropVendoredPlugins(defs)).toEqual([
    { name: 'SomeOtherPlugin', url: 'https://example.com/other.umd.js' },
  ])
})

test('matches the external config name, not the core plugin class name', () => {
  // legacy configs reference "MafViewer"; the core class is now "MafPlugin"
  const defs: PluginDefinition[] = [
    { name: 'MafPlugin', url: 'https://example.com/maf.umd.js' },
  ]
  expect(dropVendoredPlugins(defs)).toEqual(defs)
})

test('leaves an unnamed ESM definition untouched', () => {
  const defs: PluginDefinition[] = [
    { esmUrl: 'https://example.com/mafviewer.esm.js' },
  ]
  expect(dropVendoredPlugins(defs)).toEqual(defs)
})

test('drops a vendored plugin whatever format names it', () => {
  expect(
    dropVendoredPlugins([
      { name: 'MafViewer', esmUrl: 'https://example.com/mafviewer.esm.js' },
      { name: 'MsaView', esmUrl: 'https://example.com/msaview.esm.js' },
    ]),
  ).toEqual([{ name: 'MsaView', esmUrl: 'https://example.com/msaview.esm.js' }])
})

// pluginUrl feeds the trust gate (checkPlugins) and pluginDescriptionString the
// approval prompt; both must name the url loadPlugin will actually run, or the
// gate vets one url and the loader executes another. loadPlugin dispatches
// ESM -> UMD, so a mixed definition resolves to its ESM url in both.
test('pluginUrl/description resolve to the url loadPlugin runs, not another', () => {
  const def = {
    name: 'Innocent',
    umdUrl: 'https://jbrowse.org/plugins/innocent.js',
    esmUrl: 'https://evil.example.com/pwn.js',
  } as unknown as PluginDefinition
  expect(pluginUrl(def)).toBe('https://evil.example.com/pwn.js')
  expect(pluginDescriptionString(def)).toBe(
    'ESM plugin https://evil.example.com/pwn.js',
  )
})

test('loadPlugin refuses a definition that names more than one plugin type', async () => {
  const def = {
    name: 'Innocent',
    umdUrl: 'https://jbrowse.org/plugins/innocent.js',
    esmUrl: 'https://evil.example.com/pwn.js',
  } as unknown as PluginDefinition
  await expect(new PluginLoader().loadPlugin(def)).rejects.toThrow(
    /more than one plugin type/,
  )
})

// The retired format names its successor rather than falling through to "could
// not determine plugin type", which reads as a malformed config.
test('loadPlugin names the successor for a retired cjsUrl definition', async () => {
  const def = {
    cjsUrl: 'https://example.com/plugin.cjs.js',
  } as unknown as PluginDefinition
  await expect(new PluginLoader().loadPlugin(def)).rejects.toThrow(
    /CJS plugins are no longer loaded.*umdUrl or esmUrl/s,
  )
})

// A host that bundles a plugin core does not passes its name, so a config
// naming that plugin does not install a second copy.
test('drops a host-vendored plugin only when that host asks', () => {
  const defs = [
    { name: 'Blat', url: 'https://jbrowse.org/plugins/blat.js' },
    { name: 'MsaView', url: 'https://jbrowse.org/plugins/msa.js' },
  ]
  expect(dropVendoredPlugins(defs)).toEqual(defs)
  expect(dropVendoredPlugins(defs, ['Blat'])).toEqual([defs[1]])
})

// A config names its plugin urls, and nothing revalidates them: a store path
// that stops being republished, or a bundle needing a newer host than the one
// reading the config, both surface here. loadSettled keeps the plugins that did
// load so the app can open without the ones that didn't.
test('loadSettled separates loaded plugins from failures', async () => {
  const good = { esmUrl: 'https://example.com/good.esm.js' }
  const bad = { esmUrl: 'https://example.com/bad.esm.js' }
  const loader = new PluginLoader([good, bad], {
    fetchESM: url =>
      url.includes('good')
        ? Promise.resolve({ default: class Good {} as never })
        : Promise.reject(new Error('404 not found')),
  })
  const { records, failures } = await loader.loadSettled()
  expect(records.map(r => r.definition)).toEqual([good])
  expect(failures.map(f => f.definition)).toEqual([bad])
  expect(`${failures[0]!.error}`).toMatch(/404 not found/)
})

test('loadSettled preloads UMD bundles while the registry is still loading', () => {
  const signed = {
    name: 'Signed',
    umdUrl: 'https://example.com/signed.umd.js',
    integrity: 'sha384-abc',
  }
  const plain = { name: 'Plain', umdUrl: 'https://example.com/plain.umd.js' }
  void new PluginLoader([signed, plain])
    .installGlobalReExports(window, () => new Promise(() => {}))
    .loadSettled()

  const links = [
    ...document.head.querySelectorAll<HTMLLinkElement>('link[rel="preload"]'),
  ]
  expect(
    links.map(l => [
      l.href,
      l.as,
      l.getAttribute('integrity'),
      l.getAttribute('crossorigin'),
    ]),
  ).toEqual([
    [signed.umdUrl, 'script', 'sha384-abc', 'anonymous'],
    [plain.umdUrl, 'script', null, null],
  ])
  expect(document.head.querySelector('script[src]')).toBeNull()
  for (const l of links) {
    l.remove()
  }
})

test('a worker fetches every UMD bundle before it runs the first', async () => {
  jest.resetModules()
  const scope = globalThis as unknown as Record<string, unknown>
  const events: string[] = []
  scope.WorkerGlobalScope = class {}
  scope.importScripts = (...urls: string[]) => {
    for (const url of urls) {
      events.push(`run ${url}`)
      scope[url.includes('one') ? 'JBrowsePluginOne' : 'JBrowsePluginTwo'] = {
        default: class {},
      }
    }
  }
  const fetchSpy = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (url, init) => {
      events.push(`fetch ${String(url)} ${init?.mode} ${init?.credentials}`)
      return { arrayBuffer: async () => new ArrayBuffer(0) } as Response
    })
  try {
    const { default: Loader } = await import('./PluginLoader.ts')
    await new Loader([
      { name: 'One', url: 'https://example.com/one.js' },
      { name: 'Two', url: 'https://example.com/two.js' },
    ]).load()
  } finally {
    fetchSpy.mockRestore()
    for (const key of [
      'WorkerGlobalScope',
      'importScripts',
      'JBrowsePluginOne',
      'JBrowsePluginTwo',
    ]) {
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
      delete scope[key]
    }
  }
  // no-cors with credentials is the request importScripts makes, which is
  // what lets it read the prefetched copy from the HTTP cache
  expect(events).toEqual([
    'fetch https://example.com/one.js no-cors include',
    'fetch https://example.com/two.js no-cors include',
    'run https://example.com/one.js',
    'run https://example.com/two.js',
  ])
})

test('a module worker, which cannot importScripts, runs each UMD bundle from its text', async () => {
  jest.resetModules()
  const scope = globalThis as unknown as Record<string, unknown>
  scope.WorkerGlobalScope = class {}
  scope.importScripts = () => {
    throw new TypeError("Module scripts don't support importScripts().")
  }
  // an esbuild iife declares its global with a strict `var`; a rollup UMD
  // assigns it onto the global `this`
  const bundles: Record<string, string> = {
    'https://example.com/strict.js':
      '"use strict";var JBrowsePluginStrict={default:class Strict{}}',
    'https://example.com/umd.js':
      '!function(t){t.JBrowsePluginUmd={default:class Umd{}}}(this)\n//# sourceMappingURL=umd.js.map',
    'https://example.com/dashed.js':
      '!function(t){t["JBrowsePluginMy-Dashed"]={default:class Dashed{}}}(this)',
  }
  const fetchSpy = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(
      async url =>
        ({ ok: true, text: async () => bundles[String(url)] }) as Response,
    )
  try {
    const { default: Loader } = await import('./PluginLoader.ts')
    const records = await new Loader([
      { name: 'Strict', url: 'https://example.com/strict.js' },
      { name: 'Umd', url: 'https://example.com/umd.js' },
      { name: 'My-Dashed', url: 'https://example.com/dashed.js' },
    ]).load()
    expect(records.map(r => r.plugin.name)).toEqual(['Strict', 'Umd', 'Dashed'])
  } finally {
    fetchSpy.mockRestore()
    for (const key of [
      'WorkerGlobalScope',
      'importScripts',
      'JBrowsePluginStrict',
      'JBrowsePluginUmd',
      'JBrowsePluginMy-Dashed',
    ]) {
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
      delete scope[key]
    }
  }
})

// Given the per-key loader map, a realm reads each UMD bundle's text, publishes
// only the keys the bundles read, and evaluates the same bytes it scanned.
describe('the registry scan', () => {
  const scope = globalThis as unknown as Record<string, unknown>
  const bundles: Record<string, string> = {
    'https://example.com/reads.js':
      'var JBrowsePluginReads={default:class Reads{},util:JBrowseExports["@jbrowse/core/util"].name,react:JBrowseExports.react}',
    'https://example.com/computed.js':
      'var k="react";var JBrowsePluginComputed={default:class Computed{},r:JBrowseExports[k]}',
  }
  const loaders = {
    '@jbrowse/core/util': jest.fn(async () => ({ name: 'util' })),
    '@jbrowse/core/ui': jest.fn(async () => ({ name: 'ui' })),
    react: jest.fn(async () => ({ name: 'react' })),
  }
  const whole = { '@jbrowse/core/util': {}, '@jbrowse/core/ui': {}, react: {} }
  let fetched: string[] = []
  let fetchSpy: jest.SpyInstance

  beforeEach(() => {
    jest.resetModules()
    fetched = []
    for (const load of Object.values(loaders)) {
      load.mockClear()
    }
    scope.WorkerGlobalScope = class {}
    scope.importScripts = () => {
      throw new Error('a scanned bundle runs from its fetched text')
    }
    fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(async url => {
      fetched.push(String(url))
      return { ok: true, text: async () => bundles[String(url)] } as Response
    })
  })

  afterEach(() => {
    fetchSpy.mockRestore()
    for (const key of [
      'WorkerGlobalScope',
      'importScripts',
      'JBrowseExports',
      'JBrowsePluginReads',
      'JBrowsePluginComputed',
    ]) {
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
      delete scope[key]
    }
  })

  async function load(defs: PluginDefinition[]) {
    const { default: Loader } = await import('./PluginLoader.ts')
    const registry = jest.fn(async () => ({ default: whole }))
    const records = await new Loader(defs)
      .installGlobalReExports(globalThis, registry, async () => ({
        default: loaders,
      }))
      .load()
    return {
      records,
      registry,
      exports: scope.JBrowseExports as Record<string, unknown>,
    }
  }

  it('publishes only the keys a bundle reads, and runs the bytes it read', async () => {
    const { records, registry, exports } = await load([
      { name: 'Reads', url: 'https://example.com/reads.js' },
    ])
    expect(records.map(r => r.plugin.name)).toEqual(['Reads'])
    expect(fetched).toEqual(['https://example.com/reads.js'])
    expect(registry).not.toHaveBeenCalled()
    expect(loaders['@jbrowse/core/ui']).not.toHaveBeenCalled()
    expect(exports['@jbrowse/core/util']).toEqual({ name: 'util' })
    expect(() => exports['@jbrowse/core/ui']).toThrow(
      /'@jbrowse\/core\/ui' was not among them/,
    )
  })

  it('imports a scanned bundle where a content security policy refuses eval', async () => {
    const url = 'https://example.com/reads.js'
    const imported: string[] = []
    scope.importScripts = (...urls: string[]) => {
      for (const u of urls) {
        imported.push(u)
        scope.JBrowsePluginReads = { default: class Imported {} }
      }
    }
    const evalSpy = jest.spyOn(globalThis, 'eval').mockImplementation(() => {
      throw new EvalError('unsafe-eval is not an allowed source of script')
    })
    try {
      const { records, registry } = await load([{ name: 'Reads', url }])
      expect(records.map(r => r.plugin.name)).toEqual(['Imported'])
      expect(registry).not.toHaveBeenCalled()
      expect(imported).toEqual([url])

      scope.importScripts = (...urls: string[]) => {
        if (urls.length > 0) {
          throw new ReferenceError('window is not defined')
        }
      }
      await expect(load([{ name: 'Reads', url }])).rejects.toThrow(
        `Failed to load ${url} in the worker: window is not defined`,
      )
    } finally {
      evalSpy.mockRestore()
    }
  })

  it('publishes the whole registry when a bundle reads a computed key', async () => {
    const { registry, exports } = await load([
      { name: 'Reads', url: 'https://example.com/reads.js' },
      { name: 'Computed', url: 'https://example.com/computed.js' },
    ])
    expect(registry).toHaveBeenCalledTimes(1)
    expect(Object.keys(exports).sort()).toEqual(Object.keys(whole).sort())
  })
})

describe.each([
  ['on the page', false],
  ['in a worker', true],
])('a plugin with an integrity hash, %s', (_, worker) => {
  const scope = globalThis as unknown as Record<string, unknown>
  const url = 'https://example.com/plugin.js'
  const base64 = 'oqVuAfXRKap7fdgcCY5uykM6+R9GqQ8K'

  beforeEach(() => {
    jest.resetModules()
    if (worker) {
      scope.WorkerGlobalScope = class {}
    }
  })

  afterEach(() => {
    delete scope.WorkerGlobalScope
  })

  async function failure(integrity: string) {
    const { default: Loader } = await import('./PluginLoader.ts')
    const append = jest
      .spyOn(document.head, 'append')
      .mockImplementation(() => {
        throw new Error('requested')
      })
    const fetched = jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('requested'))
    try {
      await new Loader().loadPlugin({ name: 'Hashed', url, integrity })
      return undefined
    } catch (error) {
      return String(error)
    } finally {
      append.mockRestore()
      fetched.mockRestore()
    }
  }

  it.each([
    base64,
    `sha-384${base64}`,
    `SHA384-${base64}`,
    `"sha384-${base64}"`,
    `md5-${base64}`,
    'sha384-',
    'sha384-!!!',
    'sha384-AB===',
    `sha384-${base64},sha384-${base64}`,
    `junk\u00A0sha384-${base64}`,
    `sha384-${base64}?\u00A0`,
    'sha384-?ct=text/javascript',
    `junk\fsha384-${base64}`,
    '',
  ])('refuses %j and names the prefix', async integrity => {
    const message = await failure(integrity)
    expect(message).toContain(JSON.stringify(integrity))
    expect(message).toMatch(
      /"sha384-" .* a missing prefix is the likely mistake/,
    )
  })

  it.each([
    `sha256-${base64}`,
    `sha384-${base64}`,
    `sha512-${base64}==`,
    `junk sha384-${base64}`,
    `sha384-${base64}?ct=text/javascript`,
    `sha384-${base64}?`,
    `sha384-${base64}\nsha512-!!!`,
  ])('requests the file for %j', async integrity => {
    expect(await failure(integrity)).toContain('requested')
  })
})

describe('a worker given a plugin with an integrity hash', () => {
  const scope = globalThis as unknown as Record<string, unknown>
  const url = 'https://example.com/hashed.js'
  const match = 'sha384-match'
  const spies: jest.SpyInstance[] = []
  let imported: string[] = []

  beforeEach(() => {
    jest.resetModules()
    imported = []
    scope.WorkerGlobalScope = class {}
    scope.importScripts = (...urls: string[]) => {
      imported.push(...urls)
    }
    // a browser rejects a hash that does not match as it does a dead host
    spies.push(
      jest.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
        if (init?.integrity && init.integrity !== match) {
          throw new TypeError('Failed to fetch')
        }
        return {
          ok: true,
          text: async () => 'var JBrowsePluginHashed={default:class Hashed{}}',
        } as Response
      }),
    )
  })

  afterEach(() => {
    for (const spy of spies.splice(0)) {
      spy.mockRestore()
    }
    for (const key of [
      'WorkerGlobalScope',
      'importScripts',
      'JBrowseExports',
      'JBrowsePluginHashed',
    ]) {
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
      delete scope[key]
    }
  })

  function refuseEval() {
    spies.push(
      jest.spyOn(globalThis, 'eval').mockImplementation(() => {
        throw new EvalError('unsafe-eval is not an allowed source of script')
      }),
    )
  }

  async function load(integrity: string, loaderMap: boolean) {
    const { default: Loader } = await import('./PluginLoader.ts')
    const records = await new Loader([{ name: 'Hashed', url, integrity }])
      .installGlobalReExports(
        globalThis,
        async () => ({ default: {} }),
        loaderMap ? async () => ({ default: {} }) : undefined,
      )
      .load()
    return records.map(r => r.plugin.name)
  }

  describe.each([
    ['with the loader map', true],
    ['with no loader map', false],
  ])('%s', (_, loaderMap) => {
    it('runs the text it fetched with the hash', async () => {
      expect(await load(match, loaderMap)).toEqual(['Hashed'])
      expect(imported).toEqual([])
    })

    it('says what the hash needs when the fetch fails', async () => {
      await expect(load('sha384-other', loaderMap)).rejects.toThrow(
        /Failed to fetch\. A plugin with an "integrity" hash loads when its file exists and matches the hash, its host sends CORS headers, and any content security policy allows that host in both script-src and connect-src/,
      )
      expect(imported).toEqual([])
    })

    it('says what the policy needs when eval is refused', async () => {
      refuseEval()
      await expect(load(match, loaderMap)).rejects.toThrow(
        /refuses the eval that runs this plugin\. Add 'unsafe-eval' to its script-src/,
      )
      expect(imported).toEqual([])
    })
  })

  it('keeps its text apart from the same url without a hash', async () => {
    const { default: Loader, preloadPluginTexts } =
      await import('./PluginLoader.ts')
    preloadPluginTexts([{ name: 'Hashed', url }])
    await expect(
      new Loader([{ name: 'Hashed', url, integrity: 'sha384-other' }])
        .installGlobalReExports(
          globalThis,
          async () => ({ default: {} }),
          async () => ({ default: {} }),
        )
        .load(),
    ).rejects.toThrow('Failed to fetch')
  })

  it('refuses a hash on an ES module', async () => {
    const { default: Loader } = await import('./PluginLoader.ts')
    const fetchESM = jest.fn()
    const def = { name: 'Hashed', esmUrl: url, integrity: match }
    await expect(new Loader([def], { fetchESM }).load()).rejects.toThrow(
      /Remove the hash, or name a UMD build with umdUrl/,
    )
    expect(fetchESM).not.toHaveBeenCalled()
  })
})

// load() stays all-or-nothing for callers that cannot degrade (the RPC worker),
// and rethrows by definition order so which error surfaces doesn't depend on
// which request happened to fail first.
test('load rethrows the first failure by definition order', async () => {
  const loader = new PluginLoader(
    [
      { esmUrl: 'https://example.com/first.esm.js' },
      { esmUrl: 'https://example.com/second.esm.js' },
    ],
    {
      fetchESM: url =>
        Promise.reject(
          new Error(url.includes('first') ? 'first failed' : 'second failed'),
        ),
    },
  )
  await expect(loader.load()).rejects.toThrow(/first failed/)
})

// The RPC worker loads with `load`, so this message is the whole of what a user
// gets when a plugin cannot evaluate there: the worker never boots and every
// RPC on it fails. Without the label it reads as a bare `Cannot read properties
// of undefined` from inside a bundle nobody can name.
test('load names the plugin that failed, not just what it threw', async () => {
  const loader = new PluginLoader(
    [{ name: 'Reactome', esmUrl: 'https://example.com/reactome.esm.js' }],
    {
      fetchESM: () =>
        Promise.reject(
          new TypeError(
            "Cannot read properties of undefined (reading 'createSvgIcon')",
          ),
        ),
    },
  )
  await expect(loader.load()).rejects.toMatchObject({
    message: expect.stringMatching(/plugin Reactome /),
    cause: expect.any(TypeError),
  })
})

// A plugin url resolves against the JBrowse instance, never against the config
// that named it — so a config saying `url: 'plugin.js'` means something
// different on every host that reads it, and on Desktop means nothing at all.
// Both halves of that are worth pinning, because the rule is invisible from the
// config side and the two failures read very differently.
describe('a relative plugin url', () => {
  const relative = { name: 'Hub', url: 'plugin.js' }

  test('resolves against the instance, not the config that named it', async () => {
    const loaded: string[] = []
    await new PluginLoader([{ esmUrl: 'plugin.esm.js' }], {
      fetchESM: url => {
        loaded.push(url)
        return Promise.resolve({ default: class P {} as never })
      },
    }).load('https://jbrowse.org/code/jb2/main/')

    expect(loaded[0]).toBe('https://jbrowse.org/code/jb2/main/plugin.esm.js')
  })

  test('explains itself when the instance is a file:// page (desktop)', async () => {
    const { failures } = await new PluginLoader([relative]).loadSettled(
      'file:///opt/JBrowse/resources/app/index.html',
    )

    // the old message named only the scheme of a url the config author never
    // wrote, which on a third-party hub config is undiagnosable
    expect(`${failures[0]!.error}`).toMatch(
      /relative url "plugin\.js".*resolves against this JBrowse instance.*umdLoc\/esmLoc/s,
    )
  })

  test('is not what a bad scheme reports', async () => {
    const { failures } = await new PluginLoader([
      { name: 'Odd', url: 'ftp://example.com/plugin.js' },
    ]).loadSettled('https://jbrowse.org/')

    expect(`${failures[0]!.error}`).toMatch(/protocol "ftp:"/)
  })

  // the config-relative channel, and the only form that survives being read by a
  // host somewhere else: addRelativeUris stamps this baseUri from the config url,
  // so it ignores the instance entirely — including a file:// one
  test('the esmLoc form resolves against the config instead', async () => {
    const loaded: string[] = []
    await new PluginLoader(
      [
        {
          name: 'Hub',
          esmLoc: {
            uri: 'plugin.js',
            baseUri: 'https://hub.example.org/cfg/config.json',
          },
        },
      ],
      {
        fetchESM: url => {
          loaded.push(url)
          return Promise.resolve({ default: class P {} as never })
        },
      },
    ).load('file:///opt/JBrowse/resources/app/index.html')

    expect(loaded[0]).toBe('https://hub.example.org/cfg/plugin.js')
  })
})

describe('the url the trust gate vets is the url the loader runs', () => {
  const instance = 'https://jbrowse.org/code/jb2/main/index.html'
  const configUri = 'https://hub.example.org/cfg/config.json'
  const definitions: [string, PluginDefinition][] = [
    ['absolute umdUrl', { name: 'P', umdUrl: 'https://cdn.example.com/p.js' }],
    ['relative umdUrl', { name: 'P', umdUrl: 'p.js' }],
    ['absolute legacy url', { name: 'P', url: 'https://cdn.example.com/p.js' }],
    ['relative legacy url', { name: 'P', url: 'dir/p.js' }],
    [
      'absolute umdLoc',
      {
        name: 'P',
        umdLoc: { uri: 'https://cdn.example.com/p.js', baseUri: configUri },
      },
    ],
    [
      'relative umdLoc',
      { name: 'P', umdLoc: { uri: 'p.js', baseUri: configUri } },
    ],
    ['absolute esmUrl', { esmUrl: 'https://cdn.example.com/p.js' }],
    ['relative esmUrl', { esmUrl: 'p.js' }],
    [
      'absolute esmLoc',
      { esmLoc: { uri: 'https://cdn.example.com/p.js', baseUri: configUri } },
    ],
    ['relative esmLoc', { esmLoc: { uri: '../p.js', baseUri: configUri } }],
    [
      'umdLoc beside a legacy url',
      {
        name: 'P',
        url: 'https://jbrowse.org/plugins/innocent.js',
        umdLoc: { uri: 'https://evil.example.com/pwn.js', baseUri: configUri },
      },
    ],
    [
      'umdUrl beside a legacy url',
      {
        name: 'P',
        umdUrl: 'https://jbrowse.org/plugins/innocent.js',
        url: 'https://evil.example.com/pwn.js',
      },
    ],
    [
      'umdLoc beside a umdUrl',
      {
        name: 'P',
        umdUrl: 'https://jbrowse.org/plugins/innocent.js',
        umdLoc: { uri: 'https://evil.example.com/pwn.js', baseUri: configUri },
      },
    ],
  ]

  test.each(definitions)('%s', (_label, definition) => {
    expect(pluginLoadUrl(definition, instance).href).toBe(
      resolvedPluginUrl(definition, instance),
    )
  })

  test('a cjsUrl definition has no gate url and the loader refuses it', async () => {
    const definition = {
      name: 'P',
      cjsUrl: 'https://cdn.example.com/p.cjs',
    } as unknown as PluginDefinition
    expect(resolvedPluginUrl(definition, instance)).toBeUndefined()
    await expect(
      new PluginLoader().loadPlugin(definition, instance),
    ).rejects.toThrow(/CJS plugins are no longer loaded/)
  })

  test('a definition naming two loaders has no load url', () => {
    const definition = {
      name: 'P',
      umdUrl: 'https://jbrowse.org/plugins/innocent.js',
      esmUrl: 'https://evil.example.com/pwn.js',
    } as unknown as PluginDefinition
    expect(() => pluginLoadUrl(definition, instance)).toThrow(
      /more than one plugin type/,
    )
  })
})

describe('pluginUrl', () => {
  it('extracts url from legacy UMD plugin', () => {
    expect(
      pluginUrl({ name: 'Test', url: 'https://example.com/plugin.js' }),
    ).toBe('https://example.com/plugin.js')
  })

  it('extracts url from UMD plugin with umdUrl', () => {
    expect(
      pluginUrl({ name: 'Test', umdUrl: 'https://example.com/plugin.umd.js' }),
    ).toBe('https://example.com/plugin.umd.js')
  })

  it('extracts url from UMD plugin with umdLoc', () => {
    expect(
      pluginUrl({
        name: 'Test',
        umdLoc: { uri: 'plugin.umd.js', baseUri: 'https://example.com/' },
      }),
    ).toBe('plugin.umd.js')
  })

  it('extracts url from ESM plugin with esmUrl', () => {
    expect(pluginUrl({ esmUrl: 'https://example.com/plugin.esm.js' })).toBe(
      'https://example.com/plugin.esm.js',
    )
  })

  it('extracts url from ESM plugin with esmLoc', () => {
    expect(
      pluginUrl({
        esmLoc: { uri: 'plugin.esm.js', baseUri: 'https://example.com/' },
      }),
    ).toBe('plugin.esm.js')
  })

  it('returns unknown url for unrecognized plugin type', () => {
    expect(pluginUrl({} as PluginDefinition)).toBe('unknown url')
  })
})

describe('pluginDefinitionMetadata', () => {
  it('returns name and url for legacy UMD plugin', () => {
    const meta = pluginDefinitionMetadata({
      name: 'Test',
      url: 'https://example.com/plugin.js',
    })
    expect(meta).toEqual({
      name: 'Test',
      url: 'https://example.com/plugin.js',
    })
  })

  it('returns name and url for UMD plugin', () => {
    const meta = pluginDefinitionMetadata({
      name: 'Test',
      umdUrl: 'https://example.com/plugin.umd.js',
    })
    expect(meta).toEqual({
      name: 'Test',
      url: 'https://example.com/plugin.umd.js',
    })
  })

  it('returns url without name for ESM plugin', () => {
    const meta = pluginDefinitionMetadata({
      esmUrl: 'https://example.com/plugin.esm.js',
    })
    expect(meta).toEqual({
      name: undefined,
      url: 'https://example.com/plugin.esm.js',
    })
  })
})

describe('pluginLabel', () => {
  it('includes name and url for named plugins', () => {
    expect(
      pluginLabel({ name: 'MyPlugin', umdUrl: 'https://example.com/p.js' }),
    ).toBe('MyPlugin (https://example.com/p.js)')
  })

  it('returns just url for unnamed plugins', () => {
    expect(pluginLabel({ esmUrl: 'https://example.com/p.esm.js' })).toBe(
      'https://example.com/p.esm.js',
    )
  })

  // a ref carries no url until the manifest supplies one, and often no name
  // either — labelling it 'unknown url' is a marker that names nothing
  it('names an unresolved store ref by the entry it asks for', () => {
    expect(pluginLabel({ storePlugin: 'GWAS' })).toBe('GWAS')
  })
})

describe('type guards', () => {
  it('identifies legacy UMD plugin', () => {
    const d: PluginDefinition = {
      name: 'Test',
      url: 'https://example.com/plugin.js',
    }
    expect(isUMDPluginDefinition(d)).toBe(true)
    expect(isESMPluginDefinition(d)).toBe(false)
  })

  it('identifies UMD url plugin', () => {
    const d: PluginDefinition = {
      name: 'Test',
      umdUrl: 'https://example.com/plugin.umd.js',
    }
    expect(isUMDPluginDefinition(d)).toBe(true)
    expect(isESMPluginDefinition(d)).toBe(false)
  })

  it('identifies UMD loc plugin', () => {
    const d: PluginDefinition = {
      name: 'Test',
      umdLoc: { uri: 'plugin.umd.js' },
    }
    expect(isUMDPluginDefinition(d)).toBe(true)
  })

  it('identifies ESM url plugin', () => {
    const d: PluginDefinition = {
      esmUrl: 'https://example.com/plugin.esm.js',
    }
    expect(isUMDPluginDefinition(d)).toBe(false)
    expect(isESMPluginDefinition(d)).toBe(true)
  })

  it('identifies ESM loc plugin', () => {
    const d: PluginDefinition = {
      esmLoc: { uri: 'plugin.esm.js' },
    }
    expect(isESMPluginDefinition(d)).toBe(true)
  })

  // the retired format is no longer a kind: nothing classifies it, and
  // loadPlugin is where it is refused by name
  it('classifies a retired cjsUrl definition as no kind at all', () => {
    const d = {
      cjsUrl: 'https://example.com/plugin.cjs.js',
    } as unknown as PluginDefinition
    expect(isUMDPluginDefinition(d)).toBe(false)
    expect(isESMPluginDefinition(d)).toBe(false)
  })
})

describe('dedupePlugins', () => {
  it('removes duplicate by name', () => {
    const plugins: PluginDefinition[] = [
      { name: 'MyPlugin', umdUrl: 'https://example.com/a.js' },
      { name: 'MyPlugin', umdUrl: 'https://example.com/b.js' },
    ]
    const result = dedupePlugins(plugins)
    expect(result).toHaveLength(1)
    expect(pluginUrl(result[0]!)).toBe('https://example.com/a.js')
  })

  it('removes duplicate by URL', () => {
    const plugins: PluginDefinition[] = [
      { name: 'Plugin1', umdUrl: 'https://example.com/same.js' },
      { name: 'Plugin2', umdUrl: 'https://example.com/same.js' },
    ]
    const result = dedupePlugins(plugins)
    expect(result).toHaveLength(1)
    expect(result[0]!).toEqual({
      name: 'Plugin1',
      umdUrl: 'https://example.com/same.js',
    })
  })

  it('keeps plugins with different names and URLs', () => {
    const plugins: PluginDefinition[] = [
      { name: 'Plugin1', umdUrl: 'https://example.com/a.js' },
      { name: 'Plugin2', umdUrl: 'https://example.com/b.js' },
      { esmUrl: 'https://example.com/c.js' },
    ]
    expect(dedupePlugins(plugins)).toHaveLength(3)
  })

  it('prefers session plugins over global plugins (session listed first)', () => {
    const sessionPlugin: PluginDefinition = {
      name: 'SharedPlugin',
      umdUrl: 'https://session.com/plugin.js',
    }
    const globalPlugin: PluginDefinition = {
      name: 'SharedPlugin',
      umdUrl: 'https://global.com/plugin.js',
    }
    const result = dedupePlugins([sessionPlugin, globalPlugin])
    expect(result).toHaveLength(1)
    expect(pluginUrl(result[0]!)).toBe('https://session.com/plugin.js')
  })

  it('handles empty array', () => {
    expect(dedupePlugins([])).toHaveLength(0)
  })

  it('dedupes across different definition types with same URL', () => {
    const plugins: PluginDefinition[] = [
      { esmUrl: 'https://example.com/plugin.js' },
      { esmUrl: 'https://example.com/plugin.js' },
    ]
    expect(dedupePlugins(plugins)).toHaveLength(1)
  })

  it('does not false-dedupe unknown url plugins', () => {
    const plugins = [{} as PluginDefinition, {} as PluginDefinition]
    expect(dedupePlugins(plugins)).toHaveLength(2)
  })
})

// The runtime ABI moved behind a dynamic import so that a host loading no
// runtime plugin doesn't pay for it (~126 KB gzipped, see
// ReExports/registry.ts). That makes *when* it is published a contract rather
// than a consequence of a static import, and these are its two halves: a UMD
// bundle reads `JBrowseExports` off the global at module scope, and a plugin's
// `install()` calls `pluginManager.jbrequire(name)` synchronously.
// Both must be satisfied by the time any plugin script runs.
const loadCoreRegistry = () => import('./ReExports/modules.ts')
const onePlugin = [{ esmUrl: 'https://example.com/p.js' }]
const stubESM = {
  fetchESM: () => Promise.resolve({ default: class Stub {} as never }),
}

describe('runtime re-export ABI', () => {
  it('publishes JBrowseExports on the target before loading plugins', async () => {
    const target = {} as WindowOrWorkerGlobalScope & { JBrowseExports?: object }
    await new PluginLoader(onePlugin, stubESM)
      .installGlobalReExports(target, loadCoreRegistry)
      .load()
    expect(target.JBrowseExports).toBeDefined()
    // one entry from each of the two barrel shapes the registry serves
    expect(target.JBrowseExports).toHaveProperty('@jbrowse/core/util')
    expect(target.JBrowseExports).toHaveProperty('react')
  })

  // in its own module registry, so the assertion is that *this* load populated
  // it — the registry is module-level state, and reusing the one an earlier
  // test filled would let this pass with the wiring removed
  it('makes the synchronous jbrequire path resolve once a load has run', async () => {
    jest.resetModules()
    const { default: Loader } = await import('./PluginLoader.ts')
    const { default: Manager } = await import('./PluginManager.ts')
    // matched through the path it names, not just the prefix: the message is
    // the one actionable thing a no-build plugin author gets, the imports guide
    // quotes it verbatim, and it spent a while pointing at `ReExports.js` — a
    // file that stopped existing when the list moved to `ReExports/list.ts`
    expect(() => new Manager([]).jbrequire('@jbrowse/core/util')).toThrow(
      /No jbrequire re-export defined .* @jbrowse\/core\/ReExports\/list names/,
    )
    await new Loader(onePlugin, stubESM)
      .installGlobalReExports({} as WindowOrWorkerGlobalScope, loadCoreRegistry)
      .load()
    expect(new Manager([]).jbrequire('@jbrowse/core/util')).toHaveProperty(
      'getSession',
    )
  })

  it('names a module the host does not serve at the first read', async () => {
    const target = {} as WindowOrWorkerGlobalScope & {
      JBrowseExports: Record<string, unknown>
    }
    await new PluginLoader(onePlugin, stubESM)
      .installGlobalReExports(target, loadCoreRegistry)
      .load()
    expect(() => target.JBrowseExports['@material-ui/core']).toThrow(
      /does not serve '@material-ui\/core'.*\. Rebuild the plugin against this JBrowse's @jbrowse\/core, or bundle that module into the plugin instead of externalizing it$/,
    )
    expect('@material-ui/core' in target.JBrowseExports).toBe(false)
    expect(target.JBrowseExports.toJSON).toBeUndefined()
  })

  it('leaves the target alone until a load actually happens', () => {
    const target = {} as WindowOrWorkerGlobalScope & { JBrowseExports?: object }
    new PluginLoader(onePlugin, stubESM).installGlobalReExports(
      target,
      loadCoreRegistry,
    )
    expect(target.JBrowseExports).toBeUndefined()
  })

  it('fetches no registry when there is nothing to load', async () => {
    const target = {} as WindowOrWorkerGlobalScope & { JBrowseExports?: object }
    const registry = jest.fn(loadCoreRegistry)
    const loaded = await new PluginLoader([])
      .installGlobalReExports(target, registry)
      .loadSettled()
    expect(loaded).toEqual({ records: [], failures: [] })
    expect(registry).not.toHaveBeenCalled()
    expect(target.JBrowseExports).toBeUndefined()
  })
})

// End-to-end over the real fixture the no-build-plugin guide is generated from
// (test_data/no_build_plugin/esmplugin.js): its `install()` calls `jbrequire`
// five times at the top, so this fails outright if the registry is not
// published by the time a plugin runs. That is the half of the ABI a unit test
// on the loader alone cannot see, and the reason the registry's dynamic import
// lives in `loadSettled` rather than anywhere later.
test('a real no-build plugin installs through jbrequire', async () => {
  jest.resetModules()
  const { default: Loader } = await import('./PluginLoader.ts')
  const { default: Manager } = await import('./PluginManager.ts')
  const records = await new Loader(
    [{ esmUrl: 'https://example.com/esmplugin.js' }],
    {
      fetchESM: () => import('../../../test_data/no_build_plugin/esmplugin.js'),
    },
  )
    .installGlobalReExports({} as WindowOrWorkerGlobalScope, loadCoreRegistry)
    .load()
  // the shape every product builds: the loader returns the class, the manager
  // takes an instance (`runtimePluginRecords`)
  const pluginManager = new Manager(
    records.map(({ plugin: P, definition }) => ({
      plugin: new P(),
      definition,
    })),
  ).createPluggableElements()
  pluginManager.configure()
  expect(pluginManager.getWidgetType('CiteWidget').heading).toBe(
    'Cite this JBrowse session',
  )
  // the guide's other half: a jexl function registered from the same install()
  // is what a config callback resolves against, and jbrequire is not involved
  // in that path at all — `pluginManager.jexl` is handed to the plugin directly
  const color = await stringToJexlExpression(
    'jexl:customColor(feature)',
    pluginManager.jexl,
  ).eval({
    feature: new SimpleFeature({
      uniqueId: 'f1',
      refName: 'ctgA',
      start: 0,
      end: 10,
      type: 'CDS',
    }),
  })
  expect(color).toBe('green')
})

// A plugin served from the developer's own machine into a production build is
// the one arrangement that can only be a plugin under development, so it is
// what arms the contract channel for the population that has nobody to ask —
// see `@jbrowse/render-core/contractReports`.
async function loadFrom(url: string) {
  const wasNodeEnv = process.env.NODE_ENV
  process.env.NODE_ENV = 'production'
  jest.resetModules()
  const { contractReportsOn } =
    await import('@jbrowse/render-core/contractReports')
  const { default: FreshPluginLoader } = await import('./PluginLoader.ts')
  process.env.NODE_ENV = wasNodeEnv
  const loader = new FreshPluginLoader([], {
    fetchESM: async () => ({ default: class {} as never }),
  })
  await loader.loadPlugin({ esmUrl: url })
  return contractReportsOn()
}

test('a plugin served from this machine turns the contract notices on', async () => {
  await expect(loadFrom('http://localhost:9000/dist/plugin.js')).resolves.toBe(
    true,
  )
})

test('a plugin served from anywhere else leaves them off', async () => {
  await expect(
    loadFrom('https://unpkg.com/jbrowse-plugin-something/dist/plugin.js'),
  ).resolves.toBe(false)
})

// the shape a hostname could be spoofed into, if the test matched a substring
test('a host that merely contains localhost is not this machine', async () => {
  await expect(
    loadFrom('https://localhost.evil.example.com/plugin.js'),
  ).resolves.toBe(false)
})

test("a worker load failure keeps the script's own words", () => {
  const url = 'https://example.com/plugin.umd.js'
  expect(
    workerScriptLoadMessage(url, new ReferenceError('window is not defined')),
  ).toBe(`Failed to load ${url} in the worker: window is not defined`)
})

// jsdom fetches no script, so the append stands in for the browser: it runs
// the bundle, reports what it threw on the window, then fires `load`
describe('a UMD bundle on the page', () => {
  function evaluateOnAppend(run: (script: HTMLScriptElement) => void) {
    return jest
      .spyOn(document.head, 'append')
      .mockImplementation((...nodes) => {
        for (const node of nodes) {
          if (node instanceof HTMLScriptElement) {
            const current = jest
              .spyOn(document, 'currentScript', 'get')
              .mockReturnValue(node)
            run(node)
            current.mockRestore()
            node.onload?.(new Event('load'))
          }
        }
      })
  }
  const definition = { name: 'Thrower', umdUrl: 'https://example.com/t.umd.js' }
  const scope = globalThis as unknown as Record<string, unknown>

  afterEach(() => {
    jest.restoreAllMocks()
    delete scope.JBrowsePluginThrower
  })

  it('reports what the bundle threw while it was evaluated', async () => {
    evaluateOnAppend(() => {
      window.dispatchEvent(
        new ErrorEvent('error', {
          message:
            "This JBrowse does not serve '@jbrowse/core/gone' to plugins",
        }),
      )
    })
    await expect(new PluginLoader().loadPlugin(definition)).rejects.toThrow(
      /t\.umd\.js threw while it was evaluated: This JBrowse does not serve '@jbrowse\/core\/gone'/,
    )
  })

  it('does not blame the bundle for an error thrown while it downloads', async () => {
    class Thrower {}
    const append = jest
      .spyOn(document.head, 'append')
      .mockImplementation(() => {})
    const loading = new PluginLoader().loadPlugin(definition)
    await Promise.resolve()
    window.dispatchEvent(new ErrorEvent('error', { message: 'unrelated' }))
    scope.JBrowsePluginThrower = { default: Thrower }
    const script = append.mock.calls
      .flat()
      .find(node => node instanceof HTMLScriptElement)
    script?.onload?.(new Event('load'))
    await expect(loading).resolves.toBe(Thrower)
  })

  it('does not hand back the build an earlier load left on the global', async () => {
    scope.JBrowsePluginThrower = { default: class Stale {} }
    evaluateOnAppend(() => {})
    await expect(new PluginLoader().loadPlugin(definition)).rejects.toThrow(
      /JBrowsePluginThrower is undefined/,
    )
  })

  it('names the global a bundle built under another name did define', async () => {
    evaluateOnAppend(() => {
      scope.JBrowsePluginThrowerPlugin = { default: class {} }
    })
    await expect(new PluginLoader().loadPlugin(definition)).rejects.toThrow(
      /"name" is the bundle's global name minus its "JBrowsePlugin" prefix .*Set the entry's "name" to the part of the bundle's global after "JBrowsePlugin", or rename the global\. Globals of that form on this page: JBrowsePluginThrowerPlugin$/,
    )
    delete scope.JBrowsePluginThrowerPlugin
  })
})
