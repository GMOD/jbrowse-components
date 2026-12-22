import { types } from '@jbrowse/mobx-state-tree'

import PluginManager from '../../PluginManager.ts'
import {
  ConfigurationSchema,
  readConfObject,
  refusingUndeclaredKeys,
} from '../../configuration/index.ts'
import AdapterType from '../AdapterType.ts'
import TrackType from '../TrackType.ts'
import { createBaseTrackConfig } from './index.ts'

// `BaseTrackModel.adapterConfig` and `BaseDisplayModel.adapterConfig` are typed
// `Record<string, unknown>` with NO `| undefined`, and this is the fact that
// makes that honest.
//
// It looks like it shouldn't hold. `adapter` is
// `pluginManager.pluggableConfigSchemaType('adapter')`, i.e. a bare
// `types.union(...)` of the registered adapter schemas — no `types.maybe`, no
// `defaultValue`. Every union member is a config schema whose slots all have
// defaults, though, so MST can create one from nothing and instantiates the first
// rather than leaving the slot empty.
//
// Worth pinning rather than trusting, because the failure is silent in both
// directions: wrap the slot in `types.maybe` (or give a union member a required
// slot) and every `adapterConfig` reader starts lying about a value that is now
// undefined at runtime, with no compile error anywhere — the annotation says it
// cannot happen. It is also what let the old `if (!adapterConfig) throw` in
// `adapterType` be removed as unreachable.
function trackConfigSchema() {
  const pluginManager = new PluginManager()
  for (const name of ['AAdapter', 'BAdapter']) {
    pluginManager.addAdapterType(
      () =>
        new AdapterType({
          name,
          configSchema: ConfigurationSchema(
            name,
            { uri: { type: 'string', defaultValue: '' } },
            { explicitlyTyped: true },
          ),
          getAdapterClass: () => Promise.reject(new Error('not instantiated')),
        }),
    )
  }
  pluginManager.addTrackType(() => {
    const configSchema = ConfigurationSchema(
      'FeatureTrack',
      {},
      {
        baseConfiguration: createBaseTrackConfig(pluginManager),
        explicitIdentifier: 'trackId',
      },
    )
    return new TrackType({
      name: 'FeatureTrack',
      configSchema,
      stateModel: types.model('FeatureTrack', {}),
    })
  })
  pluginManager.createPluggableElements()
  pluginManager.configure()
  return pluginManager.getTrackType('FeatureTrack').configSchema
}

describe('the track `adapter` slot never reads as undefined', () => {
  it('materializes an object when `adapter` is omitted entirely', () => {
    const conf = trackConfigSchema().create({
      trackId: 'omitted',
      type: 'FeatureTrack',
    })
    const adapter = readConfObject(conf, 'adapter')
    expect(adapter).toBeDefined()
    expect(typeof adapter).toBe('object')
  })

  it('materializes an object when `adapter` is explicitly undefined', () => {
    const conf = trackConfigSchema().create({
      trackId: 'explicit-undefined',
      type: 'FeatureTrack',
      adapter: undefined,
    })
    const adapter = readConfObject(conf, 'adapter')
    expect(adapter).toBeDefined()
    expect(typeof adapter).toBe('object')
  })

  it('keeps a declared adapter intact', () => {
    const conf = trackConfigSchema().create({
      trackId: 'declared',
      type: 'FeatureTrack',
      adapter: { type: 'BAdapter', uri: 'b.txt' },
    })
    expect(readConfObject(conf, 'adapter')).toMatchObject({
      type: 'BAdapter',
      uri: 'b.txt',
    })
  })
})

describe('an adapter naming no registered type', () => {
  const track = (adapter: unknown) => ({
    trackId: 'untyped',
    type: 'FeatureTrack',
    adapter,
  })
  let warn: jest.SpyInstance
  beforeEach(() => {
    warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterEach(() => {
    warn.mockRestore()
  })

  it('is named once on a load, which takes the first adapter registered', () => {
    const schema = trackConfigSchema()
    schema.create(track({ uri: 'b.txt' }))
    schema.create(track({ uri: 'b.txt' }))
    expect(warn.mock.calls.flat()).toEqual([
      'an adapter names its "type", such as "BedAdapter", and {"uri":"b.txt"} names none: loading it as CytobandAdapter',
    ])
  })

  it('is refused on a write', () => {
    const schema = trackConfigSchema()
    expect(() =>
      refusingUndeclaredKeys(() => schema.create(track({ uri: 'w.txt' }))),
    ).toThrow(/names its "type".*names none$/)
  })

  it('is named by the type it misspells', () => {
    const words = 'no plugin loaded here registers an adapter type "BAdaptor"'
    const schema = trackConfigSchema()
    const misspelt = track({ type: 'BAdaptor', uri: 'b.txt' })
    expect(() => schema.create(misspelt)).toThrow()
    expect(warn.mock.calls.flat()).toEqual([words])
    expect(() => refusingUndeclaredKeys(() => schema.create(misspelt))).toThrow(
      words,
    )
  })

  it('loads without a word when it is omitted or empty', () => {
    const schema = trackConfigSchema()
    schema.create(track(undefined))
    schema.create(track({}))
    expect(warn).not.toHaveBeenCalled()
  })

  // the type check reports only that the value failed to preprocess, so the
  // words reach a load on the console and a write in the error
  it.each(['x.bed', 3, [{ type: 'BAdapter' }]])(
    'is refused as %j, naming no particular adapter schema',
    adapter => {
      const words = /^an adapter is an object naming its "type"/
      const schema = trackConfigSchema()
      expect(() => schema.create(track(adapter))).toThrow()
      expect(warn.mock.calls.flat()).toEqual([expect.stringMatching(words)])
      expect(() =>
        refusingUndeclaredKeys(() => schema.create(track(adapter))),
      ).toThrow(words)
    },
  )
})
