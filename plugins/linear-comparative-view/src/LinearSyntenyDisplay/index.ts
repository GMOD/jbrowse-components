import DisplayType from '@jbrowse/core/pluggableElementTypes/DisplayType'
import { lazyWithPreload } from '@jbrowse/core/util/lazyWithPreload'

import configSchemaF from './configSchemaF.ts'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { DisplayTypeRegistry } from '@jbrowse/core/PluginManager'

export default function LinearSyntenyDisplayF(pluginManager: PluginManager) {
  pluginManager.addDisplayType(() => {
    const configSchema = configSchemaF()
    return new DisplayType({
      name: 'LinearSyntenyDisplay',
      configSchema,
      // lazily loaded: fetched when a synteny track is shown or a session names
      // this display. The view's own SyntenyFollow does hold a value edge into
      // this model, so it rides the LinearSyntenyView chunk rather than the
      // eager one — either way it is off the initial download.
      stateModel: (): Promise<DisplayTypeRegistry['LinearSyntenyDisplay']> =>
        import('./model.ts').then(f => f.default(configSchema)),
      trackType: 'SyntenyTrack',
      rpcMethods: ['SyntenyGetFeaturesAndPositions'],
      viewType: 'LinearSyntenyView',
      ReactComponent: lazyWithPreload(
        () => import('./components/LinearSyntenyRendering.tsx'),
      ),
    })
  })
}
