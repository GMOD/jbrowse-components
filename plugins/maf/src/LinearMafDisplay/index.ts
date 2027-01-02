import { DisplayType } from '@jbrowse/core/pluggableElementTypes'
import { lazyWithPreload } from '@jbrowse/core/util/lazyWithPreload'
import { liftRetiredRowState } from '@jbrowse/display-kit/retiredSettings'

import configSchemaF from './configSchema.ts'
import { MAF_PLOT_EXAMPLES } from './plotExamples.ts'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { DisplayTypeRegistry } from '@jbrowse/core/PluginManager'

const ReactComponent = lazyWithPreload(
  () => import('./components/LinearMafDisplayComponent.tsx'),
)

export default function LinearMafDisplayF(pluginManager: PluginManager) {
  pluginManager.addDisplayType(() => {
    const configSchema = configSchemaF()
    return new DisplayType({
      name: 'LinearMafDisplay',
      configSchema,
      // lazily loaded: the model chunk is fetched when a MAF track is shown
      // or a session names this display, keeping it out of the initial bundle
      stateModel: (): Promise<DisplayTypeRegistry['LinearMafDisplay']> =>
        import('./stateModel.ts').then(f => f.default(configSchema)),
      ReactComponent,
      viewType: 'LinearGenomeView',
      plotExamples: MAF_PLOT_EXAMPLES,
      trackType: 'MafTrack',
      rpcMethods: ['LinearMafGetSummaryData', 'LinearMafGetAlignmentData'],
      displayName: 'MAF display',
      // what jbrowse-plugin-mafviewer's display kept of the arrangement
      retiredState: {
        keys: ['treeAreaWidth', 'subtreeFilter'],
        lift: instance => liftRetiredRowState(instance),
      },
    })
  })
}
