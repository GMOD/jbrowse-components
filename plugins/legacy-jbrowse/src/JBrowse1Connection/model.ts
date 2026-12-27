import { ConfigurationReference } from '@jbrowse/core/configuration'
import { BaseConnectionModelFactory } from '@jbrowse/core/pluggableElementTypes/models'
import { isAlive, types } from '@jbrowse/mobx-state-tree'

import configSchema from './configSchema.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

/**
 * #stateModel JBrowse1Connection
 * Connection that imports tracks from a legacy JBrowse 1 data directory,
 * composed on the base connection model.
 */
export default function stateModelFactory(pluginManager: PluginManager) {
  return types
    .compose(
      'JBrowse1Connection',
      BaseConnectionModelFactory(pluginManager),
      types.model({
        configuration: ConfigurationReference(configSchema),
        type: types.literal('JBrowse1Connection'),
      }),
    )
    .actions(self => ({
      async connect() {
        const { doConnect } = await import('./doConnect.ts')
        if (isAlive(self)) {
          await doConnect(self)
        }
      },
    }))
}
