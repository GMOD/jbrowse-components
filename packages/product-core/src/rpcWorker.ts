import PluginLoader, {
  preloadPluginTexts,
  preloadUMDBundles,
} from '@jbrowse/core/PluginLoader'
import PluginManager, {
  runtimePluginRecords,
} from '@jbrowse/core/PluginManager'
import {
  isESMPluginDefinition,
  pluginLabel,
} from '@jbrowse/core/pluginDefinitions'
import { setNumberGrouping, throttleStatusEmits } from '@jbrowse/core/util'
import { RpcServer, serializeError } from '@jbrowse/core/util/librpc'
import { setStackTraceLimit } from '@jbrowse/core/util/setStackTraceLimit'

import { parallelizeWorkerChunkLoading } from './parallelChunkLoading.ts'

import type { PluginConstructor } from '@jbrowse/core/Plugin'
import type {
  LoadedPlugin,
  ReExportLoadersLoader,
  ReExportRegistryLoader,
} from '@jbrowse/core/PluginLoader'
import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'
import type { RpcStatus } from '@jbrowse/core/util'

declare global {
  interface Window {
    rpcServer?: RpcServer
  }
}

export interface WorkerOptions {
  fetchESM?: (url: string) => Promise<LoadedPlugin>
  /**
   * The product's `workerReExports.generated.ts`, so a runtime plugin loading
   * here reads the host's copy of every `@jbrowse` package the product
   * bundles.
   */
  reExports: ReExportRegistryLoader
  /**
   * The product's `workerReExportLoaders.generated.ts`: given it, the worker
   * publishes only the keys its plugins' bundles read
   */
  reExportLoaders?: ReExportLoadersLoader
}

interface WorkerConfiguration {
  plugins: PluginDefinition[]
  windowHref: string
  numberGrouping: boolean
  requireEveryPlugin?: boolean
}

interface PluginHint {
  plugins: PluginDefinition[]
  windowHref: string
}

/**
 * Start downloading what a boot configuration naming these plugins will load.
 * A page that started this worker early sends the hint once it has resolved
 * its plugins, which is well before it can send the configuration: that waits
 * for the page to evaluate them and build its session. The configuration is
 * still what the worker loads.
 */
function preloadHintedPlugins(
  { plugins, windowHref }: PluginHint,
  opts: WorkerOptions,
) {
  if (plugins.length) {
    if (opts.reExportLoaders) {
      preloadPluginTexts(plugins, windowHref)
      // an ES module cannot say which keys it reads, so the loader will publish
      // the registry whole
      if (plugins.some(isESMPluginDefinition)) {
        opts.reExports().catch(() => {})
      }
    } else {
      opts.reExports().catch(() => {})
      preloadUMDBundles(plugins, windowHref)
    }
  }
}

// waits for a message from the main thread containing our configuration, which
// must be sent on boot
function receiveConfiguration(opts: WorkerOptions) {
  const configurationP = new Promise<WorkerConfiguration>(resolve => {
    function listener(
      e: MessageEvent<{
        message?: string
        config?: WorkerConfiguration
        hint?: PluginHint
      }>,
    ) {
      if (e.data.message === 'config' && e.data.config) {
        resolve(e.data.config)
        removeEventListener('message', listener)
      } else if (e.data.message === 'preloadPlugins' && e.data.hint) {
        preloadHintedPlugins(e.data.hint, opts)
      }
    }
    self.addEventListener('message', listener)
  })
  postMessage({ message: 'readyForConfig' })
  return configurationP
}

/**
 * The runtime plugins that load and construct here, and the failures of the
 * rest. Throws the first failure instead where the host's fallback to the main
 * thread waits on a failed boot (`requireEveryPlugin`).
 */
async function loadRuntimePlugins(
  config: WorkerConfiguration,
  opts: WorkerOptions,
) {
  const loader = new PluginLoader(config.plugins, opts).installGlobalReExports(
    self,
    opts.reExports,
    opts.reExportLoaders,
  )
  if (config.requireEveryPlugin) {
    const records = await loader.load(config.windowHref)
    return { runtimePlugins: runtimePluginRecords(records), failures: [] }
  }
  const { records, failures } = await loader.loadSettled(config.windowHref)
  const runtimePlugins = records.flatMap(({ plugin: P, definition, home }) => {
    try {
      return [{ plugin: new P(), definition, metadata: { home } }]
    } catch (error) {
      failures.push({ definition, error })
      return []
    }
  })
  return { runtimePlugins, failures }
}

async function getPluginManager(
  corePlugins: PluginConstructor[],
  opts: WorkerOptions,
) {
  const config = await receiveConfiguration(opts)
  // this realm formats its own strings — a jexl `mouseover` slot renders a
  // tooltip against the full feature here rather than shipping it back — so it
  // needs the main thread's display preference before any RPC method runs
  setNumberGrouping(config.numberGrouping)
  const { runtimePlugins, failures } = await loadRuntimePlugins(config, opts)
  // The definitions ride along: a plugin that resolves a sibling asset from
  // its own bundle url here, as GraphGenomeView's Bandage layout engine does,
  // reads its definition off `runtimePluginDefinitions`.
  const pluginManager = new PluginManager([
    ...corePlugins.map(P => ({ plugin: new P() })),
    ...runtimePlugins,
  ])
  // before anything looks a type up, so that an error about one names them
  pluginManager.installFailures.unshift(...failures)
  pluginManager.createPluggableElements().configure()
  for (const { definition, error } of pluginManager.installFailures) {
    console.error(
      `plugin ${pluginLabel(definition)} failed in the worker`,
      error,
    )
  }
  return pluginManager
}

interface WrappedFuncArgs {
  // absent when the caller passed no statusCallback; see wrapForRpc
  channel?: string
  [key: string]: unknown
}

type RpcFunc = (args: unknown) => Promise<unknown>

/**
 * Wire the method's `statusCallback` to the status channel the driver opened
 * for this call — and to nothing at all when it opened none.
 *
 * The `channel` is the driver's statement of whether anyone is listening
 * (`WebWorkerHandle.call`), so a method run without one has to see the
 * `undefined` its caller passed. Injecting a callback regardless made every
 * "no statusCallback" branch in the worker unreachable: the byte reporter an
 * adapter hands its reader, the emit `createProgressReporter` gates, and the
 * postMessage each of those cost to reach a main-thread listener that dropped
 * it.
 *
 * `channel` is transport bookkeeping and comes back OFF here, the mirror of
 * `BaseRpcDriver.call` stripping `statusCallback` on the way out. It used to
 * ride through into every worker method's arguments, where nothing read it and
 * `RpcExecuteArgs<M>` did not declare it — a key the main-thread driver never
 * adds, so the two drivers handed `execute` different bags. `rpcDriverParity`
 * is what says so.
 *
 * Exported for its test and not from the package barrel: `initializeWorker` is
 * the only thing a product's worker entry calls, and the branch here is a claim
 * about the driver on the other side of postMessage that nothing else asserts.
 */
export function wrapForRpc(func: RpcFunc) {
  return (args: unknown) => {
    const { channel, ...rest } = args as WrappedFuncArgs
    return func(
      channel === undefined
        ? rest
        : {
            ...rest,
            // thinned here rather than only where it lands: every emit costs a
            // postMessage, a task and a clone on the main thread, which then
            // throttles the same stream again to decide what to draw
            statusCallback: throttleStatusEmits((message: RpcStatus) => {
              self.rpcServer?.emit(channel, message)
            }),
          },
    )
  }
}

export async function initializeWorker(
  corePlugins: PluginConstructor[],
  opts: WorkerOptions,
) {
  // a worker error's stack is captured here, not on the main thread, so the
  // frame limit has to be raised in this scope to deepen it
  setStackTraceLimit()
  parallelizeWorkerChunkLoading()

  self.addEventListener('error', event => {
    console.error('[Worker uncaught error]', event.error || event.message)
  })
  self.addEventListener('unhandledrejection', event => {
    console.error('[Worker unhandled rejection]', event.reason)
  })
  // the page posts calls without waiting for 'ready', and only the server
  // built once the plugins have loaded can answer them
  const early: MessageEvent[] = []
  const hold = (e: MessageEvent<{ libRpc?: boolean }>) => {
    if (e.data.libRpc) {
      early.push(e)
    }
  }
  self.addEventListener('message', hold)

  try {
    const pluginManager = await getPluginManager(corePlugins, opts)
    const rpcConfig = Object.fromEntries(
      pluginManager
        .getRpcElements()
        // `invoke`, not `execute`: it deserializes the arguments before handing
        // them on, which is what makes the blob map current and the declared
        // arg types true. MainThreadRpcDriver binds the same one.
        .map(e => [e.name, wrapForRpc(e.invoke.bind(e))]),
    )

    const server = new RpcServer(rpcConfig, pluginManager.describeFailures)
    self.rpcServer = server
    self.removeEventListener('message', hold)
    for (const e of early) {
      server.handler(e)
    }
    postMessage({ message: 'ready' })
  } catch (e) {
    // The boot handshake's last frame, and it must never fail to send — for the
    // reason RpcServer.throw must not, one level worse. `serializeError` copies
    // an error's own-enumerable properties and skips only the ones that are
    // themselves functions, so an error carrying an object with a method on it
    // (a `cause` that is a Response, an adapter instance) makes this postMessage
    // throw DataCloneError. This runs floating, so that throw becomes an
    // unhandled rejection the listener above only logs: no 'ready', no 'error',
    // and no ErrorEvent either, since a rejected promise is not a script error.
    // The boot promise in WebWorkerRpcDriver then never settles, and because
    // `invalidate` hangs off its rejection, the pool hands every later caller
    // the same pending promise — every RPC on that slot awaits forever, showing
    // a spinner and no error, until the page is reloaded. One worker's failure
    // to report a failure takes the whole session's worth of calls with it.
    //
    // deserializeError accepts a bare string, which is what makes the fallback
    // sound: a string always clones.
    try {
      postMessage({ message: 'error', error: serializeError(e) })
    } catch {
      postMessage({ message: 'error', error: `${e}` })
    }
  }
}
