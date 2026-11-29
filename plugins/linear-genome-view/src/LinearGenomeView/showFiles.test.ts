import Plugin from '@jbrowse/core/Plugin'
import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { BaseFeatureDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'
import AdapterType from '@jbrowse/core/pluggableElementTypes/AdapterType'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'
import { addAdapterGuesser } from '@jbrowse/core/util/tracks'
import { createTestSession } from '@jbrowse/web/testUtils'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { Feature } from '@jbrowse/core/util'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const noFile = { uri: '', locationType: 'UriLocation' }

class WalksAdapter extends BaseFeatureDataAdapter {
  async getRefNames() {
    return []
  }

  getFeatures() {
    return ObservableCreate<Feature>(observer => {
      observer.complete()
    })
  }
}

class WalksPlugin extends Plugin {
  name = 'WalksPlugin'

  install(pluginManager: PluginManager) {
    pluginManager.addAdapterType(
      () =>
        new AdapterType({
          name: 'WalksAdapter',
          configSchema: ConfigurationSchema(
            'WalksAdapter',
            {
              walksLocation: { type: 'fileLocation', defaultValue: noFile },
              walksIndex: { type: 'fileLocation', defaultValue: noFile },
            },
            { explicitlyTyped: true },
          ),
          adapterMetadata: { indexSuffixes: ['.idx'] },
          getAdapterClass: () => Promise.resolve(WalksAdapter),
        }),
    )
    addAdapterGuesser(pluginManager, (file, index) =>
      'name' in file && file.name.endsWith('.walks.gz')
        ? { type: 'WalksAdapter', walksLocation: file, walksIndex: index }
        : undefined,
    )
  }
}

async function setup(withWalks = false) {
  const session = createTestSession({
    runtimePlugins: withWalks
      ? [
          {
            plugin: new WalksPlugin(),
            definition: { name: 'WalksPlugin', umdUrl: 'walks.js' },
          },
        ]
      : [],
    sessionSnapshot: {
      views: [{ type: 'LinearGenomeView', displayedRegions: [], tracks: [] }],
    },
  }) as any
  session.addAssemblyConf({
    name: 'volvox',
    sequence: {
      trackId: 'ref0',
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: [
          { refName: 'ctgA', uniqueId: 'ctgA', start: 0, end: 1000, seq: '' },
        ],
      },
    },
  })
  const view = session.views[0]
  await view.navToLocString('ctgA:1..100', 'volvox')
  return { session, view }
}

const bed = (name: string) => new File(['ctgA\t1\t10\tx\n'], name)

const shownIds = (view: { tracks: { configuration: { trackId: string } }[] }) =>
  view.tracks.map(t => t.configuration.trackId)

test('each data file becomes a shown session track on the view assembly', async () => {
  const { session, view } = await setup()
  const ids = await view.showFiles([bed('a.bed'), bed('b.bed')])
  expect(ids).toHaveLength(2)
  expect(shownIds(view)).toEqual(ids)
  expect(session.sessionTracks.map((t: any) => t.assemblyNames)).toEqual([
    ['volvox'],
    ['volvox'],
  ])
  for (const id of ids) {
    view.hideTrack(id)
  }
})

test('a file of no known type adds nothing from the selection', async () => {
  const { session, view } = await setup()
  await expect(
    view.showFiles([bed('a.bed'), bed('notes.unknownext')]),
  ).rejects.toThrow('could not infer a track type')
  expect(session.sessionTracks).toHaveLength(0)
})

test("a plugin adapter declaring indexSuffixes ['.idx'] pairs g.walks.gz with g.walks.gz.idx", async () => {
  const { session, view } = await setup(true)
  const ids = await view.showFiles([bed('g.walks.gz'), bed('g.walks.gz.idx')])
  expect(ids).toHaveLength(1)
  expect(session.sessionTracks[0].adapter).toMatchObject({
    type: 'WalksAdapter',
    walksLocation: { name: 'g.walks.gz' },
    walksIndex: { name: 'g.walks.gz.idx' },
  })
  view.hideTrack(ids[0])
})
