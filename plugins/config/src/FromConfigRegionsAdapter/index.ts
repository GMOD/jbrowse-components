import { REGIONS_ONLY } from '@jbrowse/core/data_adapters/dataAdapterCache'
import { AdapterType } from '@jbrowse/core/pluggableElementTypes'

import configSchema from './configSchema.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

export default function FromConfigRegionsAdapterF(
  pluginManager: PluginManager,
) {
  pluginManager.addAdapterType(
    () =>
      new AdapterType({
        name: 'FromConfigRegionsAdapter',
        configSchema,
        getAdapterClass: () =>
          import('./FromConfigRegionsAdapter.ts').then(r => r.default),
        adapterCapabilities: [REGIONS_ONLY],
        adapterMetadata: {
          hiddenFromGUI: true,
        },
      }),
  )
}
