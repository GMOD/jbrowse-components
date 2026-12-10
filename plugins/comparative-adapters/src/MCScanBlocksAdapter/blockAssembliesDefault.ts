import { isObject } from '@jbrowse/core/util'

import type PluginManager from '@jbrowse/core/PluginManager'

/**
 * An MCScanBlocksAdapter that names no `blockAssemblies` takes the track's
 * `assemblyNames` as its column order.
 */
export function blockAssembliesFromTrack<T extends Record<string, unknown>>(
  snap: T,
) {
  const { adapter, assemblyNames } = snap
  const unset =
    isObject(adapter) &&
    adapter.type === 'MCScanBlocksAdapter' &&
    !(Array.isArray(adapter.blockAssemblies) && adapter.blockAssemblies.length)
  return unset && Array.isArray(assemblyNames) && assemblyNames.length
    ? { ...snap, adapter: { ...adapter, blockAssemblies: assemblyNames } }
    : snap
}

export default function registerBlockAssembliesDefault(
  pluginManager: PluginManager,
) {
  pluginManager.addToExtensionPoint(
    'Core-preProcessTrackConfig',
    blockAssembliesFromTrack,
  )
}
