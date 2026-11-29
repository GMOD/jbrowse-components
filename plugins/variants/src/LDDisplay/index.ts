import DisplayType from '@jbrowse/core/pluggableElementTypes/DisplayType'
import { lazyWithPreload } from '@jbrowse/core/util/lazyWithPreload'

import ldTrackDisplayConfigSchema from './configSchemaLDTrack.ts'
import { LD_PLOT_EXAMPLES } from './plotExamples.ts'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { DisplayTypeRegistry } from '@jbrowse/core/PluginManager'

// The name/trackType pair stays literal strings: the api-docs generator finds
// display↔track links by matching them here.
export default function LDDisplayF(pluginManager: PluginManager) {
  const configSchema = ldTrackDisplayConfigSchema()
  pluginManager.addDisplayType(
    () =>
      new DisplayType({
        name: 'LDTrackDisplay',
        displayName: 'LD heatmap display',
        configSchema,
        stateModel: (): Promise<DisplayTypeRegistry['LDTrackDisplay']> =>
          import('./model.ts').then(f => f.default(configSchema)),
        trackType: 'LDTrack',
        rpcMethods: ['RenderLDData'],
        viewType: 'LinearGenomeView',
        plotExamples: LD_PLOT_EXAMPLES,
        ReactComponent: lazyWithPreload(
          () => import('./components/LDDisplayComponent.tsx'),
        ),
      }),
  )
}
