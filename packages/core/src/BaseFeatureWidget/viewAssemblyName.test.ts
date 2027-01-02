import { types } from '@jbrowse/mobx-state-tree'

import PluginManager from '../PluginManager.ts'
import {
  ConfigurationReference,
  ConfigurationSchema,
} from '../configuration/index.ts'
import TrackType from '../pluggableElementTypes/TrackType.ts'
import ViewType from '../pluggableElementTypes/ViewType.ts'
import { createBaseTrackConfig } from '../pluggableElementTypes/models/index.ts'
import { ElementId } from '../util/types/mst.ts'
import { stateModelFactory } from './stateModelFactory.ts'

function setup(trackAssemblies: string[]) {
  const pluginManager = new PluginManager()
  const trackConfigSchema = ConfigurationSchema(
    'TestTrack',
    {},
    {
      baseConfiguration: createBaseTrackConfig(pluginManager),
      explicitIdentifier: 'trackId',
    },
  )
  const Track = types.model('TestTrack', {
    id: ElementId,
    type: types.literal('TestTrack'),
    configuration: ConfigurationReference(trackConfigSchema),
  })
  const View = types.model('TestView', {
    id: ElementId,
    type: types.literal('TestView'),
    assemblyNames: types.array(types.string),
  })
  pluginManager.addTrackType(
    () =>
      new TrackType({
        name: 'TestTrack',
        configSchema: trackConfigSchema,
        stateModel: Track,
      }),
  )
  pluginManager.addViewType(
    () =>
      new ViewType({
        name: 'TestView',
        stateModel: View,
        ReactComponent: () => null,
      }),
  )
  pluginManager.createPluggableElements()
  pluginManager.configure()
  return types
    .model({
      rpcManager: types.optional(types.frozen(), {}),
      configuration: ConfigurationSchema('test', {}),
      tracks: types.array(trackConfigSchema),
      views: types.array(View),
      openTracks: types.array(Track),
      widget: stateModelFactory(pluginManager),
    })
    .views(self => ({
      getTrackById(id: string) {
        return self.tracks.find(t => t.trackId === id)
      },
      get assemblyManager() {
        return {
          getCanonicalAssemblyName: (name: string) =>
            name === 'GRCm38' ? 'mm10' : name,
        }
      },
    }))
    .actions(self => ({
      closeTrack() {
        self.openTracks.clear()
      },
      closeView() {
        self.views.clear()
      },
    }))
    .create(
      {
        tracks: [
          {
            trackId: 'reads',
            type: 'TestTrack',
            name: 'reads',
            assemblyNames: trackAssemblies,
          },
        ],
        views: [{ id: 'v', type: 'TestView', assemblyNames: ['hg38', 'mm10'] }],
        openTracks: [{ id: 't', type: 'TestTrack', configuration: 'reads' }],
        widget: {
          type: 'BaseFeatureWidget',
          view: 'v',
          track: 't',
          trackId: 'reads',
        },
      },
      { pluginManager },
    )
}

test.each([
  ['its second genome', ['mm10'], 'mm10'],
  ['an alias of its second genome', ['GRCm38'], 'mm10'],
  ['both', ['mm10', 'hg38'], 'hg38'],
  ['neither', [], 'hg38'],
])('a widget on a track of %s', (_which, trackAssemblies, expected) => {
  const session = setup(trackAssemblies)
  expect(session.widget.viewAssemblyName).toBe(expected)
  session.closeTrack()
  expect(session.widget.track).toBeUndefined()
  expect(session.widget.viewAssemblyName).toBe(expected)
  session.closeView()
  expect(session.widget.viewAssemblyName).toBeUndefined()
})
