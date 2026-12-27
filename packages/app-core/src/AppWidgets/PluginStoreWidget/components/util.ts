import {
  holdsPlugin,
  isPluginUrl,
  pluginName,
  samePlugin,
  storePluginName,
  vendoredPluginNames,
} from '@jbrowse/core/pluginDefinitions'
import {
  editableConfig,
  getEnv,
  installedVersionFromUrl,
  isEditableJBrowseConfig,
  isSessionWithPermanentPlugins,
  isSessionWithSessionPlugins,
} from '@jbrowse/core/util'

import type {
  PluginDefinition,
  PluginHome,
} from '@jbrowse/core/pluginDefinitions'
import type {
  AbstractSessionModel,
  BasePlugin,
  JBrowsePlugin,
} from '@jbrowse/core/util/types'

export type { PluginHome } from '@jbrowse/core/pluginDefinitions'

/**
 * The definition a loaded plugin was actually loaded from — the resolved,
 * version-pinned one PluginManager recorded — which is what every "is this
 * plugin in that list" question below compares against.
 */
function loadedDefinition(plugin: BasePlugin, session: AbstractSessionModel) {
  const { pluginManager } = getEnv(session)
  const url = pluginManager.pluginMetadata[plugin.name]?.url
  return pluginManager.runtimePluginDefinitions.find(d => isPluginUrl(d, url))
}

/**
 * Where an **already-installed** plugin's definition lives, or undefined when
 * this user cannot edit the list holding it.
 *
 * `adminMode` answers where a *new* install goes; it does not answer where an
 * existing one already is, and the two disagree whenever an admin opens a
 * shared or hub session that carries its own `sessionPlugins`.
 *
 * A product whose loader records the list each plugin came from (jbrowse-web)
 * is believed. List contents cannot say it: a kept entry that is switched off
 * or skipped by safe mode holds the same plugin as the session copy that
 * loaded. Without a record, the lists are asked in the order a loader merges
 * them.
 */
function pluginHome(
  loaded: PluginDefinition | undefined,
  recorded: PluginHome | undefined,
  session: AbstractSessionModel,
): PluginHome | undefined {
  const adminHome = session.adminMode ? 'config' : undefined
  const holds = (list: PluginDefinition[]) =>
    loaded !== undefined && list.some(p => holdsPlugin(p, loaded))
  const home =
    recorded ??
    (isEditableJBrowseConfig(session.jbrowse) && holds(session.jbrowse.plugins)
      ? 'config'
      : isSessionWithPermanentPlugins(session) &&
          holds(session.permanentPlugins)
        ? 'permanent'
        : isSessionWithSessionPlugins(session) && holds(session.sessionPlugins)
          ? 'session'
          : 'config')
  return home === 'config' ? adminHome : home
}

/**
 * Everything the Installed list says and does about one loaded plugin, read
 * from one lookup of its install url, so the Uninstall and Update buttons act
 * on the definition the version label and the update offer describe.
 *
 * The store entry is matched by the packageName embedded in the version-pinned
 * install url, not by name: a plugin's runtime name is its Plugin class name
 * (e.g. "GWASPlugin") while the store's is the UMD global (e.g. "GWAS"). The
 * installed version is that url's version segment, which the store put there,
 * rather than the plugin's self-declared version, which is optional and often
 * unset.
 *
 * A global plugin (Desktop) has no home: it is in every session's plugin list
 * but in no session's config, so removing it here would filter a list it is not
 * in and then ask for a reload that brings it straight back.
 */
export function installedPluginInfo(
  plugin: BasePlugin,
  session: AbstractSessionModel,
  storePlugins: JBrowsePlugin[] | undefined,
) {
  const { pluginManager } = getEnv(session)
  const metadata = pluginManager.pluginMetadata[plugin.name]
  const url = metadata?.url
  const isGlobal = metadata?.isGlobal ?? false
  const definition = loadedDefinition(plugin, session)
  const storeEntry = storePlugins?.find(
    s =>
      s.packageName !== undefined &&
      installedVersionFromUrl(url, s.packageName) !== undefined,
  )
  return {
    definition,
    storeEntry,
    installedVersion: installedVersionFromUrl(url, storeEntry?.packageName),
    isGlobal,
    home: isGlobal
      ? undefined
      : pluginHome(definition, metadata?.home, session),
  }
}

/**
 * Where a plugin the user is installing now should go. An install lands in the
 * session, or in the config for an admin; keeping it for good is the Installed
 * list's own toggle, on a plugin that has proved itself.
 */
export function newPluginHome(session: AbstractSessionModel): PluginHome {
  return session.adminMode ? 'config' : 'session'
}

/**
 * Whether the permanent list can take a plugin right now: the product keeps one
 * (jbrowse-web does), and it is not being skipped. Under safe mode the pin
 * would move the plugin out of the session and into a list this load ignores,
 * so the plugin vanishes — and stays gone until safe mode is turned off.
 */
export function canInstallPermanently(session: AbstractSessionModel) {
  return (
    !session.adminMode &&
    isSessionWithPermanentPlugins(session) &&
    session.permanentPluginsSafeMode === undefined
  )
}

function loadedDefinitions(session: AbstractSessionModel, home?: PluginHome) {
  const { pluginManager } = getEnv(session)
  return pluginManager.plugins
    .map(p => installedPluginInfo(p, session, undefined))
    .filter(info => home === undefined || info.home === home)
    .map(info => info.definition)
    .filter(d => d !== undefined)
}

/**
 * The kept entries no loaded plugin came from — switched off, skipped by safe
 * mode, shadowed by a config naming the same plugin at another url, or simply
 * failed to load. They are the rows the Installed list would otherwise not
 * have, and the only place such an entry can be switched back on or taken out.
 */
export function unloadedPermanentPlugins(session: AbstractSessionModel) {
  const loaded = loadedDefinitions(session, 'permanent')
  return isSessionWithPermanentPlugins(session)
    ? session.permanentPlugins.filter(
        entry => !loaded.some(d => holdsPlugin(entry, d)),
      )
    : []
}

function isVendored(entry: PluginDefinition) {
  return [pluginName(entry), storePluginName(entry)].some(
    name => name !== undefined && vendoredPluginNames.has(name),
  )
}

/**
 * The session's entries that are not loaded: no loaded plugin, from any list,
 * is at the entry's url or from its store ref. An entry naming a loaded plugin
 * at another url is listed, so it can be taken out of the session.
 * Vendored plugins are left out, by name or store ref,
 * since the loader drops those on purpose and core provides the plugin.
 */
export function unloadedSessionPlugins(session: AbstractSessionModel) {
  const loaded = loadedDefinitions(session)
  return isSessionWithSessionPlugins(session)
    ? session.sessionPlugins.filter(
        entry => !isVendored(entry) && !loaded.some(d => holdsPlugin(entry, d)),
      )
    : []
}

/**
 * Adds a definition to one of the lists. Returns false (having said so) when
 * the session has no list of the requested kind — an embedded product whose
 * session model includes neither mixin — or the browser could not store it.
 */
export function addPluginTo(
  session: AbstractSessionModel,
  home: PluginHome,
  definition: PluginDefinition & { name: string },
) {
  if (home === 'config') {
    editableConfig(session).addPlugin(definition)
  } else if (home === 'permanent' && isSessionWithPermanentPlugins(session)) {
    if (!session.addPermanentPlugin(definition)) {
      session.notify(
        'The plugin could not be kept, because this browser did not save it. Its storage for this site may be full or blocked.',
        'warning',
      )
      return false
    }
  } else if (home === 'session' && isSessionWithSessionPlugins(session)) {
    session.addSessionPlugin(definition)
  } else {
    session.notify('No way to install plugin')
    return false
  }
  return true
}

export function removePluginFrom(
  session: AbstractSessionModel,
  home: PluginHome,
  definition: PluginDefinition,
) {
  if (home === 'config') {
    editableConfig(session).removePlugin(definition)
  } else if (home === 'permanent' && isSessionWithPermanentPlugins(session)) {
    session.removePermanentPlugin(definition)
  } else if (home === 'session' && isSessionWithSessionPlugins(session)) {
    session.removeSessionPlugin(definition)
  }
}

/**
 * Uninstall removes the plugin from its home and from the session list too,
 * where a copy the loader shadowed would otherwise load on the rebuild.
 */
export function uninstallPlugin(
  session: AbstractSessionModel,
  home: PluginHome,
  definition: PluginDefinition,
) {
  removePluginFrom(session, home, definition)
  if (isSessionWithSessionPlugins(session)) {
    for (const entry of session.sessionPlugins.filter(p =>
      samePlugin(p, definition),
    )) {
      session.removeSessionPlugin(entry)
    }
  }
}

/** Narrows a definition to one the session list can hold, which keys on name. */
export function hasPluginName(
  definition: PluginDefinition,
): definition is PluginDefinition & { name: string } {
  return 'name' in definition && typeof definition.name === 'string'
}

/**
 * Moves an installed plugin between this session's list and the permanent one,
 * which is what the Installed list's keep toggle does.
 *
 * A move rather than a copy in both directions: two lists naming one plugin is
 * a duplicate `PluginManager.addPlugin` refuses by name on the next load, so
 * the copy would be dead weight that has to be uninstalled twice. Added before
 * removed, so a failure partway leaves the plugin installed somewhere.
 */
export function setPluginPermanent(
  session: AbstractSessionModel,
  definition: PluginDefinition & { name: string },
  permanent: boolean,
) {
  const [to, from] = permanent
    ? (['permanent', 'session'] as const)
    : (['session', 'permanent'] as const)
  if (addPluginTo(session, to, definition)) {
    removePluginFrom(session, from, definition)
  }
}
