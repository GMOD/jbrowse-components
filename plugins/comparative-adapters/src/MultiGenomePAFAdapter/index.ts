import AdapterType from '@jbrowse/core/pluggableElementTypes/AdapterType'

import configSchema from './configSchema.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

export default function MultiGenomePAFAdapterF(pluginManager: PluginManager) {
  pluginManager.addAdapterType(
    () =>
      new AdapterType({
        name: 'MultiGenomePAFAdapter',
        displayName: 'Multi-genome PAF adapter',
        configSchema,
        adapterMetadata: { category: 'Synteny adapters' },
        getAdapterClass: () =>
          import('./MultiGenomePAFAdapter.ts').then(r => r.default),
      }),
  )
}
