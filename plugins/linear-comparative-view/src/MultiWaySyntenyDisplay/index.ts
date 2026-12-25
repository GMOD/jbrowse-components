import DisplayType from '@jbrowse/core/pluggableElementTypes/DisplayType'
import { lazyWithPreload } from '@jbrowse/core/util/lazyWithPreload'

import { configSchemaFactory } from './configSchema.ts'
import { MULTI_WAY_PLOT_EXAMPLES } from './plotExamples.ts'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { DisplayTypeRegistry } from '@jbrowse/core/PluginManager'

export default function MultiWaySyntenyDisplayF(pluginManager: PluginManager) {
  pluginManager.addDisplayType(() => {
    const configSchema = configSchemaFactory()
    return new DisplayType({
      name: 'MultiWaySyntenyDisplay',
      displayName: 'Multi-way synteny display',
      configSchema,
      stateModel: (): Promise<DisplayTypeRegistry['MultiWaySyntenyDisplay']> =>
        import('./model.ts').then(f => f.stateModelFactory(configSchema)),
      rpcMethods: ['CoreGetEncodedLayers', 'MultiWayGetLaneGenes'],
      trackType: 'SyntenyTrack',
      viewType: 'LinearGenomeView',
      plotExamples: MULTI_WAY_PLOT_EXAMPLES,
      ReactComponent: lazyWithPreload(
        () => import('./components/ReactComponent.tsx'),
      ),
    })
  })
}
