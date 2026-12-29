import {
  addSessionTracks,
  loadLinkSpec,
  preloadAppFrame,
  preloadAppShell,
  watchPageErrors,
} from '@jbrowse/app-core'
import PluginManager, {
  corePluginRecords,
  runtimePluginRecords,
} from '@jbrowse/core/PluginManager'
import { doAnalytics } from '@jbrowse/core/util/analytics'
import { holdCrashReports } from '@jbrowse/core/util/crashReports'
import {
  createNamingFailedPlugins,
  notifyPluginLoadFailures,
  scheduleDetachedDestroy,
} from '@jbrowse/product-core'

import { applyDefaultSessionViewInit } from './applyDefaultSessionViewInit.ts'
import { gitCommit, isRelease } from './buildInfo.ts'
import corePlugins from './corePlugins.ts'
import {
  markPermanentPluginLoadFinished,
  permanentPluginSafeMode,
  readPermanentPlugins,
} from './permanentPlugins.ts'
import { discardPrewarmedWorker } from './prewarmedWorker.ts'
import JBrowseRootModelFactory from './rootModel/rootModel.ts'
import sessionModelFactory from './sessionModel/index.ts'

import type { WebRootModel } from './rootModel/rootModel.ts'
import type { SessionSource } from './types.ts'
import type { LinkSession } from '@jbrowse/app-core'
import type {
  PluginLoadFailure,
  PluginRecord,
} from '@jbrowse/core/PluginLoader'

// Structural read-only view of SessionLoader. Kept narrow so it can be
// satisfied both by an Instance<SessionLoader> and by `self` inside an MST
// action chain (which doesn't yet expose the full action set).
export interface PluginManagerSource {
  readonly runtimePlugins?: readonly PluginRecord[]
  readonly sessionPlugins?: readonly PluginRecord[]
  readonly pluginLoadFailures?: readonly PluginLoadFailure[]
  readonly configSnapshot?: Record<string, unknown>
  readonly configPath?: string
  readonly adminKey?: string
  readonly link?: LinkSession
  readonly sessionSource?: SessionSource
  readonly sessionName?: string
  readonly initialTimestamp: number
  readonly sessionQuery?: string
}

function formatSessionError(e: unknown) {
  const m = `${e}`
    .replace('[@jbrowse/mobx-state-tree] ', '')
    .replace(/\(.+/, '')
    .trimEnd()
  const r = m.length > 1000 ? `${m.slice(0, 1000)}...see more in console` : m
  return r.startsWith('Error:') ? r : `Error: ${r}`
}

/**
 * Builds the plugin manager and the root model on it. `signal` holds the root's
 * lifetime: aborting tears it down, whether the build has finished or not.
 */
export async function createPluginManager(
  model: PluginManagerSource,
  reloadPluginManagerCallback: (
    configSnapshot: Record<string, unknown>,
    sessionSnapshot: Record<string, unknown>,
  ) => void,
  signal?: AbortSignal,
) {
  watchPageErrors()
  holdCrashReports()
  const pluginManager = new PluginManager([
    ...corePluginRecords(corePlugins),
    ...runtimePluginRecords(model.runtimePlugins ?? []),
    ...runtimePluginRecords(model.sessionPlugins ?? []),
  ]).createPluggableElements()

  const rootModel = createNamingFailedPlugins(
    () =>
      JBrowseRootModelFactory({
        pluginManager,
        sessionModelFactory,
        adminMode: !!model.adminKey,
      }).create(
        {
          jbrowse: model.configSnapshot,
          configPath: model.configPath,
        },
        { pluginManager },
      ),
    [...(model.pluginLoadFailures ?? []), ...pluginManager.installFailures],
  )
  rootModel.setReloadPluginManagerCallback(reloadPluginManagerCallback)
  // Detach now, destroy on a later task: this can run from a React effect
  // cleanup, and React reads the outgoing props after that. The destroy is not
  // optional, since plugins rely on the `beforeDestroy` hooks it runs. ADR-069.
  signal?.addEventListener('abort', () => {
    rootModel.detach()
    scheduleDetachedDestroy(rootModel)
  })

  // configure() before initSession so hub/spec sessions see registered
  // views/tracks/extension-points; safe because configure() doesn't read
  // session state
  pluginManager.setRootModel(rootModel).configure()
  const appFrame = preloadAppFrame()
  preloadSessionAssemblies(rootModel, model)
  // the plugin list the worker gets is the trusted one, which exists from here
  if (rootModel.rpcManager.driverName === 'WebWorkerRpcDriver') {
    rootModel.rpcManager.warmUp()
  } else {
    discardPrewarmedWorker()
  }
  doAnalytics(
    rootModel,
    model.initialTimestamp,
    model.sessionQuery,
    // main keeps the last release's version until the next one
    gitCommit && !isRelease
      ? `${rootModel.version}+${gitCommit}`
      : rootModel.version,
  )
  // both: the config's default session is initSession's fallback on any
  // failure
  if (model.sessionSource?.type === 'snapshot') {
    await pluginManager.preloadSessionTypes(model.sessionSource.snapshot)
  }
  await pluginManager.preloadSessionTypes(model.configSnapshot?.defaultSession)
  await nextTask()
  signal?.throwIfAborted()
  initSession(rootModel, pluginManager, model)
  const appShell = rootModel.session
    ? preloadAppShell(rootModel.session)
    : undefined
  // after initSession: there is no session to notify on before it
  notifyPluginLoadFailures(rootModel.session, [
    ...(model.pluginLoadFailures ?? []),
    ...pluginManager.installFailures,
  ])
  notifyPermanentPluginSafeMode(rootModel)
  // Here rather than beside the PluginManager above, so the window the crash
  // marker covers includes `configure()` — where a plugin registers its menu
  // items and extension points, and where one that throws takes the app down
  // just as thoroughly as one that throws while its module is evaluated.
  markPermanentPluginLoadFinished()
  await Promise.all([appFrame, appShell])
  await nextTask()
  return pluginManager
}

/**
 * Building the session and rendering the app are each one long task. A chunk
 * that landed meanwhile runs, and starts what waited on it (an assembly's file
 * fetch), only between tasks.
 */
function nextTask() {
  return new Promise(resolve => {
    setTimeout(resolve, 0)
  })
}

function assemblyNamesIn(value: unknown, found = new Set<string>()) {
  if (typeof value === 'object' && value !== null) {
    for (const [key, child] of Object.entries(value)) {
      if (
        (key === 'assembly' || key === 'assemblyName') &&
        typeof child === 'string'
      ) {
        found.add(child)
      } else if (key === 'assemblyNames' && Array.isArray(child)) {
        for (const name of child) {
          if (typeof name === 'string') {
            found.add(name)
          }
        }
      } else {
        assemblyNamesIn(child, found)
      }
    }
  }
  return found
}

/**
 * Start loading the assemblies the session about to open names, so their
 * chromosome lists download beside the session's view and display code rather
 * than after its view exists. A hub session brings its own assemblies.
 */
function preloadSessionAssemblies(
  rootModel: WebRootModel,
  { sessionSource, configSnapshot }: PluginManagerSource,
) {
  const viewsOf = (snapshot: unknown) =>
    typeof snapshot === 'object' && snapshot !== null && 'views' in snapshot
      ? snapshot.views
      : undefined
  const source =
    sessionSource?.type === 'snapshot'
      ? viewsOf(sessionSource.snapshot)
      : sessionSource?.type === 'spec'
        ? viewsOf(sessionSource.spec)
        : sessionSource?.type === 'extend' && sessionSource.init.assembly
          ? sessionSource.init
          : viewsOf(configSnapshot?.defaultSession)
  const { assemblyManager } = rootModel
  for (const name of assemblyNamesIn(source)) {
    if (assemblyManager.has(name)) {
      assemblyManager.waitForAssembly(name).catch(() => {})
    }
  }
}

// Safe mode is silent otherwise: the app comes up looking normal, missing
// whatever those plugins provide. Said on the session because that is the one
// surface that exists by now — the fatal error dialog, which is where safe mode
// is usually entered from, is by definition not on screen if we got this far.
//
// Said for both reasons. `?safeMode` sticks to the url across reloads, so a
// user who asked for it once, or was handed a link carrying it, would otherwise
// be missing their plugins on every visit with nothing on screen saying why.
// Only when there is a list being skipped: an empty one is a no-op, not news.
function notifyPermanentPluginSafeMode(rootModel: WebRootModel) {
  const safeMode = permanentPluginSafeMode()
  if (!safeMode || !readPermanentPlugins().some(p => !p.disabled)) {
    return
  }
  const { reason, suspects } = safeMode
  rootModel.session?.notify(
    [
      reason === 'previousLaunchFailed'
        ? 'Permanently installed plugins were skipped because the last load of this JBrowse did not finish.'
        : 'Permanently installed plugins were skipped because this URL asks for safe mode.',
      suspects.length ? `Loading: ${suspects.join(', ')}.` : '',
      'Tools → Plugin store to switch one off or turn them back on.',
    ]
      .filter(Boolean)
      .join(' '),
    'warning',
  )
}

// Applies the single session the loader resolved. The loader already
// discriminated which kind of session this is; here we just dispatch on
// sessionSource.type. Any failure (a resolved error, or a thrown snapshot)
// falls back to the default session with a user-facing notification.
function initSession(
  rootModel: WebRootModel,
  pluginManager: PluginManager,
  model: PluginManagerSource,
) {
  const { sessionSource } = model
  try {
    const { sessionName } = model
    if (sessionSource?.type === 'error') {
      throw sessionSource.error
    } else if (sessionSource?.type === 'snapshot') {
      rootModel.setSession(sessionSource.snapshot)
      if (sessionSource.notice) {
        rootModel.session?.notify(sessionSource.notice, 'info')
      }
    } else if (sessionSource?.type === 'spec') {
      void loadLinkSpec({ ...sessionSource, sessionName }, pluginManager)
    } else {
      rootModel.startNewSession()
      if (sessionSource?.type === 'extend') {
        const { init, sessionTracks = [] } = sessionSource
        addSessionTracks(rootModel.session, sessionTracks)
        if (rootModel.session && Object.keys(init).length) {
          applyDefaultSessionViewInit(rootModel.session, init)
        }
      }
      if (sessionName) {
        rootModel.renameCurrentSession(sessionName)
      }
      if (sessionSource?.type === 'default' && sessionSource.notice) {
        rootModel.session?.notify(sessionSource.notice, 'warning')
      }
    }
  } catch (e) {
    rootModel.startNewSession()
    // only the browser that saved a local session can open it by its address
    const message = formatSessionError(e)
    rootModel.session?.notifyError(
      sessionSource?.type === 'error' && model.link?.type === 'local'
        ? `${message.replace(/\.+$/, '')}. If you received this URL from another user, request that they send you a session generated with the "Share" button instead of copying and pasting their URL`
        : message,
      e,
      sessionSource?.type === 'snapshot' ? sessionSource.snapshot : undefined,
    )
    console.error(e)
  }
}
