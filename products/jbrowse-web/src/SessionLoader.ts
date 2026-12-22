import {
  deleteQueryParams,
  hubLinkSpec,
  parseSessionSpec,
  parseSessionTracks,
  resolveShareUrl,
} from '@jbrowse/app-core'
import {
  dropVendoredPlugins,
  holdsPlugin,
  pluginsNotIn,
  resolvedPluginUrl,
} from '@jbrowse/core/pluginDefinitions'
import {
  sessionParamKind,
  sessionParamPayload,
  shareEndpoint,
} from '@jbrowse/core/util'
import { createElementId } from '@jbrowse/core/util/types/mst'
import { getSnapshot, isAlive, types } from '@jbrowse/mobx-state-tree'
import {
  decodeSessionFromUrl,
  scheduleDetachedDestroy,
} from '@jbrowse/product-core'
import { autorun } from 'mobx'

import { clearCrashedSession, readCrashedSession } from './crashedSession.ts'
import { createPluginManager } from './createPluginManager.ts'
import {
  getPermanentPlugins,
  markPermanentPluginLoadFinished,
} from './permanentPlugins.ts'
import { resolveConfigPath } from './resolveConfigPath.ts'
import {
  buildLgvInit,
  fetchRemoteConfig,
  loadPluginRecords,
  readSessionFromIDB,
  readSessionFromStorage,
  writeSessionToIDB,
} from './sessionLoaderHelpers.ts'
import { RELOAD_LOCK_WAIT_MS, claimSessionId } from './sessionLock.ts'
import { configNeedsNoPrompt, untrustedPlugins } from './trustedPlugins.ts'

import type { CrashedSession } from './crashedSession.ts'
import type {
  SessionSnap,
  SessionSource,
  SessionTriagedInfo,
  Snap,
} from './types.ts'
import type {
  PluginLoadFailure,
  PluginRecord,
} from '@jbrowse/core/PluginLoader'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'
import type { Instance, IStateTreeNode } from '@jbrowse/mobx-state-tree'

type ReloadPluginManagerCallback = (
  configSnapshot: Snap,
  sessionSnapshot: Snap,
) => void

// PluginManager types rootModel as AbstractRootModel, which is the shape every
// product shares; `detach` belongs to jbrowse-web's, and this file only ever
// runs against that one. Duck-typed rather than imported because rootModel.ts
// is downstream of here, through createPluginManager.
interface DetachableRootModel extends IStateTreeNode {
  detach: () => void
}

// Detach now, destroy on a later task: this can run from a React effect
// cleanup, and React reads the outgoing props after that. The destroy is not
// optional, since plugins rely on the `beforeDestroy` hooks it runs. ADR-069.
function tearDownRootModel({ rootModel }: PluginManager) {
  if (rootModel) {
    ;(rootModel as unknown as DetachableRootModel).detach()
    scheduleDetachedDestroy(rootModel)
  }
}

// a plugin reload restores the live session, and a `local-` url one saved here
function restoresOwnSession(loader: {
  previouslyLoadedPlugins: PluginDefinition[] | undefined
  sessionQueryType: string | undefined
}) {
  return (
    loader.previouslyLoadedPlugins !== undefined ||
    loader.sessionQueryType === 'local'
  )
}

function loadsFromAnyOf(
  definition: PluginDefinition,
  loaded: PluginDefinition[],
) {
  const url = resolvedPluginUrl(definition)
  return url !== undefined && loaded.some(l => resolvedPluginUrl(l) === url)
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
    loc: types.maybe(types.string),
    /**
     * #property
     */
    sessionTracks: types.maybe(types.string),
    /**
     * #property
     */
    assembly: types.maybe(types.string),
    /**
     * #property
     */
    tracks: types.maybe(types.string),
    /**
     * #property
     * comma-separated chromosome names to restrict a whole-genome view to (no
     * `loc`), e.g. the main chromosomes without unplaced/alt contigs
     */
    regions: types.maybe(types.string),
    /**
     * #property
     */
    tracklist: types.maybe(types.boolean),
    /**
     * #property
     */
    highlight: types.maybe(types.string),
    /**
     * #property
     */
    nav: types.maybe(types.boolean),
    /**
     * #property
     * when true, jb1-style URL params (loc/tracks/highlight/...) navigate
     * within the configured defaultSession instead of replacing it
     */
    extendSession: types.maybe(types.boolean),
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
    hubURL: types.maybe(types.array(types.string)),
    /**
     * #property
     */
    configSnapshot: types.frozen<Snap | undefined>(undefined),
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
  })
  .volatile<{
    sessionTriaged: SessionTriagedInfo | undefined
    crashedSession: CrashedSession | undefined
    runtimePlugins: PluginRecord[] | undefined
    sessionPlugins: PluginRecord[] | undefined
    pluginLoadFailures: PluginLoadFailure[]
    configError: unknown
    pluginManager: PluginManager | undefined
    pluginManagerBuild: Promise<PluginManager> | undefined
    pluginManagerError: unknown
    buildAutorunDisposer: (() => void) | undefined
    initializeStarted: boolean
    superseded: boolean
  }>(() => ({
    /**
     * #volatile
     */
    sessionTriaged: undefined,
    /**
     * #volatile
     * Set when the local session this boot was asked to restore is the one a
     * previous boot of this tab crashed on. Holds the session at the offer
     * instead of restoring it — see fetchLocalSession.
     */
    crashedSession: undefined,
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
     * the current activation's createPluginManager call. A build that lands
     * when this no longer holds it is torn down instead of installed.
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
     * guards initialize() to run exactly once per loader, even across the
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
     * the `session=` URL param's kind (`share`/`spec`/`encoded`/`json`/
     * `local`), or undefined when it names none
     */
    get sessionQueryType() {
      return self.sessionQuery ? sessionParamKind(self.sessionQuery) : undefined
    },
    /**
     * #getter
     */
    get isHubSession() {
      // length, not presence: `&hubURL=` (or `&hubURL=,,`) parses to an empty
      // array, which is still truthy, and routing on it opened a session with
      // no hub in it and no diagnostic. An empty list is no hub, so fall
      // through to the normal default session.
      return !!self.hubURL?.length
    },
    /**
     * #getter
     */
    get isJb1StyleSession() {
      return !!(self.loc || self.assembly)
    },
    /**
     * #getter
     * reads the opt-in `&extendSession=true` URL param that makes jb1-style
     * params layer onto the configured defaultSession instead of replacing it
     */
    get extendDefaultSession() {
      return !!self.extendSession
    },
    /**
     * #getter
     */
    get pluginsLoaded() {
      // session-plugins are only needed when restoring a full session snapshot
      const needSessionPlugins = self.sessionSource?.type === 'snapshot'
      return Boolean(
        self.runtimePlugins && (!needSessionPlugins || self.sessionPlugins),
      )
    },
    /**
     * #getter
     */
    get isSessionLoaded() {
      return self.sessionSource !== undefined
    },
    /**
     * #getter
     */
    get sessionTracksParsed() {
      return parseSessionTracks(self.sessionTracks) ?? []
    },
    /**
     * #getter
     * the loc/assembly/tracks/... URL shorthand as a LinearGenomeView init.
     * One place, because all three consumers (a fresh jb1-style spec, the
     * layer-onto-defaultSession path, and the shorthand riding along on a hub)
     * must read exactly the same params — a getter that forgot one would drop
     * it on only one of the three routes. Keys the URL omits are absent, not
     * undefined (see buildLgvInit).
     */
    get urlViewInit() {
      return buildLgvInit({
        loc: self.loc,
        assembly: self.assembly,
        tracks: self.tracks,
        tracklist: self.tracklist,
        nav: self.nav,
        highlight: self.highlight,
        regions: self.regions,
      })
    },
    /**
     * #getter
     */
    get resolvedConfigPath() {
      return resolveConfigPath(self.configPath)
    },
  }))
  .views(self => ({
    /**
     * #getter
     */
    get ready(): boolean {
      // runtimePlugins and configSnapshot are committed together in
      // loadConfigAndPlugins, so pluginsLoaded implies configSnapshot is set
      return self.isSessionLoaded && !self.configError && self.pluginsLoaded
    },
    /**
     * #getter
     * URL-derived init (loc/tracks/highlight/...) applied onto the
     * defaultSession's first view when `extendDefaultSession` is enabled,
     * otherwise undefined
     *
     * Gated on the init being non-empty rather than on `isJb1StyleSession`
     * (loc || assembly): applyDefaultSessionViewInit resolves the assembly from
     * the view itself, so `&extendSession=true&tracks=…` (adding tracks to a
     * curated defaultSession, with no navigation) applies even without a
     * `&loc=`.
     */
    get defaultSessionViewInit() {
      const init = self.urlViewInit
      return self.extendDefaultSession && Object.keys(init).length
        ? init
        : undefined
    },
    /**
     * #getter
     * `&sessionTracks=` to add to the configured defaultSession, so that
     * `&tracks=` on the same link can name them
     */
    get defaultSessionTracks() {
      return self.extendDefaultSession ? self.sessionTracksParsed : []
    },
    /**
     * #getter
     * names the params of a link that says how to draw a view but not which
     * one, so the default session opens without them
     */
    get unappliedParamsNotice() {
      const params = [
        ...Object.keys(self.urlViewInit),
        ...(self.sessionTracks ? ['sessionTracks'] : []),
      ].filter(key => key !== 'loc' && key !== 'assembly')
      return params.length && !self.extendDefaultSession
        ? `${params.map(key => `&${key}=`).join(', ')} in this link needs &assembly= or &loc= to open a view with, or &extendSession=true to apply to the default session, so the default session was opened without it.`
        : undefined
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
     * Production code commits plugins through `setConfigAndPlugins`, which pairs
     * them with the config snapshot so `ready` can't observe one without the
     * other; this sets them alone, for tests driving the loader's state directly.
     */
    setRuntimePlugins(plugins: PluginRecord[]) {
      self.runtimePlugins = plugins
    },
    /**
     * #action
     */
    setSessionPlugins(plugins: PluginRecord[]) {
      self.sessionPlugins = plugins
    },
    /**
     * #action
     * Records plugins that failed to load. Appends, because a session's plugins
     * and its config's plugins are loaded by separate passes and both can fail.
     */
    addPluginLoadFailures(failures: PluginLoadFailure[]) {
      self.pluginLoadFailures = [...self.pluginLoadFailures, ...failures]
    },
    /**
     * #action
     * Commits config + plugins in a single action so reactions never observe
     * runtimePlugins set while configSnapshot is still undefined (which would
     * build the rootModel with `jbrowse: undefined`).
     */
    setConfigAndPlugins(snap: Snap, plugins: PluginRecord[]) {
      self.runtimePlugins = plugins
      self.configSnapshot = snap
    },
    /**
     * #action
     */
    setSessionTriaged(args?: SessionTriagedInfo) {
      self.sessionTriaged = args
    },
    /**
     * #action
     */
    setCrashedSession(args?: CrashedSession) {
      self.crashedSession = args
    },
    /**
     * #action
     * Forgets the `session=` this boot was asked for, once it has decided not
     * to open it (crash recovery's "start fresh"). Its own action rather than a
     * write in that one, which is async — past its first await an MST action is
     * no longer in an action.
     */
    clearSessionQuery() {
      self.sessionQuery = undefined
    },
    /**
     * #action
     * Sets the resolved session that the build will apply. Producer of every
     * loadSessionByType branch; consumed once by initSession.
     */
    setSessionSource(source: SessionSource) {
      self.sessionSource = source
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
      const build = createPluginManager(self, reloadCallback)
      self.pluginManagerBuild = build
      build.then(
        pm => {
          if (self.pluginManagerBuild === build) {
            this.setPluginManager(pm)
          } else {
            tearDownRootModel(pm)
          }
        },
        (e: unknown) => {
          console.error(e)
          if (self.pluginManagerBuild === build) {
            this.setPluginManagerError(e)
          }
          markPermanentPluginLoadFinished()
        },
      )
    },
    /**
     * #action
     * Tears down the rootModel. Saves the live session back into sessionSource
     * first so HMR (which reuses this loader) can restore it.
     */
    disposePluginManager() {
      const pm = self.pluginManager
      if (pm?.rootModel) {
        const { session } = pm.rootModel
        // isAlive check crucial because if not a 'dead' session is
        // snapshotted and the safeReference in activeWidgets is stripped from
        // the snapshot (xref #5414)
        if (session && isAlive(session)) {
          const snapshot = getSnapshot(session)
          self.sessionSource = {
            type: 'snapshot',
            snapshot,
          }
          // pluginsLoaded treats a 'snapshot' source as requiring
          // sessionPlugins; a default/spec/hub session never loaded any, so
          // without this `ready` would stay false (app stuck on Loading) if
          // the same loader is ever re-activated after this dispose. The
          // already-loaded records restore the snapshot as-is.
          self.sessionPlugins ??= []
        }
        tearDownRootModel(pm)
      }
      self.pluginManager = undefined
      self.pluginManagerBuild = undefined
    },
  }))
  .actions(self => ({
    /**
     * #action
     * Resolves a config: loads its plugin records, then commits them together
     * with configSnapshot in a single action (setConfigAndPlugins) so `ready`
     * never observes plugins-loaded-but-config-undefined.
     */
    async loadConfigAndPlugins(snap: Snap & { plugins?: PluginDefinition[] }) {
      try {
        // The user's permanent plugins load beside the config's own, and the
        // config's entry wins a collision — it is pinned to the version this
        // deployment was built against, matching both the session-plugin dedupe
        // in loadSession and Desktop's global-plugin merge.
        //
        // No trust gate, and that asymmetry is deliberate: a config's plugins
        // can arrive from another origin by link, while this list is only ever
        // written by a click inside this app on this config.
        const configPlugins = snap.plugins ?? []
        const { records, failures } = await loadPluginRecords([
          ...configPlugins,
          ...pluginsNotIn(getPermanentPlugins(), configPlugins),
        ])
        self.addPluginLoadFailures(failures)
        self.setConfigAndPlugins(
          snap,
          records.map(record => ({
            ...record,
            home: configPlugins.some(c => holdsPlugin(c, record.definition))
              ? 'config'
              : 'permanent',
          })),
        )
      } catch (e) {
        console.error(e)
        self.setConfigError(e)
        // an error on screen is proof the tab survived this load, which is all
        // the crash marker asks; left armed, a config an admin later fixes
        // would still put the user's permanent plugins into safe mode
        markPermanentPluginLoadFinished()
      }
    },
    /**
     * #action
     */
    async loadSession(
      snap: SessionSnap,
      userAcceptedConfirmation?: boolean,
      declined: PluginDefinition[] = [],
    ) {
      try {
        // Two sets are dropped before anything is fetched. The vendored ones,
        // because core already registers what they provide; and the ones the
        // config's own list already loaded, because PluginManager.addPlugin
        // refuses a second copy by name anyway — so web was fetching and
        // evaluating a duplicate bundle, and putting it through the trust gate,
        // to arrive where it already was. react-app and desktop both dedupe at
        // the equivalent seam and web was the one product that did not.
        //
        // The config's entry is the one kept, matching those two products and the
        // merge order in createPluginManager: a config and a session naming the
        // same plugin at different pinned versions run the config's version, as
        // they did before this dedupe. `initialize` awaits loadConfig before any
        // route reaches here, so runtimePlugins is settled.
        const sessionPlugins = pluginsNotIn(
          dropVendoredPlugins(snap.sessionPlugins ?? []),
          (self.runtimePlugins ?? []).map(r => r.definition),
        ).filter(d => !declined.includes(d))
        const unvetted = sessionPlugins.filter(
          d => !loadsFromAnyOf(d, self.previouslyLoadedPlugins ?? []),
        )
        const { untrusted, storeUnreachable } = await untrustedPlugins(
          userAcceptedConfirmation ? [] : unvetted,
        )
        if (untrusted.length === 0) {
          const { records, failures } = await loadPluginRecords(sessionPlugins)
          self.addPluginLoadFailures(failures)
          self.setSessionPlugins(
            records.map(record => ({ ...record, home: 'session' })),
          )
          self.setSessionSource({
            type: 'snapshot',
            snapshot: snap,
          })
        } else {
          self.setSessionTriaged({
            snap,
            origin: restoresOwnSession(self) ? 'own' : 'session',
            reason: untrusted,
            storeUnreachable,
          })
        }
      } catch (e) {
        console.error(e)
        self.setSessionSource({
          type: 'error',
          error: e,
        })
      }
    },
    /**
     * #action
     */
    async fetchConfig() {
      const configPath = self.resolvedConfigPath
      // ?config=none skips loading; useful for ?hubURL which may not need a
      // config (but can still be combined with one if e.g. config has plugins)
      if (configPath === 'none') {
        // commit an empty config so `ready` can flip true; otherwise
        // runtimePlugins stays undefined and the app loads forever
        await this.loadConfigAndPlugins({})
      } else {
        const { config, configUri } = await fetchRemoteConfig(configPath)
        // Vendored plugins (e.g. MafViewer) are dropped at load time because
        // core already provides them, so they must not trip the cross-origin
        // trust prompt either — otherwise every remote config that still lists
        // one (jbrowse.org demos do) needs a needless "trust this plugin" click.
        const { untrusted, storeUnreachable } = await untrustedPlugins(
          configNeedsNoPrompt(configUri, window.location)
            ? []
            : dropVendoredPlugins(config.plugins ?? []),
        )
        if (untrusted.length > 0) {
          self.setSessionTriaged({
            snap: config,
            origin: 'config',
            reason: untrusted,
            storeUnreachable,
          })
        } else {
          await this.loadConfigAndPlugins(config)
        }
      }
    },
    /**
     * #action
     * Loads a session that arrived from OUTSIDE this browser's local storage
     * (a share link, a url-encoded/json session, or a triage-accepted session)
     * and gives it a fresh local id. The new id makes it an independent local
     * session, so opening the same external URL in two tabs doesn't make them
     * autosave over each other. Contrast `fetchLocalSession`, which restores an
     * already-local session and keeps its id. Pass `userAcceptedConfirmation`
     * when the caller has shown the user a plugin triage dialog and they
     * accepted.
     */
    async loadImportedSession(
      session: Snap,
      userAcceptedConfirmation?: boolean,
    ) {
      const newId = createElementId()
      await this.loadSession(
        {
          ...session,
          id: newId,
        },
        userAcceptedConfirmation,
      )
    },
    /**
     * #action
     * Restores the session named by the URL's `local-<id>`, tried in
     * sessionStorage (this tab's current) then IndexedDB (shared autosave).
     *
     * Either hit keeps id = query unless another live tab holds that id's lock
     * (sessionLock.ts). A duplicated tab copies sessionStorage, and a copied
     * URL finds the row in IndexedDB; when the original tab is still open, a
     * fresh id is forked so the two don't autosave over one row. Keeping the id
     * otherwise is what stops a reload, or a bookmark revisited, from adding a
     * duplicate row each time. Without Web Locks an IndexedDB hit always forks,
     * since nothing can say whether another tab has it open.
     *
     * Ahead of both, the one case where restoring is the wrong answer: this tab
     * already opened this exact session and crashed to the app-level
     * ErrorBoundary doing it. The autosave rewrote the snapshot at most 400ms
     * before that, so `FatalErrorDialog`'s **Refresh** lands back here and
     * crashes again — the loop this offer breaks. The marker names the id in
     * the URL rather than the id that got loaded, so a forked load is still
     * recognized.
     */
    async fetchLocalSession() {
      const query = sessionParamPayload(self.sessionQuery!)
      const crashed = readCrashedSession()
      if (crashed?.id === query) {
        self.setCrashedSession(crashed)
        return
      }
      const fromStorage = readSessionFromStorage(query)
      const snap = fromStorage ?? (await readSessionFromIDB(query))
      if (!snap) {
        throw new Error('Local session not found')
      }
      const claim = await claimSessionId(query, {
        waitMs: RELOAD_LOCK_WAIT_MS,
      })
      if (claim === 'claimed' || (claim === 'unsupported' && fromStorage)) {
        await this.loadSession({ ...snap, id: query })
      } else {
        await this.loadImportedSession(snap)
      }
    },
    /**
     * #action
     * a session carried whole in the link (`encoded-`, `json-`) or uploaded
     * behind it (`share-`, read from the share service the config names)
     */
    async decodeImportedSession() {
      await this.loadImportedSession(
        await decodeSessionFromUrl(self.sessionQuery!, {
          loadUrl: shareEndpoint(
            resolveShareUrl(self.configSnapshot, window.location.href),
            'load',
          ),
          password: self.password,
        }),
      )
    },
    /**
     * #action
     */
    decodeSessionSpec() {
      self.setSessionSource({
        type: 'spec',
        spec: parseSessionSpec(sessionParamPayload(self.sessionQuery!)),
      })
    },
    /**
     * #action
     */
    decodeJb1StyleSession() {
      self.setSessionSource({
        type: 'spec',
        spec: {
          sessionTracks: self.sessionTracksParsed,
          views: [{ type: 'LinearGenomeView', ...self.urlViewInit }],
        },
      })
    },
    /**
     * #action
     */
    decodeHubSpec() {
      // the spec parseSessionSpecUrl builds for the same link, so a hub link
      // opens the same session here as in Desktop. The hubURL copy is
      // detached: sessionSource is a types.frozen prop, and self.hubURL a live
      // node of this loader's own tree
      self.setSessionSource({
        type: 'spec',
        ...hubLinkSpec(
          [...(self.hubURL ?? [])],
          self.urlViewInit,
          self.sessionTracksParsed,
        ),
      })
    },
  }))
  .actions(self => ({
    /**
     * #action
     */
    async loadSessionByType() {
      try {
        if (self.sessionSource) {
          // plugin reload: the live session can hold entries nothing vetted (a
          // dedupe-dropped one, or one a session opened in-app brought), so it
          // is gated like any other; see previouslyLoadedPlugins
          if (self.sessionSource.type === 'snapshot' && !self.sessionPlugins) {
            await self.loadSession(self.sessionSource.snapshot as SessionSnap)
          }
        } else if (self.sessionQueryType === 'spec') {
          self.decodeSessionSpec()
        } else if (
          self.sessionQueryType === 'share' ||
          self.sessionQueryType === 'encoded' ||
          self.sessionQueryType === 'json'
        ) {
          await self.decodeImportedSession()
        } else if (self.sessionQueryType === 'local') {
          await self.fetchLocalSession()
        } else if (self.isHubSession) {
          // Above the loc/assembly shorthand: a hub is the only param
          // that brings its own assemblies and tracks, so a link carrying both
          // is asking to navigate *inside* the hub. The shorthand rides along
          // on the hub session (see decodeHubSpec), `&extendSession=true`
          // included: the hub is the base it layers onto.
          self.decodeHubSpec()
        } else if (self.extendDefaultSession && self.isJb1StyleSession) {
          // `&extendSession=true` names the *config's* defaultSession as the
          // thing to layer onto, so the shorthand doesn't build a session of its
          // own here — it is applied to the default one in initSession, via
          // defaultSessionViewInit.
          self.setSessionSource({ type: 'default' })
        } else if (self.isJb1StyleSession) {
          // the loc/assembly/tracks shorthand ranks below every explicit
          // `session=` prefix: an explicit session always wins over a stray
          // loc (generated URLs never combine them — loc is stripped once
          // consumed — so this only disambiguates hand-crafted URLs)
          self.decodeJb1StyleSession()
        } else if (self.sessionQuery) {
          throw new Error(
            `Unrecognized URL session format: "${self.sessionQuery}"`,
          )
        } else {
          self.setSessionSource({
            type: 'default',
            notice: self.unappliedParamsNotice,
          })
        }
      } catch (e) {
        console.error(e)
        self.setSessionSource({ type: 'error', error: e })
      }
    },
    /**
     * #action
     */
    async loadConfig() {
      if (self.configSnapshot) {
        // HMR / reload: snapshot already URI-stamped, just (re)load plugins;
        // re-committing the same configSnapshot is a harmless no-op
        await self.loadConfigAndPlugins(self.configSnapshot)
      } else {
        await self.fetchConfig()
      }
    },
    /**
     * #action
     * Commits a config snapshot that was surfaced via triage: loads its plugins
     * with a fresh id, clears the (config) triage, then resolves the session.
     * Session loading is deferred to here — `initialize` skips it while a config
     * triage is pending — so the session resolves against the committed config
     * and an untrusted session can't clobber the still-pending config triage
     * (which would otherwise leave the config uncommitted and `ready` stuck).
     * loadSessionByType may itself surface a new (session) triage.
     */
    async applyTriagedConfig(snap: Snap) {
      self.setSessionTriaged(undefined)
      await self.loadConfigAndPlugins(snap)
      await this.loadSessionByType()
    },
    /**
     * #action
     * Loads a triaged session as it stands: an imported one already has its
     * fresh id, and a local one keeps the id its autosave row is under.
     * Clearing the triage first unmounts the dialog, so a second click cannot
     * load it twice.
     */
    async acceptTriagedSession(snap: SessionSnap) {
      self.setSessionTriaged(undefined)
      await self.loadSession(snap, true)
    },
    /**
     * #action
     * Declining a link's plugins opens the default session. Declining them for
     * the user's own session restores it whole and leaves them unloaded.
     */
    async declineTriagedSession(
      snap: SessionSnap,
      declined: PluginDefinition[],
    ) {
      self.setSessionTriaged(undefined)
      if (restoresOwnSession(self)) {
        await self.loadSession(snap, true, declined)
      } else {
        self.setSessionSource({ type: 'default' })
      }
    },
    /**
     * #action
     * The crash offer's "open it anyway": the user may know the cause was
     * transient (a lazy chunk that failed to fetch, a plugin that has since
     * loaded), so this restores exactly what the boot would have restored.
     *
     * The marker is cleared first, because fetchLocalSession re-reads it and
     * would otherwise show the crash offer again instead of loading. If this
     * crashes again the ErrorBoundary writes a fresh marker, so the offer
     * returns on the next boot.
     *
     * Loads through loadSessionByType, the dispatch an ordinary boot takes,
     * so it shares that path's catch: "Local session not found" (the snapshot
     * moved while the offer was up) becomes an error sessionSource instead of
     * an unhandled rejection from a button click.
     */
    async openCrashedSession() {
      clearCrashedSession()
      self.setCrashedSession(undefined)
      await this.loadSessionByType()
    },
    /**
     * #action
     * The crash offer's other half: boot the way a first visit would, WITHOUT
     * destroying the session that crashed.
     *
     * The crashed session is saved explicitly first. The sessionStorage copy
     * is the fresher of the two autosaves, and the new session's autosave is
     * about to overwrite it, so a session that crashed within the first 400ms
     * would otherwise be lost. Afterwards it is an ordinary row in the
     * autosave list, reopenable from the session manager.
     *
     * `session=local-<id>` is then removed from the URL. The marker is
     * already cleared, so without this the next reload would restore the
     * declined session. Only that param is removed, unlike `factoryReset`,
     * which drops the config and every other option.
     *
     * A session the database refuses keeps the offer up, marked `unsaved`, and
     * a second call then lets it go.
     */
    async startFreshSession() {
      const { crashedSession } = self
      // no sessionStorage copy means this id was never this tab's own current
      // session — fetchLocalSession's IndexedDB branch, where it is already a
      // row in the autosave database and there is nothing to rescue
      const snap = crashedSession
        ? readSessionFromStorage(crashedSession.id)
        : undefined
      if (
        crashedSession &&
        snap &&
        !crashedSession.unsaved &&
        !(await writeSessionToIDB(snap, self.configPath ?? ''))
      ) {
        self.setCrashedSession({ ...crashedSession, unsaved: true })
        return
      }
      clearCrashedSession()
      self.setCrashedSession(undefined)
      deleteQueryParams(['session'])
      // and out of the loader too, so the two readings of "which session did
      // this boot ask for" agree — doAnalytics reports sessionQuery, and a
      // plugin reload rebuilds the next loader from this one's snapshot
      self.clearSessionQuery()
      self.setSessionSource({ type: 'default' })
    },
    /**
     * #action
     * A config error short-circuits session loading: the try/catch sits at
     * this level so loadSessionByType is skipped on config failure.
     */
    async initialize() {
      try {
        await this.loadConfig()
        // Skip session loading when the config didn't fully resolve:
        // - a pending (config) triage defers it until the user accepts via
        //   applyTriagedConfig, which resolves the session against the
        //   committed config
        // - a config/plugin error (swallowed into configError by
        //   loadConfigAndPlugins, so it never reaches the catch below) makes
        //   session loading pointless — `ready` gates on !configError, so the
        //   error banner shows and no plugin manager is built regardless
        if (!self.sessionTriaged && !self.configError) {
          await this.loadSessionByType()
        }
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
