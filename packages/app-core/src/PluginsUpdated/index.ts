import { holdsPlugin, isPluginUrl } from '@jbrowse/core/pluginDefinitions'
import { types } from '@jbrowse/mobx-state-tree'
import { reaction } from 'mobx'

import type PluginManager from '@jbrowse/core/PluginManager'
import type {
  PluginDefinition,
  PluginHome,
} from '@jbrowse/core/pluginDefinitions'

/**
 * Whether a plugin the loader recorded as loaded from `home` came from this
 * entry, which is when editing the entry needs a rebuild. A product whose
 * loader records no home answers false.
 */
export function loadedFromEntry(
  pluginManager: PluginManager,
  home: PluginHome,
  entry: PluginDefinition,
) {
  return pluginManager.runtimePluginDefinitions.some(
    d =>
      holdsPlugin(entry, d) &&
      Object.values(pluginManager.pluginMetadata).some(
        m => m.home === home && isPluginUrl(d, m.url),
      ),
  )
}

/**
 * #stateModel PluginsUpdatedMixin
 * The root's "the plugin set changed" flag. It latches: a plugin set only
 * changes by rebuilding the plugin manager, which replaces this root.
 */
export function PluginsUpdatedMixin() {
  return types
    .model({})
    .volatile(() => ({
      /**
       * #volatile
       */
      pluginsUpdated: false,
    }))
    .actions(self => ({
      /**
       * #action
       */
      setPluginsUpdated() {
        self.pluginsUpdated = true
      },
    }))
}

/**
 * Runs `effect` once, a microtask after the flag first latches. An update is a
 * remove and an add in two actions, and answering the first would rebuild from
 * a list that holds neither version.
 */
export function onPluginsUpdated(
  self: { pluginsUpdated: boolean },
  effect: () => void,
) {
  return reaction(
    () => self.pluginsUpdated,
    updated => {
      if (updated) {
        effect()
      }
    },
    {
      scheduler: run => {
        queueMicrotask(run)
      },
      name: 'PluginsUpdated',
    },
  )
}
