import { pluginLabel } from './pluginDefinitions.ts'
import { isWebWorker } from './util/isWebWorker.ts'

import type { PluginDefinition } from './pluginDefinitions.ts'

/**
 * What a plugin threw as it loaded, with the plugin named: the RPC worker's
 * boot fails with this error, and every track then shows it. The worker carries
 * no cause, which postMessage may refuse to clone.
 */
export function pluginLoadError(definition: PluginDefinition, error: unknown) {
  const where = isWebWorker() ? ' in the RPC worker' : ''
  const detail = error instanceof Error ? error.message : String(error)
  return new Error(
    `plugin ${pluginLabel(definition)} failed to load${where}: ${detail}`,
    { cause: isWebWorker() ? undefined : error },
  )
}
