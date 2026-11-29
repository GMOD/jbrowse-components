import Plugin from '@jbrowse/core/Plugin'

import GWASAdapterF from './GWASAdapter/index.ts'
import GWASAddTrackComponentF from './GWASAddTrackComponent/index.tsx'
import GWASTrackF from './GWASTrack/index.ts'
import LinearManhattanDisplayF from './LinearManhattanDisplay/index.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

export type { LinearManhattanDisplayStateModel } from './LinearManhattanDisplay/stateModelFactory.ts'

export default class GWASPlugin extends Plugin {
  name = 'GWASPlugin'

  install(pluginManager: PluginManager) {
    GWASAdapterF(pluginManager)
    GWASAddTrackComponentF(pluginManager)
    GWASTrackF(pluginManager)
    LinearManhattanDisplayF(pluginManager)
  }
}
