import Plugin from '@jbrowse/core/Plugin'

import BgzipMafAdapterF from './BgzipMafAdapter/index.ts'
import BgzipTaffyAdapterF from './BgzipTaffyAdapter/index.ts'
import BigMafAdapterF from './BigMafAdapter/index.ts'
import LinearMafClusterIdentityMatrixF from './LinearMafClusterIdentityRpc/index.ts'
import LinearMafDisplayF from './LinearMafDisplay/index.ts'
import LinearMafGetAlignmentDataF from './LinearMafGetAlignmentDataRpc/index.ts'
import LinearMafGetFramesDataF from './LinearMafGetFramesDataRpc/index.ts'
import LinearMafGetSummaryDataF from './LinearMafGetSummaryDataRpc/index.ts'
import MafAddTrackWorkflowF from './MafAddTrackWorkflow/index.ts'
import MafGetSequencesF from './MafGetSequencesRpc/index.ts'
import MafSequenceWidgetF from './MafSequenceWidget/index.ts'
import MafTabixAdapterF from './MafTabixAdapter/index.ts'
import MafTrackF from './MafTrack/index.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

export type { LinearMafDisplayStateModel } from './LinearMafDisplay/stateModel.ts'

export default class MafPlugin extends Plugin {
  name = 'MafPlugin'

  install(pluginManager: PluginManager) {
    BgzipMafAdapterF(pluginManager)
    BgzipTaffyAdapterF(pluginManager)
    BigMafAdapterF(pluginManager)
    MafTrackF(pluginManager)
    LinearMafDisplayF(pluginManager)
    LinearMafClusterIdentityMatrixF(pluginManager)
    LinearMafGetAlignmentDataF(pluginManager)
    LinearMafGetFramesDataF(pluginManager)
    LinearMafGetSummaryDataF(pluginManager)
    MafTabixAdapterF(pluginManager)
    MafAddTrackWorkflowF(pluginManager)
    MafGetSequencesF(pluginManager)
    MafSequenceWidgetF(pluginManager)
  }
}
