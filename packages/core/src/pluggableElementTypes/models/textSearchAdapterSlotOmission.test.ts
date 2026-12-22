import { currentTextSearch } from '@jbrowse/add-track-core'
import { types } from '@jbrowse/mobx-state-tree'

import PluginManager from '../../PluginManager.ts'
import {
  ConfigurationSchema,
  readConfObject,
  setConf,
} from '../../configuration/index.ts'
import TextSearchAdapterType from '../TextSearchAdapterType.ts'
import TrackType from '../TrackType.ts'
import { createBaseTrackConfig } from './index.ts'

// Registration order mirrors products/jbrowse-desktop/src/corePlugins.ts:
// LegacyJBrowsePlugin (JBrowse1TextSearchAdapter) registers before TrixPlugin.
function trackConfigSchema() {
  const pluginManager = new PluginManager()
  const adapterDefaults: [string, string][] = [
    ['JBrowse1TextSearchAdapter', '/volvox/names'],
    ['TrixTextSearchAdapter', ''],
  ]
  for (const [name, uriDefault] of adapterDefaults) {
    pluginManager.addTextSearchAdapterType(
      () =>
        new TextSearchAdapterType({
          name,
          configSchema: ConfigurationSchema(
            name,
            {
              uri: { type: 'string', defaultValue: uriDefault },
              assemblyNames: { type: 'stringArray', defaultValue: [] },
            },
            { explicitlyTyped: true },
          ),
          getAdapterClass: () => Promise.reject(new Error('not instantiated')),
        }),
    )
  }
  pluginManager.addTrackType(
    () =>
      new TrackType({
        name: 'FeatureTrack',
        configSchema: featureTrackConfigSchema(pluginManager),
        stateModel: types.model('FeatureTrack', {}),
      }),
  )
  pluginManager.createPluggableElements()
  pluginManager.configure()
  return featureTrackConfigSchema(pluginManager)
}

// Rebuilt rather than read back off the track type, whose `configSchema`
// declares only the slots every track shares, not `textSearch`.
function featureTrackConfigSchema(pluginManager: PluginManager) {
  return ConfigurationSchema(
    'FeatureTrack',
    {},
    {
      baseConfiguration: createBaseTrackConfig(pluginManager),
      explicitIdentifier: 'trackId',
    },
  )
}

test('a track with no textSearch configured reads its adapter as undefined', () => {
  const conf = trackConfigSchema().create({
    trackId: 'no-index',
    type: 'FeatureTrack',
  })
  const adapter = readConfObject(conf, ['textSearch', 'adapter'])
  expect(adapter).toBeUndefined()
})

test('a track with a declared textSearch.adapter keeps it intact', () => {
  const conf = trackConfigSchema().create({
    trackId: 'has-index',
    type: 'FeatureTrack',
    textSearch: {
      adapter: { type: 'TrixTextSearchAdapter', uri: 'genes.ix' },
    },
  })
  const adapter = readConfObject(conf, ['textSearch', 'adapter'])
  expect(adapter).toMatchObject({
    type: 'TrixTextSearchAdapter',
    uri: 'genes.ix',
  })
})

test('a null write clears a declared textSearch.adapter', () => {
  const conf = trackConfigSchema().create({
    trackId: 'cleared',
    type: 'FeatureTrack',
    textSearch: {
      adapter: { type: 'TrixTextSearchAdapter', uri: 'genes.ix' },
    },
  })
  setConf(conf, ['textSearch', 'adapter'], null)
  expect(readConfObject(conf, ['textSearch', 'adapter'])).toBeUndefined()
})

test("v1.3's track-level text search keys move into textSearch", () => {
  const v13Adapter = 'textSearchAdapter'
  const v13Attributes = 'textSearchIndexingAttributes'
  const conf = trackConfigSchema().create({
    trackId: 'v13',
    type: 'FeatureTrack',
    [v13Adapter]: { type: 'TrixTextSearchAdapter', uri: 'genes.ix' },
    [v13Attributes]: ['Name', 'ID'],
  })
  expect(readConfObject(conf, ['textSearch', 'adapter'])).toMatchObject({
    type: 'TrixTextSearchAdapter',
    uri: 'genes.ix',
  })
  expect(readConfObject(conf, ['textSearch', 'attributes'])).toEqual([
    'Name',
    'ID',
  ])
})

test("v4's textSearching moves into textSearch member by member", () => {
  const conf = trackConfigSchema().create({
    trackId: 'v4',
    type: 'FeatureTrack',
    textSearching: {
      textSearchAdapter: 'genes.ix',
      indexingAttributes: ['Name'],
      indexingFeatureTypesToExclude: ['CDS'],
    },
  })
  expect(readConfObject(conf, ['textSearch', 'adapter'])).toMatchObject({
    type: 'TrixTextSearchAdapter',
    uri: 'genes.ix',
  })
  expect(readConfObject(conf, ['textSearch', 'attributes'])).toEqual(['Name'])
  expect(readConfObject(conf, ['textSearch', 'excludeTypes'])).toEqual(['CDS'])
})

test('a raw entry reads its current adapter whole over a v4 one', () => {
  expect(
    currentTextSearch({
      textSearch: { adapter: { uri: 'new.ix' } },
      textSearching: {
        textSearchAdapter: { ixFilePath: { uri: 'old.ix' } },
        indexingAttributes: ['Name'],
      },
    }),
  ).toEqual({ adapter: { uri: 'new.ix' }, attributes: ['Name'] })
})

test("a track loads v4's textSearching adapter over v1.3's track-level one", () => {
  const v13Adapter = 'textSearchAdapter'
  const conf = trackConfigSchema().create({
    trackId: 'both',
    type: 'FeatureTrack',
    [v13Adapter]: { type: 'TrixTextSearchAdapter', uri: 'v13.ix' },
    textSearching: {
      textSearchAdapter: { type: 'TrixTextSearchAdapter', uri: 'v4.ix' },
    },
  })
  expect(readConfObject(conf, ['textSearch', 'adapter'])).toMatchObject({
    uri: 'v4.ix',
  })
})
