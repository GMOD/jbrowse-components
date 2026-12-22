import { AdapterType } from '@jbrowse/core/pluggableElementTypes'

import configSchema, { normalizeSnapshot } from './configSchema.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

export default function HicViewpointAdapterF(pluginManager: PluginManager) {
  pluginManager.addAdapterType(
    () =>
      new AdapterType({
        name: 'HicViewpointAdapter',
        displayName: 'Hi-C viewpoint adapter',
        adapterMetadata: {
          hiddenFromGUI: true,
        },
        normalizeSnapshot,
        configSchema,
        getAdapterClass: () =>
          import('./HicViewpointAdapter.ts').then(r => r.default),
      }),
  )
}
