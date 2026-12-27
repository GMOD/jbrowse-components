import Plugin from '@jbrowse/core/Plugin'
import { registerRowArrangementWidget } from '@jbrowse/tree-sidebar/rowArrangementWidget'
import { registerScoreAxisWidget } from '@jbrowse/wiggle-core/scoreAxisWidget'

import BigWigAdapterF from './BigWigAdapter/index.ts'
import CreateMultiWiggleExtensionF from './CreateMultiWiggleExtension/index.ts'
import LinearWiggleDisplayF from './LinearWiggleDisplay/index.ts'
import MultiQuantitativeTrackF from './MultiQuantitativeTrack/index.ts'
import MultiWiggleAdapterF from './MultiWiggleAdapter/index.ts'
import MultiWiggleAddTrackWorkflowF from './MultiWiggleAddTrackWorkflow/index.ts'
import QuantitativeTrackF from './QuantitativeTrack/index.ts'
import RenderMultiWiggleDataRPCF from './RenderMultiWiggleDataRPC/index.ts'
import { MultiWiggleClusterScoreMatrix } from './WiggleRPC/rpcMethods.ts'
import registerRowsShorthand from './rowsShorthand.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

export type { LinearWiggleDisplayStateModel } from './LinearWiggleDisplay/model.ts'

export default class WigglePlugin extends Plugin {
  name = 'WigglePlugin'

  install(pm: PluginManager) {
    MultiWiggleAdapterF(pm)
    BigWigAdapterF(pm)
    QuantitativeTrackF(pm)
    MultiQuantitativeTrackF(pm)
    registerRowsShorthand(pm)
    LinearWiggleDisplayF(pm)
    MultiWiggleAddTrackWorkflowF(pm)
    CreateMultiWiggleExtensionF(pm)
    RenderMultiWiggleDataRPCF(pm)
    registerScoreAxisWidget(pm)
    registerRowArrangementWidget(pm)

    pm.addRpcMethod(() => new MultiWiggleClusterScoreMatrix(pm))
  }
}

export type {
  RawFeatureArrays,
  RawSummary,
  WiggleHoveredFeature,
} from './util.ts'

// The state model factory is deliberately NOT re-exported here: a value edge
// from this barrel would keep the display model subgraph eager, which is the
// point of the lazy registration. It is reachable at
// '@jbrowse/plugin-wiggle/LinearWiggleDisplay/stateModel'.
export {
  ReactComponent as LinearWiggleDisplayReactComponent,
  configSchema as linearWiggleDisplayConfigSchema,
} from './LinearWiggleDisplay/index.ts'

// The bedGraph writer QuantitativeTrack and MultiQuantitativeTrack register as
// their save-file format. Exported because gccontent's track offers the same
// download of the same four columns, and had its own copy.
export { bedGraphFormatOptions } from './saveTrackFormats/bedGraph.ts'
// The `mark` a track type drawing no min-max band declares, so gccontent
// states its default without restating the enumeration.
export { wiggleMarkWithoutExtent } from './shared/wiggleMarkWithoutExtent.ts'
// Score-plot pieces that moved to `@jbrowse/wiggle-core`, re-exported under the
// names this plugin published them as.
export type { ScorePlotSvgModel as WiggleFamilySvgModel } from '@jbrowse/wiggle-core/ScorePlotSvgFrame'
export type { WiggleDisplayModel } from './LinearWiggleDisplay/components/wiggleDisplayTypes.ts'
// A plugin calling this method by name is typed only where this entry's
// built types reach the module registering it, which a named export does
export type { RenderMultiWiggleDataArgs } from './RenderMultiWiggleDataRPC/RenderMultiWiggleData.ts'
