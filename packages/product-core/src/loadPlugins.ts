import PluginLoader from '@jbrowse/core/PluginLoader'
import {
  dropVendoredPlugins,
  pluginLabel,
} from '@jbrowse/core/pluginDefinitions'
import { resolveStorePluginRefs } from '@jbrowse/core/util'

import type {
  LoadedPlugin,
  PluginLoadFailure,
  ReExportRegistryLoader,
} from '@jbrowse/core/PluginLoader'
import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'

export interface LoadPluginsArgs {
  fetchESM?: (url: string) => Promise<LoadedPlugin>
  /**
   * Resolve relative plugin urls against this instead of the page. A config
   * fetched from somewhere else names its plugins relative to itself, so pass
   * that config's url — otherwise a `"url": "umd_plugin.js"` entry is looked
   * for next to your own app and 404s.
   */
  baseUri?: string
  /** @deprecated the pre-4.4 spelling of `baseUri` */
  baseUrl?: string
}

/**
 * The body of every embedded product's `loadPlugins`. Each product keeps its own
 * one-line wrapper, because the doc comment on it is the published API surface
 * and names that product's own entry points — but the behavior is here, so the
 * two things that differed between the copies can't drift again: react-app's
 * accepted no `baseUrl`, and only two of the three defaulted the base url at
 * all.
 *
 * `dropVendored` is the one difference that is real, so it is a required
 * argument rather than a default. A product that bundles the vendored plugins
 * (see `vendoredPluginNames`) must drop a config's entry for them or it installs
 * a second copy beside its own; a product that does not bundle them — the
 * circular-genome-view build has neither MafViewer nor GWAS in its corePlugins —
 * must still fetch one a config names, or the config silently loses the plugin.
 *
 * `reExports` is the product's `reExports.generated.ts`, which serves the
 * four packages of the runtime ABI (ADR-128). Required for the same reason: a
 * plugin handed core's map alone cannot read the rest.
 */
export async function loadRuntimePlugins(
  pluginDefinitions: PluginDefinition[],
  {
    dropVendored,
    jbrowseVersion,
    reExports,
    ...args
  }: LoadPluginsArgs & {
    dropVendored: boolean
    jbrowseVersion: string
    reExports: ReExportRegistryLoader
  },
) {
  // Before dropVendoredPlugins, which matches on the UMD name a ref does not
  // carry until the store supplies it. `jbrowseVersion` is required rather than
  // defaulted so a product that forgets it fails to compile instead of quietly
  // resolving every range against the wrong host.
  const { definitions, failures } = await resolveStorePluginRefs(
    pluginDefinitions,
    jbrowseVersion,
  )
  // This path ends in `load`, which is all-or-nothing (see below) — so a ref
  // that resolved to nothing is a failure now rather than a plugin the embedder
  // silently never receives.
  if (failures[0]) {
    throw failures[0].error
  }
  const toLoad = dropVendored ? dropVendoredPlugins(definitions) : definitions
  // the default matters: `new URL('umd_plugin.js', undefined)` throws, so a
  // relative plugin url used to fail outright instead of resolving against the
  // page the way every other relative url does
  const base = args.baseUri ?? args.baseUrl
  return new PluginLoader(toLoad, args)
    .installGlobalReExports(window, reExports)
    .load(base ?? window.location.href)
}

/**
 * Report each plugin that failed to load, install, create its elements or
 * configure. The session opens without what it could not provide, and a track
 * that needed it would otherwise fail later with a much less obvious message.
 */
export function notifyPluginLoadFailures(
  session:
    | { notifyError: (message: string, error: unknown) => void }
    | undefined,
  failures: readonly PluginLoadFailure[],
) {
  for (const { definition, error } of failures) {
    console.error(error)
    session?.notifyError(
      `Plugin ${pluginLabel(definition)} failed to load or start. The session is open, and tracks or views that need it may be unavailable.`,
      error,
    )
  }
}

/**
 * Builds a root model, naming the plugins that failed if the config is refused:
 * a connection, login or search index of a type only a plugin registers stops
 * the whole config, with an error that lists types and no plugin.
 */
export function createNamingFailedPlugins<T>(
  create: () => T,
  failures: readonly PluginLoadFailure[],
) {
  try {
    return create()
  } catch (error) {
    throw failures.length > 0
      ? new Error(
          `This config could not be opened, and it may need a plugin that failed to load: ${failures.map(f => pluginLabel(f.definition)).join(', ')}. ${error}`,
          { cause: error },
        )
      : error
  }
}
