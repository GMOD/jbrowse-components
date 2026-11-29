import AdapterType from '@jbrowse/core/pluggableElementTypes/AdapterType'

import configSchema, { normalizeSnapshot } from './configSchema.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

export default function MultiGenomeIndexedPAFAdapterF(
  pluginManager: PluginManager,
) {
  pluginManager.addAdapterType(
    () =>
      new AdapterType({
        name: 'MultiGenomeIndexedPAFAdapter',
        displayName: 'Multi-genome indexed PAF adapter',
        normalizeSnapshot,
        configSchema,
        adapterMetadata: { category: 'Synteny adapters' },
        getAdapterClass: () =>
          import('./MultiGenomeIndexedPAFAdapter.ts').then(r => r.default),
      }),
  )
}
