import PluginManager from '@jbrowse/core/PluginManager'
import AssemblyManager, {
  assemblyConfigSchemaFactory,
} from '@jbrowse/core/assemblyManager'
import { types } from '@jbrowse/mobx-state-tree'
import { autorun } from 'mobx'

import corePlugins from './corePlugins.ts'

import type RpcManager from '@jbrowse/core/rpc/RpcManager'

// Pins the Assembly.load() contract: failure is reported by rejecting, not by
// resolving and leaving the caller to inspect self.error. self.error mirrors it
// for reactive consumers (the UI renders it) but is racy to read after an await
// — a concurrent retry clears it — so the rejection is the real signal.
function setup(
  assemblies: Record<string, unknown>[] = [],
  sessionAssemblies: Record<string, unknown>[] = [],
) {
  const pluginManager = new PluginManager(corePlugins.map(P => new P()))
    .createPluggableElements()
    .configure()
  const assemblyConfigSchema = assemblyConfigSchemaFactory(pluginManager)

  const Root = types.model('Root', {
    jbrowse: types.model('JBrowse', {
      assemblies: types.array(assemblyConfigSchema),
    }),
    session: types.model('Session', {
      sessionAssemblies: types.array(assemblyConfigSchema),
      temporaryAssemblies: types.array(assemblyConfigSchema),
    }),
  })

  // 'broken' has no usable sequence adapter, so loadPre throws
  const root = Root.create({
    jbrowse: { assemblies: [{ name: 'broken' }, ...assemblies] },
    session: { sessionAssemblies },
  })
  return {
    pluginManager,
    assemblyManager: new AssemblyManager(
      {
        jbrowse: root.jbrowse,
        session: root.session,
        rpcManager: undefined as unknown as RpcManager,
      },
      pluginManager,
    ),
  }
}

beforeEach(() => {
  // load() logs the failure it rethrows
  console.error = jest.fn()
})

test('load() rejects when the assembly cannot load', async () => {
  const assembly = setup().assemblyManager.get('broken')!
  await expect(assembly.load()).rejects.toThrow()
})

test('load() mirrors the failure onto error for reactive consumers', async () => {
  const assembly = setup().assemblyManager.get('broken')!
  await expect(assembly.load()).rejects.toThrow()
  expect(assembly.error).toBeDefined()
  expect(assembly.initialized).toBe(false)
})

// concurrent callers share the one in-flight attempt, and each is told it failed
test('concurrent load() callers share an attempt and all reject', async () => {
  const assembly = setup().assemblyManager.get('broken')!
  const [a, b] = [assembly.load(), assembly.load()]
  await expect(a).rejects.toThrow()
  await expect(b).rejects.toThrow()
})

// the failed attempt is discarded, so a later call retries rather than
// resolving off the stale memoized promise
test('load() retries after a failure instead of resolving', async () => {
  const assembly = setup().assemblyManager.get('broken')!
  await expect(assembly.load()).rejects.toThrow()
  await expect(assembly.load()).rejects.toThrow()
})

// a reader that comes and goes with the error would restart the load forever
test('reading a failed assembly leaves its error up, where load() tries again', async () => {
  const assembly = setup().assemblyManager.get('broken')!
  await expect(assembly.load()).rejects.toThrow()
  const failure = assembly.error
  const dispose = autorun(() => {
    void assembly.regions
  })
  expect(assembly.loadingP).toBeUndefined()
  expect(assembly.error).toBe(failure)
  dispose()

  const retried = assembly.load()
  expect(assembly.error).toBeUndefined()
  await expect(retried).rejects.toThrow()
})

test('waitForAssembly propagates the load failure', async () => {
  const { assemblyManager } = setup()
  await expect(assemblyManager.waitForAssembly('broken')).rejects.toThrow()
})

test('an assembly with no sequence says so', async () => {
  const assembly = setup().assemblyManager.get('broken')!
  await expect(assembly.load()).rejects.toThrow(/give the assembly a "uri"/)
})

function featuresOn(refName: string) {
  return {
    type: 'FromConfigSequenceAdapter',
    features: [{ refName, uniqueId: refName, start: 0, end: 4, seq: 'acgt' }],
  }
}

test('an alias never shadows another assembly by array order', () => {
  const sequence = { adapter: featuresOn('ctgA') }
  const root = setup(
    [{ name: 'GRCh38', sequence }],
    [{ name: 'hg38', aliases: ['GRCh38'], sequence }],
  )

  expect(root.assemblyManager.get('GRCh38')?.name).toBe('GRCh38')
  expect(root.assemblyManager.get('hg38')?.name).toBe('hg38')
})

function withCytobands(localPath: string) {
  return {
    name: 'volvox',
    sequence: { adapter: featuresOn('ctgA') },
    cytobands: {
      adapter: {
        type: 'CytobandAdapter',
        cytobandLocation: { localPath, locationType: 'LocalPathLocation' },
      },
    },
  }
}

test('cytobands are grouped by refName', async () => {
  const assembly = setup([
    withCytobands(
      require.resolve('../../jbrowse-img/data/volvox/volvox.cytoband.txt'),
    ),
  ]).assemblyManager.get('volvox')!
  await assembly.load()
  expect(assembly.cytobandsByRefName.get('ctgA')?.[2]).toEqual({
    refName: 'ctgA',
    start: 20000,
    end: 25000,
    name: 'cen',
    stain: 'acen',
  })
})

test('an unreadable cytoband file loads the assembly without bands', async () => {
  const assembly = setup([
    withCytobands('/nonexistent/cytoBand.txt'),
  ]).assemblyManager.get('volvox')!
  await assembly.load()
  expect(assembly.initialized).toBe(true)
  expect(assembly.cytobandsByRefName.size).toBe(0)
  expect(console.error).toHaveBeenCalledWith(
    'cytobands failed to load',
    expect.objectContaining({ code: 'ENOENT' }),
  )
})

test('a genome on a Basic-auth server makes the account that asks for a login, then loads', async () => {
  sessionStorage.clear()
  const { assemblyManager, pluginManager } = setup([
    { name: 'private', uri: 'https://data.example.com/g.chrom.sizes' },
  ])
  const { stateModel } = pluginManager.getInternetAccountType(
    'HTTPBasicInternetAccount',
  )
  const internetAccounts: unknown[] = []
  ;(pluginManager as { rootModel: unknown }).rootModel = {
    internetAccounts,
    findAppropriateInternetAccount: () => internetAccounts[0],
    createEphemeralInternetAccount(internetAccountId: string) {
      const account = stateModel.create({
        type: 'HTTPBasicInternetAccount',
        configuration: { type: 'HTTPBasicInternetAccount', internetAccountId },
      })
      account.storeToken('c2VjcmV0')
      internetAccounts.push(account)
      return account
    },
  }
  const fetchSpy = jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (_input, init) =>
      new Headers(init?.headers).get('Authorization') === 'Basic c2VjcmV0'
        ? new Response('ctgA\t50001\n')
        : new Response('', {
            status: 401,
            headers: { 'WWW-Authenticate': 'Basic realm="lab"' },
          }),
    )
  const assembly = assemblyManager.get('private')!
  try {
    await assembly.load()
  } finally {
    fetchSpy.mockRestore()
    sessionStorage.clear()
  }
  expect(internetAccounts).toHaveLength(1)
  expect(assembly.refNames).toEqual(['ctgA'])
})
