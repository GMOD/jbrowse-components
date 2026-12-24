import fs from 'node:fs'

import PluginManager from '@jbrowse/core/PluginManager'
import RpcManager from '@jbrowse/core/rpc/RpcManager'
import { isUriLocation } from '@jbrowse/core/util/types'

import {
  deserializeError,
  serializeError,
} from '../../../packages/core/src/rpc/serializeError/index.ts'
import corePlugins from './corePlugins.ts'

import type { UriLocation } from '@jbrowse/core/util/types'

jest.mock('./makeWorkerInstance', () => () => {})

const base = 'https://data.example.com/private/'
const bigWig = fs.readFileSync(
  require.resolve('../test_data/volvox/volvox_microarray.bw'),
)

function makePluginManager() {
  const pluginManager = new PluginManager(corePlugins.map(P => new P()))
  pluginManager.createPluggableElements()
  pluginManager.configure()
  return pluginManager
}

const mainThread = makePluginManager()
const worker = makePluginManager()

function basicAccount(internetAccountId: string) {
  return {
    internetAccountId,
    getPreAuthorizationInformation: async () => ({
      internetAccountType: 'HTTPBasicInternetAccount',
      authInfo: {
        token: 'c2VjcmV0',
        configuration: { type: 'HTTPBasicInternetAccount', internetAccountId },
      },
    }),
  }
}

function withAccounts(accounts: ReturnType<typeof basicAccount>[]) {
  ;(mainThread as { rootModel: unknown }).rootModel = {
    internetAccounts: accounts,
    findAppropriateInternetAccount: ({ uri }: UriLocation) =>
      uri.startsWith(base) ? accounts[0] : undefined,
    createEphemeralInternetAccount: (id: string) => {
      accounts.push(basicAccount(id))
    },
  }
  return accounts
}

// Both sides of the worker boundary, each with its own plugin manager and only
// what a structured clone carries between them.
function makeRpcManager() {
  const manager = new RpcManager(
    mainThread,
    RpcManager.configSchema.create({ defaultDriver: 'MainThreadRpcDriver' }),
  )
  manager.getDriver().call = async (sessionId, name, args) => {
    const sent = await mainThread
      .getRpcMethodType(name)
      .serializeArguments(args)
    const scope = globalThis as { WorkerGlobalScope?: unknown }
    scope.WorkerGlobalScope = class {}
    try {
      return await worker.getRpcMethodType(name).invoke({
        ...(JSON.parse(JSON.stringify(sent)) as object),
        sessionId,
      })
    } catch (e) {
      throw deserializeError(structuredClone(serializeError(e)))
    } finally {
      delete scope.WorkerGlobalScope
    }
  }
  return manager
}

function serveBehindBasicAuth() {
  return jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (_input, init) => {
      const headers = new Headers(init?.headers)
      if (headers.get('Authorization') !== 'Basic c2VjcmV0') {
        return new Response('', {
          status: 401,
          headers: { 'WWW-Authenticate': 'Basic realm="lab"' },
        })
      }
      const [, start, end] = /bytes=(\d+)-(\d+)/.exec(headers.get('Range')!)!
      return new Response(new Uint8Array(bigWig).slice(+start!, +end! + 1), {
        status: 206,
        headers: { 'Content-Range': `bytes ${start}-${end}/${bigWig.length}` },
      })
    })
}

// The range cache outlives a test, so each reads files of its own.
const multiWiggles = {
  'a location object': (file: string) => ({
    type: 'MultiWiggleAdapter',
    subadapters: [
      { type: 'BigWigAdapter', bigWigLocation: { uri: `${base}${file}` } },
    ],
  }),
  'a uri': (file: string) => ({
    type: 'MultiWiggleAdapter',
    subadapters: [{ type: 'BigWigAdapter', uri: `${base}${file}`, group: 'g' }],
  }),
  'bare bigWigs': (file: string) => ({
    type: 'MultiWiggleAdapter',
    bigWigs: [file],
    baseUri: `${base}config.json`,
  }),
}

afterEach(() => {
  jest.restoreAllMocks()
})

describe.each(Object.entries(multiWiggles))(
  'a MultiWiggle naming its files by %s',
  (name, configFor) => {
    test('reads them with a configured login, which its config never holds', async () => {
      const adapterConfig = configFor(`configured ${name}.bw`)
      withAccounts([basicAccount('lab')])
      serveBehindBasicAuth()
      const before = structuredClone(adapterConfig)
      const refNames = await makeRpcManager().call(
        'configured',
        'CoreGetRefNames',
        { adapterConfig },
      )
      expect(refNames).toContain('ctgA')
      expect(adapterConfig).toEqual(before)
      // a row's attributes go into a saved session
      const rows = await makeRpcManager().call(
        'configured',
        'MarkGetRowSources',
        { adapterConfig },
      )
      expect(JSON.stringify(rows)).toContain(`configured ${name}`)
      expect(JSON.stringify(rows)).not.toContain('c2VjcmV0')
    })

    test('asks for a login when none is configured, then reads with it', async () => {
      const adapterConfig = configFor(`prompted ${name}.bw`)
      const accounts = withAccounts([])
      serveBehindBasicAuth()
      const refNames = await makeRpcManager().call(
        'prompted',
        'CoreGetRefNames',
        { adapterConfig },
      )
      expect(refNames).toContain('ctgA')
      expect(accounts.map(a => a.internetAccountId)).toEqual([
        'HTTPBasicInternetAccount-https://data.example.com',
      ])
    })
  },
)

test.each(['HicViewpointAdapter', 'FromConfigAdapter'])(
  'a login leaves the row of a %s subtrack as it is without one',
  async type => {
    const adapterConfig = {
      type: 'MultiWiggleAdapter',
      subadapters: [{ type, uri: `${base}sample1.xx` }],
    }
    const rowsWith = (accounts: ReturnType<typeof basicAccount>[]) => {
      withAccounts(accounts)
      return makeRpcManager().call(`rows ${type}`, 'MarkGetRowSources', {
        adapterConfig,
      })
    }
    const names = (rows: unknown) =>
      (rows as { sources: { name: string }[] }).sources.map(row => row.name)
    const without = await rowsWith([])
    const rows = await rowsWith([basicAccount('lab')])
    expect(names(without)).toEqual(['sample1'])
    expect(names(rows)).toEqual(['sample1'])
    expect(JSON.stringify(rows)).not.toContain('c2VjcmV0')
  },
)

function locationsIn(value: unknown): UriLocation[] {
  return typeof value === 'object' && value !== null
    ? [
        ...(isUriLocation(value) ? [value] : []),
        ...Object.values(value).flatMap(locationsIn),
      ]
    : []
}

const uriAdapters = mainThread
  .getElementTypesInGroup('adapter')
  .map(t => t.name)
  .filter(type => {
    const snap = { type, uri: `${base}file` }
    const normalize = mainThread.getAdapterType(type).normalizeSnapshot
    return normalize && normalize(snap) !== snap
  })

test('most file adapters take the uri form', () => {
  expect(uriAdapters).toEqual(
    expect.arrayContaining(['BamAdapter', 'PAFAdapter', 'PIFAdapter']),
  )
})

test.each(uriAdapters)(
  'a %s nested as { type, uri } hands every file it opens the login',
  async type => {
    withAccounts([basicAccount('lab')])
    const sent = (await mainThread
      .getRpcMethodType('CoreGetRefNames')
      .serializeArguments({
        adapterConfig: { subadapters: [{ type, uri: `${base}file` }] },
      })) as { adapterConfig: { subadapters: Record<string, unknown>[] } }
    const [snap] = sent.adapterConfig.subadapters
    const built = worker
      .getAdapterType(type)
      .configSchema.create(snap, { pluginManager: worker })
    const files = locationsIn(JSON.parse(JSON.stringify(built))).filter(l =>
      l.uri.startsWith(base),
    )
    expect(files.length).toBeGreaterThan(0)
    for (const file of files) {
      expect(file.internetAccountPreAuthorization).toBeDefined()
    }
  },
)
