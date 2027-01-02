import PluginLoader from '@jbrowse/core/PluginLoader'
import { dropVendoredPlugins } from '@jbrowse/core/pluginDefinitions'
import { isObject, resolveStorePluginRefs } from '@jbrowse/core/util'

import packageJSON from '../package.json' with { type: 'json' }
import { takePrefetchedConfig } from './prefetchConfig.ts'
import { hintPrewarmedWorker } from './prewarmedWorker.ts'
import { configRequestUrl, servedConfigUri } from './resolveConfigPath.ts'
import { getSessionDB } from './sessionDB.ts'
import { upsertSessionRows } from './sessionDbOps.ts'
import { addRelativeUris } from './util.ts'

import type { Snap } from './types.ts'
import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'

/**
 * Loads the plugin definitions a config or session named, returning the ones
 * that loaded alongside the ones that didn't. A plugin that fails no longer
 * fails the whole app — the session opens without whatever that plugin provided,
 * and the caller reports the failure once there is a session to report it on.
 */
export async function loadPluginRecords(defs: PluginDefinition[]) {
  // Store refs resolve first: `dropVendoredPlugins` matches on the UMD name a
  // ref does not carry until the store supplies it, so a config naming a
  // vendored plugin by package would otherwise install a second copy beside
  // core's. Resolution fetches nothing unless a definition is actually a ref.
  //
  // What resolution produces is what the rest of the session sees — the trust
  // gate has already run, PluginManager records these definitions, and
  // RpcManager ships them to the worker. So main thread and worker cannot
  // resolve the same ref to two different builds; only one of them resolves.
  //
  // The registry's loader map does not depend on which build a ref resolves
  // to, so it downloads while the store answers.
  const loaders = dropVendoredPlugins(defs).length
    ? import('./reExportLoaders.generated.ts')
    : undefined
  loaders?.catch(() => {})
  const { definitions, failures: unresolved } = await resolveStorePluginRefs(
    defs,
    packageJSON.version,
  )
  const toLoad = dropVendoredPlugins(definitions)
  if (toLoad.length) {
    hintPrewarmedWorker(toLoad)
  }
  const { records, failures } = await new PluginLoader(toLoad, {
    fetchESM: url => import(/* webpackIgnore:true */ url),
  })
    .installGlobalReExports(
      window,
      () => import('./reExports.generated.ts'),
      () => loaders ?? import('./reExportLoaders.generated.ts'),
    )
    .loadSettled(window.location.href)
  // A ref with no build for this JBrowse and a bundle that 404s are the same
  // thing to the person looking at the session — a feature that is not there —
  // so they are reported through one path.
  return { records, failures: [...unresolved, ...failures] }
}

/** This tab's own copy of a session, as persistence.ts writes it */
export interface TabCopy {
  snapshot: Snap
  /** an invalid date, which compares as neither older nor newer, if not recorded */
  takenAt: Date
  /** whether it holds changes the database never got */
  unsaved: boolean
  /** the config it was saved with, absent on a copy an earlier build wrote */
  configPath?: string
}

export function readSessionFromStorage(query: string): TabCopy | undefined {
  try {
    const str = sessionStorage.getItem('current')
    if (str) {
      const parsed: unknown = JSON.parse(str)
      if (
        isObject(parsed) &&
        isObject(parsed.session) &&
        query === parsed.session.id
      ) {
        return {
          snapshot: parsed.session,
          takenAt: new Date(String(parsed.createdAt)),
          unsaved: parsed.unsaved === true,
          configPath:
            typeof parsed.configPath === 'string'
              ? parsed.configPath
              : undefined,
        }
      }
    }
  } catch (e) {
    console.error(e)
  }
  return undefined
}

/** Records that the database now holds what this tab's copy does */
export function markTabCopySaved() {
  try {
    const { unsaved, ...record } = JSON.parse(
      sessionStorage.getItem('current') ?? '{}',
    ) as Snap
    sessionStorage.setItem('current', JSON.stringify(record))
  } catch (e) {
    console.error(e)
  }
}

export async function readSessionFromIDB(query: string) {
  try {
    const db = await getSessionDB()
    return await db?.get('sessions', query)
  } catch (e) {
    console.error(e)
    return undefined
  }
}

export async function readSessionMetadata(id: string) {
  try {
    const db = await getSessionDB()
    return await db?.get('metadata', id)
  } catch (e) {
    console.error(e)
    return undefined
  }
}

/**
 * Puts a session into the autosave database from outside the root model that
 * owns it: the boot, which has to keep a session that is about to stop being
 * this tab's current one (a crash started over, or a copy opened in its place).
 *
 * Needed because the two autosaves are not equivalent. The sessionStorage
 * mirror is the fresher of the pair (the unload flush writes there and not
 * here, and both are throttled to 400ms), and the fresh session's own autosave is
 * about to overwrite it — so a crash inside that first 400ms window is
 * exactly the case where letting go of the sessionStorage copy loses the
 * session for good. This is the write that makes "starting over keeps your
 * crashed session" true rather than merely usual.
 *
 * upsertSessionRows over an existing row is safe: it carries `favorite`,
 * `createdAt` and `configPath` forward, so re-writing a session already in the
 * database costs only a bumped `updatedAt`.
 */
export async function writeSessionToIDB(snap: Snap, configPath: string) {
  const { id, name } = snap
  try {
    const db = await getSessionDB()
    if (db && typeof id === 'string' && typeof name === 'string') {
      await upsertSessionRows(
        db,
        { ...snap, id, name },
        { id, name, configPath, edited: true, takenAt: new Date() },
      )
      return true
    }
    return false
  } catch (e) {
    console.error(e)
    return false
  }
}

/**
 * `writeSessionToIDB` for a session read back from storage: a database that
 * refuses the write can already hold it.
 */
export async function keepInIDB(snap: Snap, configPath: string) {
  return (
    (await writeSessionToIDB(snap, configPath)) ||
    // as JSON, since this tab's copy has been through it and a row has not
    JSON.stringify(await readSessionFromIDB(String(snap.id))) ===
      JSON.stringify(snap)
  )
}

async function fetchConfigJson(configPath: string) {
  const uri = configRequestUrl(configPath)
  const response = await fetch(uri).catch((e: unknown) => {
    throw new Error(`${e instanceof Error ? e.message : e} fetching ${uri}`, {
      cause: e,
    })
  })
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} fetching ${uri}`)
  }
  const config: unknown = await response.json()
  return { config, url: response.url }
}

/**
 * Fetch the config and resolve its relative uris against the url it was
 * served from, after any redirect, which is also the origin the plugin trust
 * prompt judges it by
 */
export async function fetchRemoteConfig(configPath: string) {
  const { config, url } =
    (await takePrefetchedConfig(configPath)) ??
    (await fetchConfigJson(configPath))
  if (!isConfigSnap(config)) {
    throw new Error(`${configPath} is not a JBrowse config`)
  }
  const configUri = servedConfigUri(configPath, url)
  addRelativeUris(config, configUri)
  return { config, configUri }
}

function isConfigSnap(
  value: unknown,
): value is Snap & { plugins?: PluginDefinition[] } {
  return (
    isObject(value) &&
    (value.plugins === undefined || Array.isArray(value.plugins))
  )
}
