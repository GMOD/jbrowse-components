// v4 said `disableAnalytics`, `disableGeneHeuristic` and `hideUris`, and a
// config file, a saved session and a share link still do. Each is checked on
// the path it arrives by, down to what the adapter emits.
import { loadSessionSpec } from '@jbrowse/app-core'
import PluginManager from '@jbrowse/core/PluginManager'
import { hydrateTrackConfig, readConfObject } from '@jbrowse/core/configuration'
import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import corePlugins from './corePlugins.ts'
import rootModelFactory from './rootModel/rootModel.ts'
import sessionModelFactory from './sessionModel/index.ts'

import type { BaseFeatureDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'

jest.mock('./makeWorkerInstance', () => () => {})

const bedLocation = {
  localPath:
    require.resolve('../../../plugins/bed/src/BedAdapter/test_data/volvox-bed12.bed'),
  locationType: 'LocalPathLocation',
}

const track = (trackId: string, spelling: 'v4' | 'current' | 'unset') => ({
  trackId,
  type: 'FeatureTrack',
  name: trackId,
  assemblyNames: ['volvox'],
  adapter: {
    type: 'BedAdapter',
    bedLocation,
    ...(spelling === 'v4' ? { disableGeneHeuristic: true } : {}),
    ...(spelling === 'current' ? { geneHeuristic: { enabled: false } } : {}),
  },
  formatAbout: {
    ...(spelling === 'v4' ? { hideUris: true } : {}),
    ...(spelling === 'current' ? { uris: { show: false } } : {}),
  },
})

function setup(jbrowse: Record<string, unknown> = {}) {
  const pluginManager = new PluginManager(corePlugins.map(P => new P()))
  pluginManager.createPluggableElements()
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const rootModel = rootModelFactory({
    pluginManager,
    sessionModelFactory,
  }).create({
    jbrowse: {
      ...jbrowse,
      configuration: {
        rpc: { defaultDriver: 'MainThreadRpcDriver' },
        ...(jbrowse.configuration as Record<string, unknown> | undefined),
      },
    },
  })
  pluginManager.setRootModel(rootModel)
  pluginManager.configure()
  return { pluginManager, rootModel, warn }
}

async function read(pluginManager: PluginManager, entry: unknown) {
  const config = hydrateTrackConfig(
    pluginManager,
    entry as Record<string, unknown>,
  )!
  const { getAdapterClass } = pluginManager.getAdapterType('BedAdapter')
  const Adapter = await getAdapterClass()
  const adapter = new Adapter(
    config.adapter,
    undefined,
    pluginManager,
  ) as BaseFeatureDataAdapter
  const features = await firstValueFrom(
    adapter
      .getFeatures({
        refName: 'ctgA',
        start: 0,
        end: 50000,
        assemblyName: 'volvox',
      })
      .pipe(toArray()),
  )
  return {
    geneHeuristic: readConfObject(config.adapter, ['geneHeuristic', 'enabled']),
    showUris: readConfObject(config, ['formatAbout', 'uris', 'show']),
    drawsGenes: features.some(f => f.get('type') === 'mRNA'),
  }
}

const off = { geneHeuristic: false, showUris: false, drawsGenes: false }

test('the file draws genes where neither name is written', async () => {
  const { pluginManager, warn } = setup()
  expect(await read(pluginManager, track('unset', 'unset'))).toEqual({
    geneHeuristic: true,
    showUris: true,
    drawsGenes: true,
  })
  warn.mockRestore()
})

test('a config file in the v4 names loads as one in the current names', async () => {
  const { pluginManager, rootModel, warn } = setup({
    configuration: { disableAnalytics: true, formatAbout: { hideUris: true } },
    tracks: [track('old', 'v4'), track('new', 'current')],
  })
  const { configuration } = rootModel.jbrowse
  expect(readConfObject(configuration, ['analytics', 'enabled'])).toBe(false)
  expect(readConfObject(configuration, ['formatAbout', 'uris', 'show'])).toBe(
    false,
  )
  rootModel.setSession({ name: 's' })
  const session = rootModel.session!
  expect(await read(pluginManager, session.getTrackById('old'))).toEqual(off)
  expect(await read(pluginManager, session.getTrackById('new'))).toEqual(off)
  expect(warn).not.toHaveBeenCalled()
  warn.mockRestore()
})

test('a saved session in the v4 names loads as one in the current names', async () => {
  const { pluginManager, rootModel, warn } = setup()
  rootModel.setSession({
    name: 'saved',
    sessionTracks: [track('old', 'v4'), track('new', 'current')],
  })
  const session = rootModel.session!
  expect(await read(pluginManager, session.getTrackById('old'))).toEqual(off)
  expect(await read(pluginManager, session.getTrackById('new'))).toEqual(off)
  expect(warn).not.toHaveBeenCalled()
  warn.mockRestore()
})

test('a share link’s session spec in the v4 names loads the same way', async () => {
  const { pluginManager, rootModel, warn } = setup()
  await loadSessionSpec(
    { sessionTracks: [track('old', 'v4')], views: [] },
    pluginManager,
  )
  expect(
    await read(pluginManager, rootModel.session!.getTrackById('old')),
  ).toEqual(off)
  expect(warn).not.toHaveBeenCalled()
  warn.mockRestore()
})
