import Plugin from '@jbrowse/core/Plugin'

import HicAdapterF from './HicAdapter/index.ts'
import HicTrackF from './HicTrack/index.ts'
import HicViewpointAdapterF from './HicViewpointAdapter/index.ts'
import LinearHicDisplayF from './LinearHicDisplay/index.ts'
import HicDataRPCMethodsF from './RenderHicDataRPC/index.ts'
import HicCompareTrackMenuItemsF from './compareTrackMenuItems.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

export default class HicPlugin extends Plugin {
  name = 'HicPlugin'

  install(pluginManager: PluginManager) {
    HicAdapterF(pluginManager)
    HicViewpointAdapterF(pluginManager)
    HicTrackF(pluginManager)
    LinearHicDisplayF(pluginManager)
    HicDataRPCMethodsF(pluginManager)
    HicCompareTrackMenuItemsF(pluginManager)
  }
}

export type { LinearHicDisplayModel } from './LinearHicDisplay/model.ts'
