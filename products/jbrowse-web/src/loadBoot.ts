import {
  deleteQueryParams,
  resolveShareUrl,
  sessionLastUsed,
} from '@jbrowse/app-core'
import {
  dropVendoredPlugins,
  holdsPlugin,
  pluginsNotIn,
  resolvedPluginUrl,
} from '@jbrowse/core/pluginDefinitions'
import { shareEndpoint } from '@jbrowse/core/util'
import { holdCrashReports } from '@jbrowse/core/util/crashReports'
import { createElementId } from '@jbrowse/core/util/types/mst'
import { decodeSessionFromUrl } from '@jbrowse/product-core'

import { clearCrashedSession, readCrashedSession } from './crashedSession.ts'
import {
  getPermanentPlugins,
  markPermanentPluginLoadFinished,
} from './permanentPlugins.ts'
import { configKey, resolveConfigPath } from './resolveConfigPath.ts'
import {
  FROM_ANOTHER_CONFIG,
  ORIGINAL_NOT_SAVED,
  SAVED_ELSEWHERE,
  copyNotice,
  namedAsCopy,
} from './sessionCopy.ts'
import {
  fetchRemoteConfig,
  loadPluginRecords,
  markTabCopySaved,
  readSessionFromIDB,
  readSessionFromStorage,
  readSessionMetadata,
  writeSessionToIDB,
} from './sessionLoaderHelpers.ts'
import { RELOAD_LOCK_WAIT_MS, claimSessionId } from './sessionLock.ts'
import { configNeedsNoPrompt, untrustedPlugins } from './trustedPlugins.ts'

import type { CrashedSession } from './crashedSession.ts'
import type { SessionSnap, SessionSource, Snap } from './types.ts'
import type { LinkSession } from '@jbrowse/app-core'
import type {
  PluginLoadFailure,
  PluginRecord,
} from '@jbrowse/core/PluginLoader'
import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'

export interface BootRequest {
  configPath?: string
  password?: string
  link: LinkSession
  // the link's `sessionName=`. A `local-` session keeps the name it is saved
  // under, which a visit to an old bookmark would otherwise overwrite
  sessionName?: string
  // set on a plugin reload, which restores the live app rather than the link
  configSnapshot?: Snap
  // configSnapshot is the config the replaced app was running, whose plugins
  // were vetted when it loaded or installed by the user since
  configIsLive?: boolean
  sessionSource?: SessionSource
  // every plugin the app being replaced had loaded, which restore without the
  // trust gate
  previouslyLoadedPlugins?: PluginDefinition[]
  // plugins of a reloaded config the user has declined since the page opened
  declinedPlugins?: PluginDefinition[]
}

/** Everything a root model is built from */
export interface Boot {
  configSnapshot: Snap
  runtimePlugins: PluginRecord[]
  sessionPlugins: PluginRecord[]
  sessionSource: SessionSource
  // plugins that could not be loaded, reported once there is a session to
  // report them on
  pluginLoadFailures: PluginLoadFailure[]
  declinedPlugins: PluginDefinition[]
}

/** Plugins nothing vouches for, and what lists them */
export interface PluginsQuestion {
  type: 'plugins'
  // `own` is the user's own session: a plugin reload's, or one saved here.
  // `reload` is a config a plugin reloaded the app on
  origin: 'config' | 'reload' | 'session' | 'own'
  reason: PluginDefinition[]
  storeUnreachable: boolean
}

/** The session asked for is the one this tab last crashed on */
export interface CrashedQuestion extends CrashedSession {
  type: 'crashed'
  // starting over tried to keep it in the autosave list and could not
  unsaved?: boolean
}

export type BootQuestion = PluginsQuestion | CrashedQuestion

/** Puts a question to the user: true trusts the plugins, or opens the session */
export type Ask = (question: BootQuestion) => Promise<boolean>

type LoadedSession = Pick<Boot, 'sessionSource'> &
  Partial<Pick<Boot, 'sessionPlugins' | 'pluginLoadFailures'>>

/**
 * Loads what the app is built from: the config and its plugins, then the
 * session and its own. A config that cannot be loaded throws. A session that
 * cannot be is an `error` source, which the app opens with.
 */
export async function loadBoot(request: BootRequest, ask: Ask): Promise<Boot> {
  // before the plugins load, since it forgets which scripts were a plugin's
  holdCrashReports()
  const { configSnapshot, declined } = request.configSnapshot
    ? await vetReloadedConfig(request.configSnapshot, request, ask)
    : {
        configSnapshot: await fetchConfig(request.configPath, ask),
        declined: [],
      }
  const { records, failures } = await loadConfigPlugins(configSnapshot)
  const {
    sessionSource,
    sessionPlugins = [],
    pluginLoadFailures = [],
  } = await resolveSession(request, configSnapshot, records, declined, ask)
  return {
    configSnapshot,
    runtimePlugins: records,
    sessionPlugins,
    sessionSource,
    pluginLoadFailures: [...failures, ...pluginLoadFailures],
    declinedPlugins: [...(request.declinedPlugins ?? []), ...declined],
  }
}

async function fetchConfig(path: string | undefined, ask: Ask): Promise<Snap> {
  const configPath = resolveConfigPath(path)
  // for a link that needs no config, such as a hub's
  if (configPath === 'none') {
    return {}
  }
  const { config, configUri } = await fetchRemoteConfig(configPath)
  if (!configNeedsNoPrompt(configUri, window.location)) {
    const declined = await declinedConfigPlugins(
      config.plugins ?? [],
      'config',
      ask,
    )
    // declining leaves the page (SessionTriaged), and until it has, the throw
    // keeps them unloaded
    if (declined.length) {
      throw new Error('The plugins this config lists were declined')
    }
  }
  return config
}

/**
 * A plugin can reload the app on a config it got elsewhere, so what that config
 * adds to the plugins already running is vetted like a cross-origin one's.
 * Declining opens the config without them, rather than leaving the page, where
 * the site's own config would only lead back to the same question.
 */
async function vetReloadedConfig(
  config: Snap & { plugins?: PluginDefinition[] },
  {
    configIsLive,
    previouslyLoadedPlugins = [],
    declinedPlugins = [],
  }: BootRequest,
  ask: Ask,
) {
  if (configIsLive) {
    return { configSnapshot: config, declined: [] }
  }
  const { plugins = [] } = config
  const added = plugins.filter(d => !loadsFromAnyOf(d, previouslyLoadedPlugins))
  const before = added.filter(d => loadsFromAnyOf(d, declinedPlugins))
  const now = await declinedConfigPlugins(
    added.filter(d => !before.includes(d)),
    'reload',
    ask,
  )
  const declined = [...before, ...now]
  return {
    configSnapshot: declined.length
      ? { ...config, plugins: plugins.filter(d => !declined.includes(d)) }
      : config,
    declined,
  }
}

/**
 * Asks about the plugins of a config that nothing vouches for, and returns the
 * ones declined
 */
async function declinedConfigPlugins(
  plugins: PluginDefinition[],
  origin: 'config' | 'reload',
  ask: Ask,
) {
  const { untrusted, storeUnreachable } = await untrustedPlugins(
    dropVendoredPlugins(plugins),
  )
  const trusted =
    !untrusted.length ||
    (await ask({
      type: 'plugins',
      origin,
      reason: untrusted,
      storeUnreachable,
    }))
  return trusted ? [] : untrusted
}

/**
 * The user's permanent plugins load beside the config's, whose entry wins a
 * collision: it is pinned to the version this deployment was built against.
 *
 * No trust gate on them, unlike a config's: only a click inside this app on
 * this config writes that list.
 */
async function loadConfigPlugins(
  config: Snap & { plugins?: PluginDefinition[] },
) {
  const configPlugins = config.plugins ?? []
  const permanentPlugins = getPermanentPlugins()
  try {
    const { records, failures } = await loadPluginRecords([
      ...configPlugins,
      ...pluginsNotIn(permanentPlugins, configPlugins),
    ])
    return {
      failures,
      records: records.map((record): PluginRecord => ({
        ...record,
        home: configPlugins.some(c => holdsPlugin(c, record.definition))
          ? 'config'
          : 'permanent',
      })),
    }
  } catch (e) {
    // an error on screen is proof the tab survived this load, which is all
    // the crash marker asks
    markPermanentPluginLoadFinished()
    throw e
  }
}

async function resolveSession(
  request: BootRequest,
  config: Snap,
  runtimePlugins: PluginRecord[],
  declined: PluginDefinition[],
  ask: Ask,
): Promise<LoadedSession> {
  const {
    link,
    sessionName,
    sessionSource,
    previouslyLoadedPlugins,
    password,
  } = request
  const origin =
    previouslyLoadedPlugins || link.type === 'local' ? 'own' : 'session'
  const loadSnapshot = (snapshot: SessionSnap, notice?: string) =>
    loadSessionSnapshot(
      snapshot,
      { origin, runtimePlugins, previouslyLoadedPlugins, declined, notice },
      ask,
    )
  try {
    if (sessionSource) {
      return sessionSource.type === 'snapshot'
        ? await loadSnapshot(sessionSource.snapshot)
        : { sessionSource }
    } else if (link.type === 'imported') {
      // read from the share service the config names, for a `share-` one
      const session = await decodeSessionFromUrl(link.session, {
        loadUrl: shareEndpoint(
          resolveShareUrl(config, window.location.href),
          'load',
        ),
        password,
      })
      return await loadSnapshot(
        withoutId(sessionName ? { ...session, name: sessionName } : session),
      )
    } else if (link.type === 'local') {
      const crashed = readCrashedSession()
      if (
        crashed?.id === link.id &&
        !(await reopensCrashedSession(crashed, request.configPath, ask))
      ) {
        return { sessionSource: { type: 'default' } }
      }
      const { snapshot, notice } = await readLocalSession(
        link.id,
        configKey(request.configPath),
      )
      return await loadSnapshot(snapshot, notice)
    } else {
      return { sessionSource: link }
    }
  } catch (error) {
    console.error(error)
    return { sessionSource: { type: 'error', error } }
  }
}

/**
 * An imported session, or a copy, is a new local one, so opening one link in two
 * tabs does not make them autosave over each other. Without an id, since one
 * says the session is saved under it (`BaseRootModel.setSession`).
 */
function withoutId(session: Snap): SessionSnap {
  const { id: _id, ...rest } = session
  return rest
}

/** A copy saved here before it opens */
function withFreshId(session: Snap): SessionSnap & { id: string } {
  return { ...session, id: createElementId() }
}

/**
 * Loads a session's own plugins, asking first about any nothing vouches for.
 * Declining them for a link's session opens the default one instead. Declining
 * them for the user's own restores it whole and leaves them unloaded.
 *
 * Not loaded: the vendored ones, which core provides, the ones the config
 * lists, whose version is the one that runs, and the ones just `declined` for
 * the config.
 */
async function loadSessionSnapshot(
  snapshot: SessionSnap,
  {
    origin,
    runtimePlugins,
    previouslyLoadedPlugins = [],
    declined,
    notice,
  }: {
    origin: 'session' | 'own'
    runtimePlugins: PluginRecord[]
    previouslyLoadedPlugins?: PluginDefinition[]
    declined: PluginDefinition[]
    notice?: string
  },
  ask: Ask,
): Promise<LoadedSession> {
  const plugins = pluginsNotIn(
    dropVendoredPlugins(snapshot.sessionPlugins ?? []),
    runtimePlugins.map(r => r.definition),
  ).filter(d => !loadsFromAnyOf(d, declined))
  const { untrusted, storeUnreachable } = await untrustedPlugins(
    plugins.filter(d => !loadsFromAnyOf(d, previouslyLoadedPlugins)),
  )
  const trusted =
    !untrusted.length ||
    (await ask({
      type: 'plugins',
      origin,
      reason: untrusted,
      storeUnreachable,
    }))
  if (!trusted && origin === 'session') {
    return { sessionSource: { type: 'default' } }
  }
  const { records, failures } = await loadPluginRecords(
    trusted ? plugins : plugins.filter(d => !untrusted.includes(d)),
  )
  return {
    sessionSource: { type: 'snapshot', snapshot, notice },
    sessionPlugins: records.map(record => ({ ...record, home: 'session' })),
    pluginLoadFailures: failures,
  }
}

function loadsFromAnyOf(
  definition: PluginDefinition,
  loaded: PluginDefinition[],
) {
  const url = resolvedPluginUrl(definition)
  return url !== undefined && loaded.some(l => resolvedPluginUrl(l) === url)
}

/**
 * The two places a session is saved: sessionStorage, which is this tab's and
 * the fresher of the two after a reload, and the IndexedDB row any tab saves.
 *
 * A reopened tab can hold a copy from before another tab went on with the
 * session, and restoring that would autosave over the later work, so `tab` is
 * left out where the row is newer. The exception is a copy with changes the row
 * never got: neither holds the other's, so `diverged` says that `tab` is a
 * session of its own, named as a copy. `onlyInTab` is whether the database lacks
 * what `tab` holds.
 */
async function readSavedCopies(id: string) {
  const tab = readSessionFromStorage(id)
  const [row, metadata] = await Promise.all([
    readSessionFromIDB(id),
    readSessionMetadata(id),
  ])
  const rowIsNewer =
    tab && row && metadata && sessionLastUsed(metadata) > tab.takenAt
  const diverged = rowIsNewer && tab.unsaved
  return {
    tab: diverged
      ? withFreshId(namedAsCopy(tab.snapshot))
      : rowIsNewer
        ? undefined
        : tab?.snapshot,
    row,
    diverged,
    onlyInTab: tab && (tab.unsaved || !row),
    savedWith: metadata?.configPath ?? tab?.configPath,
  }
}

/**
 * Puts what only this tab holds in the database, before the session about to
 * open takes its one slot in sessionStorage. Marked saved there too, so a reload
 * while the app is still starting does not save another. False where the
 * database refuses it.
 */
async function keepTabCopy(snapshot: Snap, configPath: string) {
  const kept = await writeSessionToIDB(snapshot, configPath)
  if (kept) {
    markTabCopySaved()
  }
  return kept
}

/**
 * The session saved under an id, from whichever of its two saved copies is
 * newer (readSavedCopies).
 *
 * It keeps the id only when this config saved it. Another config's, or one
 * recorded under a relative path that could be, opens under a fresh id, since
 * autosaving over it would lose the tracks this config does not have.
 *
 * That copy is named and announced as one, since each visit to a bookmark of
 * the original makes another.
 *
 * It also takes a fresh id when another live tab holds that id's lock
 * (sessionLock.ts). A duplicated tab copies sessionStorage, and a copied URL
 * finds the row in IndexedDB; when the original tab is still open, a fresh id
 * is forked so the two don't autosave over one row. Keeping the id otherwise
 * is what stops a reload, or a bookmark revisited, from adding a duplicate row
 * each time. Without Web Locks an IndexedDB hit always forks, since nothing
 * can say whether another tab has it open.
 */
async function readLocalSession(
  id: string,
  pageConfig: string,
): Promise<{ snapshot: SessionSnap; notice?: string }> {
  const { tab, row, diverged, onlyInTab, savedWith } = await readSavedCopies(id)
  const snapshot = tab ?? row
  if (!snapshot) {
    throw new Error('Local session not found')
  }
  const savedByEarlierBuild = tab && savedWith === undefined
  if (savedWith !== pageConfig && !savedByEarlierBuild) {
    const lost =
      tab && onlyInTab && !(await keepTabCopy(tab, savedWith ?? pageConfig))
    return {
      snapshot: withoutId(namedAsCopy(snapshot)),
      notice: `${copyNotice(FROM_ANOTHER_CONFIG)}${lost ? ORIGINAL_NOT_SAVED : ''}`,
    }
  }
  const claim = diverged
    ? 'diverged'
    : await claimSessionId(id, { waitMs: RELOAD_LOCK_WAIT_MS })
  if (claim === 'claimed' || (claim === 'unsupported' && tab)) {
    return { snapshot: { ...snapshot, id } }
  }
  if (!onlyInTab) {
    return { snapshot: withoutId(snapshot) }
  }
  const copy = withFreshId(snapshot)
  await keepTabCopy(copy, pageConfig)
  return {
    snapshot: copy,
    notice: diverged ? copyNotice(SAVED_ELSEWHERE) : undefined,
  }
}

/**
 * Offers the session this tab last crashed on instead of restoring it, which
 * would walk back into the crash: the autosave rewrote it at most 400ms before.
 * If it crashes again the ErrorBoundary writes a fresh marker, so the offer
 * returns on the next boot.
 *
 * Starting fresh first saves the session as an edited autosave row, since the
 * new session is about to overwrite the sessionStorage copy, and a row never
 * edited is left out of Recent sessions and deleted after a day. A session the
 * database refuses is offered again, marked `unsaved`, and a second refusal
 * lets it go.
 *
 * The URL then stops naming it, or the next reload would restore it with no
 * marker left to stop that.
 */
async function reopensCrashedSession(
  crashed: CrashedSession,
  configPath: string | undefined,
  ask: Ask,
) {
  let reopen = await ask({ type: 'crashed', ...crashed })
  if (!reopen) {
    const { tab, row, savedWith } = await readSavedCopies(crashed.id)
    const session = tab ?? row
    const kept =
      session &&
      (await keepTabCopy(session, savedWith ?? configKey(configPath)))
    if (tab && !kept) {
      reopen = await ask({ type: 'crashed', ...crashed, unsaved: true })
    }
  }
  clearCrashedSession()
  if (!reopen) {
    deleteQueryParams(['session'])
  }
  return reopen
}
