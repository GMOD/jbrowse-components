import Plugin from '@jbrowse/core/Plugin'
import RpcMethodType from '@jbrowse/core/pluggableElementTypes/RpcMethodType'

import { initializeWorker, wrapForRpc } from './rpcWorker.ts'

import type { WorkerOptions } from './rpcWorker.ts'
import type PluginManager from '@jbrowse/core/PluginManager'

// The worker half of "nobody asked for status". `WebWorkerHandle.call` mints a
// `channel` only when the caller passed a statusCallback, so the presence of one
// here is the driver's statement that someone is listening — and its absence has
// to travel, because every "no statusCallback" branch downstream is a real one
// (the byte reporter `downloadStatus` withholds, the emit
// `createProgressReporter` gates).

test('a call with a channel gets a statusCallback that emits on it', async () => {
  const emitted: [string, unknown][] = []
  ;(self as unknown as { rpcServer: unknown }).rpcServer = {
    emit: (name: string, data: unknown) => {
      emitted.push([name, data])
    },
  }
  let seen: Record<string, unknown> | undefined
  await wrapForRpc(async args => {
    seen = args as Record<string, unknown>
  })({ channel: 'message-abc', sessionId: 's' })

  const statusCallback = seen!.statusCallback as (s: string) => void
  statusCallback('Downloading')
  expect(emitted).toEqual([['message-abc', 'Downloading']])
  // and the channel itself does not ride through into the method's arguments —
  // it is transport bookkeeping, the mirror of `BaseRpcDriver.call` stripping
  // `statusCallback` on the way out
  expect(seen).not.toHaveProperty('channel')
})

test('a call with no channel gets no statusCallback at all', async () => {
  let seen: Record<string, unknown> | undefined
  await wrapForRpc(async args => {
    seen = args as Record<string, unknown>
  })({ sessionId: 's' })

  // not "a callback that emits nowhere" — the key must be absent, because a
  // present-but-inert one still reads as truthy at every `statusCallback ?`
  // branch in the worker, which is what made those branches unreachable
  expect(seen).not.toHaveProperty('statusCallback')
  expect(seen).toEqual({ sessionId: 's' })
})

const umd = { name: 'Hinted', url: 'https://example.com/hinted.js' }
const loaders = async () => ({ default: {} })

// the registry whole wherever a bundle's text will not say which keys it reads
test.each([
  ['a UMD plugin with no loaders', umd, undefined, 1, [umd.url]],
  ['a UMD plugin with loaders', umd, loaders, 0, [umd.url]],
  [
    'an ES module with loaders',
    { name: 'Hinted', esmUrl: 'https://example.com/hinted.esm.js' },
    loaders,
    1,
    [],
  ],
])(
  'a hint of %s starts its downloads before the configuration arrives',
  async (_name, plugin, reExportLoaders, registries, texts) => {
    const scope = globalThis as unknown as Record<string, unknown>
    const original = globalThis.postMessage
    globalThis.postMessage = (() => {}) as typeof globalThis.postMessage
    // a classic worker, whose importScripts reads the prefetched copy
    scope.WorkerGlobalScope = class {}
    scope.importScripts = () => {}
    const fetched: string[] = []
    const fetchSpy = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async url => {
        fetched.push(String(url))
        return { arrayBuffer: async () => new ArrayBuffer(0) } as Response
      })
    const reExports = jest.fn(() => new Promise<never>(() => {}))
    const send = (data: unknown) => {
      self.dispatchEvent(new MessageEvent('message', { data }))
    }
    try {
      const booted = initializeWorker([], { reExports, reExportLoaders })
      send({
        message: 'preloadPlugins',
        hint: {
          plugins: [plugin],
          windowHref: 'https://example.com',
        },
      })
      expect(reExports).toHaveBeenCalledTimes(registries)
      expect(fetched).toEqual(texts)
      send({
        message: 'config',
        config: { plugins: [], windowHref: 'https://example.com' },
      })
      await booted
    } finally {
      globalThis.postMessage = original
      fetchSpy.mockRestore()
      delete scope.WorkerGlobalScope
      delete scope.importScripts
    }
  },
)

// initializeWorker's catch sends the boot handshake's LAST frame, so a throw
// inside it settles nothing: it runs floating, the rejection is only logged, and
// no ErrorEvent follows because a rejected promise is not a script error. The
// boot promise in WebWorkerRpcDriver then never settles, and since `invalidate`
// hangs off its rejection the pool hands every later caller that same pending
// promise — every RPC on the slot awaits forever behind a spinner and no error.
//
// serializeError copies own-enumerable properties and skips only the ones that
// are themselves functions, so an error whose `cause` is an object with a method
// on it travels as an object postMessage cannot clone.
class Explodes extends Plugin {
  name = 'Explodes'

  constructor() {
    super()
    throw Object.assign(new Error('plugin exploded'), {
      cause: { read: () => {} },
    })
  }
}

test('a boot failure whose error cannot be cloned is still reported', async () => {
  const posts: unknown[] = []
  const original = globalThis.postMessage
  globalThis.postMessage = ((msg: unknown) => {
    const m = msg as { message?: string; error?: unknown }
    // stands in for the structured clone the real postMessage runs
    if (m.message === 'error' && typeof m.error === 'object') {
      throw new Error('could not be cloned')
    }
    posts.push(msg)
  }) as typeof globalThis.postMessage

  try {
    const booted = initializeWorker([Explodes], {
      reExports: () => Promise.resolve({ default: {} }),
    })
    self.dispatchEvent(
      new MessageEvent('message', {
        data: {
          message: 'config',
          config: {
            plugins: [],
            windowHref: 'https://example.com',
            numberGrouping: true,
          },
        },
      }),
    )
    await booted
  } finally {
    globalThis.postMessage = original
  }

  const errors = posts.filter(
    (p): p is { message: string; error: string } =>
      (p as { message?: string }).message === 'error',
  )
  expect(errors).toHaveLength(1)
  expect(typeof errors[0]!.error).toBe('string')
  expect(errors[0]!.error).toContain('plugin exploded')
})

test('a call sent while the worker boots is answered once it has booted', async () => {
  const posts: { uid?: string; message?: string }[] = []
  const original = globalThis.postMessage
  globalThis.postMessage = ((msg: { uid?: string; message?: string }) => {
    posts.push(msg)
  }) as typeof globalThis.postMessage
  const send = (data: unknown) => {
    self.dispatchEvent(new MessageEvent('message', { data }))
  }
  try {
    const booted = initializeWorker([], {
      reExports: () => Promise.resolve({ default: {} }),
    })
    send({ libRpc: true, method: 'NotRegistered', uid: 'early', data: {} })
    send({
      message: 'config',
      config: { plugins: [], windowHref: 'https://example.com' },
    })
    await booted
    await new Promise(resolve => {
      setTimeout(resolve, 0)
    })
  } finally {
    globalThis.postMessage = original
  }

  const ready = posts.findIndex(p => p.message === 'ready')
  const answer = posts.findIndex(p => p.uid === 'early')
  expect(ready).toBeGreaterThan(-1)
  expect(answer).toBeGreaterThan(-1)
})

class ReadsDocument {
  constructor() {
    throw new ReferenceError('document is not defined')
  }
}

class Works extends Plugin {
  name = 'Works'

  install(pluginManager: PluginManager) {
    pluginManager.addRpcMethod(() => new Answers(pluginManager))
  }
}

class Answers extends RpcMethodType {
  name = 'Answers'

  async execute() {
    return 'an answer'
  }
}

class LooksUpAdapter extends RpcMethodType {
  name = 'LooksUpAdapter'

  async execute() {
    return this.pluginManager.getAdapterType('OldAdapter').name
  }
}

class Core extends Plugin {
  name = 'Core'

  install(pluginManager: PluginManager) {
    pluginManager.addRpcMethod(() => new LooksUpAdapter(pluginManager))
  }
}

// A page and its worker load the same plugins, and one that reads the DOM loads
// in the page alone. It used to fail the worker's boot, so that every track
// showed its error.
test.each([
  [
    'at module scope',
    async () => {
      throw new ReferenceError('document is not defined')
    },
  ],
  ['in its constructor', async () => ({ default: ReadsDocument })],
])(
  'a plugin that reads the DOM %s costs the worker that plugin alone',
  async (_name, fetchOld) => {
    const posts: Record<string, unknown>[] = []
    const original = globalThis.postMessage
    globalThis.postMessage = ((msg: Record<string, unknown>) => {
      posts.push(msg)
    }) as typeof globalThis.postMessage
    const logged = jest.spyOn(console, 'error').mockImplementation(() => {})
    const send = (data: unknown) => {
      self.dispatchEvent(new MessageEvent('message', { data }))
    }
    try {
      const booted = initializeWorker([Core], {
        fetchESM: (async (url: string) =>
          url.endsWith('old.js')
            ? fetchOld()
            : { default: Works }) as WorkerOptions['fetchESM'],
        reExports: () => Promise.resolve({ default: {} }),
      })
      for (const method of ['Answers', 'LooksUpAdapter', 'OldMethod']) {
        send({ libRpc: true, method, uid: method, data: {} })
      }
      send({
        message: 'config',
        config: {
          plugins: [
            { name: 'OldPlugin', esmUrl: 'https://example.com/old.js' },
            { name: 'Works', esmUrl: 'https://example.com/works.js' },
          ],
          windowHref: 'https://example.com',
          numberGrouping: true,
        },
      })
      await booted
      await new Promise(resolve => {
        setTimeout(resolve, 0)
      })
      expect(logged).toHaveBeenCalledWith(
        'plugin OldPlugin (https://example.com/old.js) failed in the worker',
        expect.objectContaining({ message: 'document is not defined' }),
      )
    } finally {
      globalThis.postMessage = original
      logged.mockRestore()
    }
    // the last, since the servers earlier tests built still listen and reply
    const answer = (uid: string) => posts.findLast(p => p.uid === uid)
    const why =
      'Failed plugins: OldPlugin (https://example.com/old.js): document is not defined.'
    expect(posts.some(p => p.message === 'ready')).toBe(true)
    expect(answer('Answers')?.data).toBe('an answer')
    expect(answer('LooksUpAdapter')?.error).toMatchObject({
      message: expect.stringContaining(why),
    })
    expect(answer('OldMethod')?.error).toBe(
      `Unknown RPC method "OldMethod". ${why}`,
    )
  },
)

test.each([
  [
    'at module scope',
    async () => {
      throw new ReferenceError('document is not defined')
    },
  ],
  ['in its constructor', async () => ({ default: ReadsDocument })],
])(
  'a plugin that reads the DOM %s fails the boot, by name, where the host falls back to the main thread',
  async (_name, fetchESM) => {
    const scope = globalThis as unknown as Record<string, unknown>
    const posts: { message?: string; error?: { message: string } }[] = []
    const original = globalThis.postMessage
    globalThis.postMessage = ((msg: (typeof posts)[number]) => {
      posts.push(msg)
    }) as typeof globalThis.postMessage
    scope.WorkerGlobalScope = class {}
    try {
      const booted = initializeWorker([], {
        fetchESM: fetchESM as unknown as WorkerOptions['fetchESM'],
        reExports: () => Promise.resolve({ default: {} }),
      })
      self.dispatchEvent(
        new MessageEvent('message', {
          data: {
            message: 'config',
            config: {
              plugins: [
                { name: 'OldPlugin', esmUrl: 'https://example.com/old.js' },
              ],
              windowHref: 'https://example.com',
              numberGrouping: true,
              requireEveryPlugin: true,
            },
          },
        }),
      )
      await booted
    } finally {
      globalThis.postMessage = original
      delete scope.WorkerGlobalScope
    }
    expect(posts.at(-1)?.error?.message).toBe(
      'plugin OldPlugin (https://example.com/old.js) failed to load in the RPC worker: document is not defined',
    )
  },
)
