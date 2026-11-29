import { pluginLabel } from '@jbrowse/core/pluginDefinitions'
import {
  localStorageGetItem,
  localStorageGetStringArray,
  localStorageRemoveItem,
  localStorageSetItem,
} from '@jbrowse/core/util'

import { readAllQueryParams, setQueryParams } from './queryParams.ts'

import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'

const SAFE_MODE_PARAM = 'safeMode'

type SafeModeReason = 'requested' | 'previousLaunchFailed'

/**
 * The crash marker behind a product's user-installed plugin list; the rules it
 * keeps are in `agent-docs/reference/PLUGIN_LISTS.md`. Safe mode is decided
 * when this is called, so call it at module scope: a successful load clears the
 * marker, and asking later would answer a different question.
 */
export function createPluginCrashMarker(key: () => string) {
  const reason: SafeModeReason | undefined = readAllQueryParams().has(
    SAFE_MODE_PARAM,
  )
    ? 'requested'
    : localStorageGetItem(key())
      ? 'previousLaunchFailed'
      : undefined
  const safeMode = reason
    ? {
        reason,
        suspects:
          reason === 'previousLaunchFailed'
            ? localStorageGetStringArray(key())
            : [],
      }
    : undefined

  function clear() {
    localStorageRemoveItem(key())
  }

  function finish() {
    if (!safeMode) {
      clear()
    }
  }

  return {
    safeMode,
    arm(plugins: PluginDefinition[]) {
      if (plugins.length > 0) {
        localStorageSetItem(
          key(),
          JSON.stringify(plugins.map(p => pluginLabel(p))),
        )
        window.addEventListener(
          'pagehide',
          () => {
            finish()
          },
          { once: true },
        )
      }
    },
    finish,
    clear,
    reloadInSafeMode() {
      setQueryParams({ [SAFE_MODE_PARAM]: '1' })
      window.location.reload()
    },
    reloadWithPlugins() {
      setQueryParams({ [SAFE_MODE_PARAM]: undefined })
      clear()
      window.location.reload()
    },
  }
}
