import AdapterType from '@jbrowse/core/pluggableElementTypes/AdapterType'

import configSchema, { normalizeSnapshot } from './configSchema.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

export default function BcfAdapterF(pluginManager: PluginManager) {
  pluginManager.addAdapterType(
    () =>
      new AdapterType({
        name: 'BcfAdapter',
        displayName: 'BCF adapter',
        configSchema,
        adapterCapabilities: ['exportData'],
        getAdapterClass: () => import('./BcfAdapter.ts').then(r => r.default),
        locationKey: 'bcfLocation',
        normalizeSnapshot,
      }),
  )
}
