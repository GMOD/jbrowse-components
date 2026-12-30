import { getSnapshot, isAlive, types } from '@jbrowse/mobx-state-tree'
import { autorun } from 'mobx'

import { createPluginManager } from './createPluginManager.ts'
import { loadBoot } from './loadBoot.ts'
import { markPermanentPluginLoadFinished } from './permanentPlugins.ts'

import type { Boot, BootQuestion } from './loadBoot.ts'
import type {
  ReloadPluginManagerCallback,
  SessionSource,
  Snap,
} from './types.ts'
import type { LinkSession } from '@jbrowse/app-core'
import type {
  PluginLoadFailure,
  PluginRecord,
} from '@jbrowse/core/PluginLoader'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'
import type { Instance } from '@jbrowse/mobx-state-tree'

/** A question the load is waiting on, and how to answer it */
export type BootPrompt<Q extends BootQuestion = BootQuestion> = Q & {
  answer: (yes: boolean) => void
}

/**
 * #stateModel SessionLoader
 * #internal app-shell boot wiring, not a user-facing API — kept out of the
 * website docs, documented here for contributors
 * Bootstraps a jbrowse-web session from URL params: resolves the config plus the
 * shared/local session sources, builds the plugin manager, and exposes the
 * loading/error state the app shell renders around.
 */
const SessionLoader = types
  .model('SessionLoader', {
    /**
     * #property
     */
    configPath: types.maybe(types.string),
    /**
     * #property
     * the session the link asks for
     */
    link: types.frozen<LinkSession>({ type: 'default' }),
    /**
     * #property
     * the link's `session=` value as written, for analytics
     */
    sessionQuery: types.maybe(types.string),
    /**
     * #property
     */
    password: types.maybe(types.string),
    /**
     * #property
     */
    adminKey: types.maybe(types.string),
    /**
     * #property
     */
    sessionName: types.maybe(types.string),
    /**
     * #property
     */
    initialTimestamp: types.number,
    /**
     * #property
     */
    configSnapshot: types.frozen<Snap | undefined>(undefined),
    /**
     * #property
     * the preset configSnapshot is the one the replaced app was running, so its
     * plugins load without the trust gate
     */
    configIsLive: false,
    /**
     * #property
     * the single resolved session, also the HMR/reload restore vehicle (preset
     * to a `snapshot` variant when rebuilding from a live session)
     */
    sessionSource: types.frozen<SessionSource | undefined>(undefined),
    /**
     * #property
     * every plugin the app this loader replaces had loaded, set only on a
     * plugin reload; a session entry at one of their urls restores without the
     * trust gate
     */
    previouslyLoadedPlugins: types.frozen<PluginDefinition[] | undefined>(
      undefined,
    ),
    /**
     * #property
     * plugins of a reloaded config the user declined, carried from loader to
     * loader so that no later reload asks about them again
     */
    declinedPlugins: types.frozen<PluginDefinition[]>([]),
  })
  .volatile<{
    prompt: BootPrompt | undefined
    runtimePlugins: PluginRecord[] | undefined
    sessionPlugins: PluginRecord[] | undefined
    pluginLoadFailures: PluginLoadFailure[]
    configError: unknown
    pluginManager: PluginManager | undefined
    pluginManagerBuild: AbortController | undefined
    pluginManagerError: unknown
    buildAutorunDisposer: (() => void) | undefined
    initializeStarted: boolean
    superseded: boolean
  }>(() => ({
    /**
     * #volatile
     */
    prompt: undefined,
    /**
     * #volatile
     */
    runtimePlugins: undefined,
    /**
     * #volatile
     */
    sessionPlugins: undefined,
    /**
     * #volatile
     * Plugins a config or session named that could not be loaded. Collected
     * rather than thrown so the session still opens; reported to the user once
     * it exists (createPluginManager).
     */
    pluginLoadFailures: [],
    /**
     * #volatile
     */
    configError: undefined,
    /**
     * #volatile
     */
    pluginManager: undefined,
    /**
     * #volatile
     * holds the root model of the current activation, from the start of its
     * build; aborting tears it down
     */
    pluginManagerBuild: undefined,
    /**
     * #volatile
     */
    pluginManagerError: undefined,
    /**
     * #volatile
     */
    buildAutorunDisposer: undefined,
    /**
     * #volatile
     * guards the load to run exactly once per loader, even across the
     * activate/deactivate/activate cycle StrictMode drives on mount. Not reset
     * by deactivate (unlike buildAutorunDisposer) so a remount never refetches.
     */
    initializeStarted: false,
    /**
     * #volatile
     * set when a plugin reload has already built the replacement loader, so a
     * second reload request arriving off the same rootModel is declined rather
     * than building a third. A plain unmount (StrictMode's double-invoked
     * effect, a Fast Refresh remount) leaves it false, and that loader is
     * reused as-is.
     */
    superseded: false,
  }))
  .views(self => ({
    /**
     * #getter
     * runtimePlugins is what a load sets and a plugin reload does not preset
     */
    get ready() {
      return self.runtimePlugins !== undefined
    },
  }))
  .actions(self => ({
    /**
     * #action
     */
    setConfigError(error: unknown) {
      self.configError = error
    },
    /**
     * #action
     */
    setPrompt(prompt?: BootPrompt) {
      self.prompt = prompt
    },
    /**
     * #action
     */
    setBoot(boot: Boot) {
      self.configSnapshot = boot.configSnapshot
      self.runtimePlugins = boot.runtimePlugins
      self.sessionPlugins = boot.sessionPlugins
      self.sessionSource = boot.sessionSource
      self.pluginLoadFailures = boot.pluginLoadFailures
      self.declinedPlugins = boot.declinedPlugins
    },
    /**
     * #action
     */
    setPluginManager(pluginManager: PluginManager) {
      self.pluginManager = pluginManager
    },
    /**
     * #action
     */
    setPluginManagerError(error: unknown) {
      self.pluginManagerError = error
    },
    /**
     * #action
     * Builds the pluginManager (and rootModel) from the loaded config/session.
     * Asynchronous because lazily registered state models the session names
     * are loaded first; the result lands via setPluginManager. Idempotent.
     */
    buildPluginManager(reloadCallback: ReloadPluginManagerCallback) {
      if (self.pluginManagerBuild) {
        return
      }
      const build = new AbortController()
      self.pluginManagerBuild = build
      createPluginManager(self, reloadCallback, build.signal).then(
        pm => {
          if (!build.signal.aborted) {
            this.setPluginManager(pm)
          }
        },
        (e: unknown) => {
          if (!build.signal.aborted) {
            console.error(e)
            this.setPluginManagerError(e)
            build.abort()
            markPermanentPluginLoadFinished()
          }
        },
      )
    },
    /**
     * #action
     * Tears down the rootModel. Saves the live session back into sessionSource
     * first so HMR (which reuses this loader) can restore it.
     */
    disposePluginManager() {
      const session = self.pluginManager?.rootModel?.session
      // isAlive check crucial because if not a 'dead' session is
      // snapshotted and the safeReference in activeWidgets is stripped from
      // the snapshot (xref #5414)
      if (session && isAlive(session)) {
        const snapshot = getSnapshot(session)
        self.sessionSource = {
          type: 'snapshot',
          snapshot,
        }
      }
      self.pluginManagerBuild?.abort()
      self.pluginManager = undefined
      self.pluginManagerBuild = undefined
    },
  }))
  .actions(self => ({
    /**
     * #action
     * Runs the load, showing each question it asks as the prompt
     */
    async initialize() {
      try {
        self.setBoot(
          await loadBoot(
            self,
            question =>
              new Promise(resolve => {
                self.setPrompt({
                  ...question,
                  answer: yes => {
                    self.setPrompt(undefined)
                    resolve(yes)
                  },
                })
              }),
          ),
        )
      } catch (e) {
        console.error(e)
        self.setConfigError(e)
      }
    },
    /**
     * #action
     * Attaches a React host: kicks off the one-time config/session load and
     * starts an autorun that fires `buildPluginManager` once `ready` flips
     * true. Idempotent — a second call while already activated is a no-op, and
     * the load only ever runs once (see initializeStarted). Loading lives here
     * rather than in afterCreate so model construction stays side-effect-free
     * and safe under StrictMode's double-invoked useState initializer.
     */
    activate(reloadCallback: ReloadPluginManagerCallback) {
      if (!self.initializeStarted) {
        self.initializeStarted = true
        void this.initialize()
      }
      if (self.buildAutorunDisposer) {
        return
      }
      self.buildAutorunDisposer = autorun(() => {
        if (self.ready) {
          self.buildPluginManager(reloadCallback)
        }
      })
    },
    /**
     * #action
     * Marks this loader as replaced by a newer one, so detaching frees it
     * rather than keeping it warm for a possible re-activation.
     */
    setSuperseded() {
      self.superseded = true
    },
    /**
     * #action
     * Detaches the React host: stops the build autorun and disposes the
     * rootModel.
     */
    deactivate() {
      self.buildAutorunDisposer?.()
      self.buildAutorunDisposer = undefined
      self.disposePluginManager()
    },
  }))

export type SessionLoaderModel = Instance<typeof SessionLoader>

export default SessionLoader
