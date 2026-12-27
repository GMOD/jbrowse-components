import { BaseFeatureDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'
import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import { ungatedResult } from '@jbrowse/core/rpc/byteBudget'
import { SimpleFeature } from '@jbrowse/core/util'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'

import { executeRenderMultiWiggleData } from './executeRenderMultiWiggleData.ts'

import type { RawFeatureArrays } from '../util.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { Feature, Region, StatusCallback } from '@jbrowse/core/util'
import type { WiggleDataResult } from '@jbrowse/wiggle-core'

jest.mock('@jbrowse/core/data_adapters/getFeatureAdapter')

const pm = {} as unknown as PluginManager

const regions: Region[] = [
  { refName: 'chr1', start: 0, end: 100, assemblyName: 'hg38' },
  { refName: 'chr2', start: 0, end: 100, assemblyName: 'hg38' },
]

function raw(scores: number[]): RawFeatureArrays {
  return {
    starts: new Uint32Array(scores.map((_s, i) => i * 10)),
    ends: new Uint32Array(scores.map((_s, i) => i * 10 + 5)),
    scores: new Float32Array(scores),
    count: scores.length,
  }
}

function scoresOf(result: WiggleDataResult, name: string) {
  const source = result.sources.find(s => s.name === name)!
  return Array.from(source.featureScores)
}

async function runGated(args: {
  sources?: { name: string }[]
  origin?: number
  statusCallback?: StatusCallback
  byteLimit?: number
  yField?: string
}) {
  const { value } = await executeRenderMultiWiggleData({
    pluginManager: pm,
    args: {
      sessionId: 'sid',
      adapterConfig: {},
      regions,
      ...args,
    },
  })
  return value
}

async function run(args: Parameters<typeof runGated>[0]) {
  return (await runGated(args)).map(result =>
    ungatedResult(result, 'RenderMultiWiggleData'),
  )
}

describe('multi-source adapter (batched)', () => {
  it('asks for every region in one call and keeps each source aligned to it', async () => {
    const getMultiSourceFeatureArraysMulti = jest.fn().mockResolvedValue([
      { source: 'a', raws: [raw([1, 2]), raw([3])] },
      { source: 'b', raws: [raw([-4]), raw([5])] },
    ])
    // a plugin's multi-source adapter with only the base `getSources`
    // (jbrowse-plugin-zarr's MultiWiggleZarrAdapter)
    const getSources = jest
      .fn()
      .mockResolvedValue([{ name: 'a' }, { name: 'b' }])
    jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
      getZoomRange: async () => ({ minBpPerPx: 2, maxBpPerPx: 8 }),
      getValueDomain: async () => undefined,
      getMultiSourceFeatureArraysMulti,
      getSources,
    } as never)

    const results = await run({})
    expect(results.map(r => r.zoomRange)).toEqual([
      { minBpPerPx: 2, maxBpPerPx: 8 },
      { minBpPerPx: 2, maxBpPerPx: 8 },
    ])

    // one fan-out for the whole view, not one per region
    expect(getMultiSourceFeatureArraysMulti).toHaveBeenCalledTimes(1)
    expect(getMultiSourceFeatureArraysMulti.mock.calls[0]![0]).toEqual(regions)
    expect(getSources).toHaveBeenCalledWith(regions)

    expect(results).toHaveLength(2)
    expect(scoresOf(results[0]!, 'a')).toEqual([1, 2])
    expect(scoresOf(results[0]!, 'b')).toEqual([-4])
    expect(scoresOf(results[1]!, 'a')).toEqual([3])
    expect(scoresOf(results[1]!, 'b')).toEqual([5])
  })

  it('gives a source absent from the payload an empty entry in every region', async () => {
    jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
      getZoomRange: async () => undefined,
      getValueDomain: async () => undefined,
      getMultiSourceFeatureArraysMulti: jest
        .fn()
        .mockResolvedValue([{ source: 'a', raws: [raw([1]), raw([2])] }]),
      getSourcesAndWarnings: async () => ({ sources: [{ name: 'a' }] }),
    } as never)

    // caller's list wins for a multi-source adapter, so 'ghost' must still be
    // present (with zero features) or row placement shifts between regions
    const results = await run({ sources: [{ name: 'a' }, { name: 'ghost' }] })

    expect(results.map(r => r.sources.map(s => s.name))).toEqual([
      ['a', 'ghost'],
      ['a', 'ghost'],
    ])
    expect(scoresOf(results[0]!, 'ghost')).toEqual([])
    expect(scoresOf(results[1]!, 'a')).toEqual([2])
  })

  it('ships every score of a signed source, unpartitioned', async () => {
    jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
      getZoomRange: async () => undefined,
      getValueDomain: async () => undefined,
      getMultiSourceFeatureArraysMulti: jest
        .fn()
        .mockResolvedValue([{ source: 'a', raws: [raw([3, -2]), raw([1])] }]),
      getSourcesAndWarnings: async () => ({ sources: [{ name: 'a' }] }),
    } as never)

    const results = await run({})
    expect(scoresOf(results[0]!, 'a')).toEqual([3, -2])
  })
})

// The shape of the hg002_haplotypes incident: a buffer shared across calls,
// such as EMPTY_RAW's should a source ever alias it, is moved by the first
// reply and breaks the next. 'ghost' is absent everywhere and chr2 is empty
// for 'a', which are the two ways a source comes out empty.
it('consecutive replies, empty sources included, each transfer only their own buffers', async () => {
  jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
    getZoomRange: async () => undefined,
    getValueDomain: async () => undefined,
    getMultiSourceFeatureArraysMulti: async () => [
      { source: 'a', raws: [raw([1, 2]), raw([])] },
    ],
    getSourcesAndWarnings: async () => ({ sources: [{ name: 'a' }] }),
  } as never)
  // what postMessage does to the list: a buffer an earlier reply already moved
  // throws here as it does there
  const post = ({ transferables }: { transferables: Transferable[] }) => {
    for (const buffer of transferables) {
      ;(buffer as ArrayBuffer).transfer()
    }
  }
  const fetch = () =>
    executeRenderMultiWiggleData({
      pluginManager: pm,
      args: {
        sessionId: 'sid',
        adapterConfig: {},
        regions,
        sources: [{ name: 'a' }, { name: 'ghost' }],
      },
    })

  post(await fetch())
  post(await fetch())
})

it("carries the source listing's warnings on every region", async () => {
  jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
    getZoomRange: async () => undefined,
    getValueDomain: async () => undefined,
    getMultiSourceFeatureArraysMulti: async () => [
      { source: 'a', raws: [raw([1]), raw([2])] },
    ],
    getSourcesAndWarnings: async () => ({
      sources: [{ name: 'a' }],
      warnings: ['2 samples unmatched'],
    }),
  } as never)

  const results = await run({})
  expect(results.map(r => r.warnings)).toEqual([
    ['2 samples unmatched'],
    ['2 samples unmatched'],
  ])
})

describe('plain feature adapter fallback', () => {
  function feature(source: string, start: number, score: number) {
    return new SimpleFeature({
      uniqueId: `${source}-${start}`,
      refName: 'chr1',
      start,
      end: start + 10,
      score,
      source,
    })
  }

  it('groups by source per region and unions sources across regions', async () => {
    const getFeaturesArray = jest
      .fn()
      // region 0 has only 'a'; 'b' first appears in region 1
      .mockResolvedValueOnce([feature('a', 0, 1)])
      .mockResolvedValueOnce([feature('a', 0, 2), feature('b', 10, 3)])
    jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
      getFeaturesArray,
      getZoomRange: async () => undefined,
      getValueDomain: async () => undefined,
    } as never)

    const results = await run({})

    expect(getFeaturesArray).toHaveBeenCalledTimes(2)
    // a source discovered late still lands in every region's list, empty where
    // it has no features — otherwise it stays invisible after navigation
    expect(results.map(r => r.sources.map(s => s.name))).toEqual([
      ['a', 'b'],
      ['a', 'b'],
    ])
    expect(scoresOf(results[0]!, 'a')).toEqual([1])
    expect(scoresOf(results[0]!, 'b')).toEqual([])
    expect(scoresOf(results[1]!, 'b')).toEqual([3])
  })

  // A plain bedGraph pointed at a MultiQuantitativeTrack has no source column,
  // so every feature comes back with `source: undefined`. Grouping used to
  // stringify that into a subtrack literally named "undefined", which reached
  // the tooltip as `undefined: 5`.
  it("takes a samples table's rows and their columns over the sources the features name", async () => {
    jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
      getFeaturesArray: jest
        .fn()
        .mockResolvedValue([feature('a', 0, 1), feature('b', 10, 2)]),
      getSourcesAndWarnings: async () => ({
        sources: [{ name: 'b', hap1: '22 kb deletion' }],
        warnings: ['a is not in the table'],
      }),
      getZoomRange: async () => undefined,
      getValueDomain: async () => undefined,
    } as never)

    const [first] = await run({})

    expect(first!.sources).toEqual([
      expect.objectContaining({ name: 'b', hap1: '22 kb deletion' }),
    ])
    expect(scoresOf(first!, 'b')).toEqual([2])
    expect(first!.warnings).toEqual(['a is not in the table'])
  })

  it('counts the features holding no number in the plotted field', async () => {
    jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
      getFeaturesArray: jest
        .fn()
        .mockResolvedValueOnce([feature('a', 0, 1), feature('b', 10, 2)])
        .mockResolvedValueOnce([]),
      getZoomRange: async () => undefined,
      getValueDomain: async () => undefined,
    } as never)

    const results = await run({ yField: 'noSuchField' })
    expect(results.map(r => r.skipped)).toEqual([2, undefined])
  })

  it('says a source storing only scores draws them in place of another field', async () => {
    jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
      getFeatureArrays: async () => [raw([1]), raw([2])],
      getZoomRange: async () => undefined,
      getValueDomain: async () => undefined,
    } as never)

    const [typo] = await run({ yField: 'maxscore' })
    expect(typo!.warnings).toEqual([
      expect.stringContaining('`score` is drawn in place of `maxscore`'),
    ])
    const [stored] = await run({ yField: 'maxScore' })
    expect(stored).not.toHaveProperty('warnings')
  })

  it('discovers the sources from the features where the adapter has no table', async () => {
    jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
      getFeaturesArray: jest.fn().mockResolvedValue([feature('a', 0, 1)]),
      getSourcesAndWarnings: async () => undefined,
      getZoomRange: async () => undefined,
      getValueDomain: async () => undefined,
    } as never)

    const [first] = await run({})

    expect(first!.sources.map(s => s.name)).toEqual(['a'])
  })

  it('names a source-less feature group with the empty string, not "undefined"', async () => {
    const anon = (start: number, score: number) =>
      new SimpleFeature({
        uniqueId: `anon-${start}`,
        refName: 'chr1',
        start,
        end: start + 10,
        score,
      })
    jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
      getZoomRange: async () => undefined,
      getValueDomain: async () => undefined,
      getFeaturesArray: jest.fn().mockResolvedValue([anon(0, 5), anon(10, 6)]),
    } as never)

    const results = await run({})

    expect(results[0]!.sources.map(s => s.name)).toEqual([''])
    expect(scoresOf(results[0]!, '')).toEqual([5, 6])
  })

  // The regions download at once through one status field, so each gets its own
  // fan-out slot: unslotted, the last writer won and the first region to finish
  // blanked the label while the rest were still downloading.
  it('aggregates concurrent per-region download progress into one bar', async () => {
    const slots: StatusCallback[] = []
    const getFeaturesArray = jest
      .fn()
      .mockImplementation(
        (_region: unknown, opts: { statusCallback?: StatusCallback }) => {
          slots.push(opts.statusCallback!)
          return Promise.resolve([])
        },
      )
    jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
      getFeaturesArray,
      getZoomRange: async () => undefined,
      getValueDomain: async () => undefined,
    } as never)

    const seen: unknown[] = []
    await run({
      statusCallback: s => {
        seen.push(s)
      },
    })

    // both regions were handed a callback, and not the same one
    expect(slots).toHaveLength(2)
    expect(slots[0]).not.toBe(slots[1])

    seen.length = 0
    slots[0]!({ message: 'Downloading wiggle data', current: 10, total: 100 })
    slots[1]!({ message: 'Downloading wiggle data', current: 30, total: 200 })
    // summed, not last-writer-wins
    expect(seen.at(-1)).toEqual({
      message: 'Downloading wiggle data',
      current: 40,
      total: 300,
    })
  })

  // Source names come out of a file's column, so they can be anything. Both of
  // these are why the grouping is a Map rather than a plain object: integer-like
  // keys hoist ahead of the rest in one, and Object.prototype members read back
  // as inherited functions.
  it('discovers numeric-looking sources in file order, not numeric order', async () => {
    jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
      getZoomRange: async () => undefined,
      getValueDomain: async () => undefined,
      getFeaturesArray: jest
        .fn()
        .mockResolvedValue([
          feature('10', 0, 1),
          feature('2', 10, 2),
          feature('1', 20, 3),
        ]),
    } as never)

    const results = await run({})

    expect(results[0]!.sources.map(s => s.name)).toEqual(['10', '2', '1'])
    expect(scoresOf(results[0]!, '10')).toEqual([1])
  })

  it('handles a source named after an Object.prototype member', async () => {
    jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
      getZoomRange: async () => undefined,
      getValueDomain: async () => undefined,
      getFeaturesArray: jest
        .fn()
        .mockResolvedValue([feature('constructor', 0, 7)]),
    } as never)

    const results = await run({})

    expect(results[0]!.sources.map(s => s.name)).toEqual(['constructor'])
    expect(scoresOf(results[0]!, 'constructor')).toEqual([7])
  })

  it("keeps the caller's source order ahead of newly-discovered ones", async () => {
    jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
      getZoomRange: async () => undefined,
      getValueDomain: async () => undefined,
      getFeaturesArray: jest
        .fn()
        .mockResolvedValue([feature('z', 0, 1), feature('m', 10, 2)]),
    } as never)

    const results = await run({ sources: [{ name: 'm' }] })

    expect(results[0]!.sources.map(s => s.name)).toEqual(['m', 'z'])
  })
})

// A BigWig carries one signal and no source column. Walking its features to
// group them by `source` would build the one bucket they already are, and would
// decline the coalesced pass over every region at once — which is the whole
// reason the regions arrive together.
describe('single-source typed-array adapter', () => {
  it('takes the batched array path and reports one unnamed source', async () => {
    const getFeatureArrays = jest
      .fn()
      .mockResolvedValue([raw([1, 2]), raw([3])])
    const getFeaturesArray = jest.fn()
    jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
      getZoomRange: async () => undefined,
      getValueDomain: async () => undefined,
      getFeatureArrays,
      getFeaturesArray,
    } as never)

    const results = await run({})

    expect(getFeatureArrays).toHaveBeenCalledTimes(1)
    expect(getFeatureArrays.mock.calls[0]![0]).toEqual(regions)
    expect(getFeaturesArray).not.toHaveBeenCalled()
    expect(results.map(r => r.sources.map(s => s.name))).toEqual([[''], ['']])
    expect(scoresOf(results[0]!, '')).toEqual([1, 2])
    expect(scoresOf(results[1]!, '')).toEqual([3])
  })
})

// A computed adapter, the GC track's, reads every base of what it is asked
// for, so the budget is checked before anything is read.
describe('a byte budget', () => {
  function gcLikeAdapter(bytesPerRegion: number) {
    const getFeatureArrays = jest.fn(async () => [raw([1]), raw([2])])
    class GCLikeAdapter extends BaseFeatureDataAdapter {
      getFeatureArrays = getFeatureArrays
      async getRefNames() {
        return []
      }
      getFeatures() {
        return ObservableCreate<Feature>(observer => {
          observer.complete()
        })
      }
      async getRegionByteSize() {
        return bytesPerRegion
      }
    }
    jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue(new GCLikeAdapter())
    return getFeatureArrays
  }

  it('refuses every region, reading none, when the largest is over it', async () => {
    const getFeatureArrays = gcLikeAdapter(248_956_422)
    expect(await runGated({ byteLimit: 10_000_000 })).toEqual([
      { regionTooLarge: true, bytes: 248_956_422 },
      { regionTooLarge: true, bytes: 248_956_422 },
    ])
    expect(getFeatureArrays).not.toHaveBeenCalled()
  })

  it('reports what each region measured when it fits', async () => {
    gcLikeAdapter(5_000)
    const results = await run({ byteLimit: 10_000_000 })
    expect(results.map(r => r.bytes)).toEqual([5_000, 5_000])
  })

  it('measures nothing without one', async () => {
    gcLikeAdapter(248_956_422)
    const results = await run({})
    expect(results.map(r => r.bytes)).toEqual([undefined, undefined])
  })
})
