import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { SimpleFeature } from '@jbrowse/core/util'
import {
  addRelativeUris,
  stripBaseUris,
} from '@jbrowse/core/util/addRelativeUris'
import { resolveUriLocation } from '@jbrowse/core/util/io'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { EMPTY, firstValueFrom, of } from 'rxjs'
import { toArray } from 'rxjs/operators'

import bigWigConfigSchema from '../BigWigAdapter/configSchema.ts'
import MultiWiggleAdapter from './MultiWiggleAdapter.ts'
import configSchema from './configSchema.ts'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { Feature, StatusCallback } from '@jbrowse/core/util'

// A member must serve features; these tests read nothing from most of them.
const getFeatures = () => EMPTY

// getSources strips dataAdapter before returning — these tests only exercise
// metadata flow, never call into dataAdapter.
const stubDataAdapter = { getFeatures }

describe('MultiWiggleAdapter.getZoomRange', () => {
  function adapterOver(
    ranges: ({ minBpPerPx: number; maxBpPerPx: number } | undefined)[],
  ) {
    return new MultiWiggleAdapter(
      configSchema.create({
        bigWigs: ranges.map((_, i) => `https://x/${i}.bw`),
      }),
      jest.fn().mockImplementation(async (conf: { source: string }) => ({
        dataAdapter: {
          getFeatures,
          getZoomRange: async () => ranges[Number(conf.source)],
        },
      })),
    )
  }

  it('intersects its sources ranges and skips a source with none', async () => {
    const adapter = adapterOver([
      { minBpPerPx: 10, maxBpPerPx: 40 },
      undefined,
      { minBpPerPx: 20, maxBpPerPx: 80 },
    ])
    expect(await adapter.getZoomRange({ bpPerPx: 30 })).toEqual({
      minBpPerPx: 20,
      maxBpPerPx: 40,
    })
    expect(
      await adapter.getZoomRange({ bpPerPx: 30, sources: [{ name: '2' }] }),
    ).toEqual({ minBpPerPx: 20, maxBpPerPx: 80 })
  })

  it('aborts the subtracks still reading when one fails', async () => {
    const aborted: string[] = []
    const adapter = new MultiWiggleAdapter(
      configSchema.create({
        bigWigs: ['https://x/0.bw', 'https://x/1.bw', 'https://x/2.bw'],
      }),
      jest.fn().mockImplementation(async (conf: { source: string }) => ({
        dataAdapter: {
          getFeatures,
          getZoomRange: ({ signal }: { signal: AbortSignal }) =>
            conf.source === '1'
              ? Promise.reject(new Error('404'))
              : new Promise((_, reject) => {
                  signal.addEventListener('abort', () => {
                    aborted.push(conf.source)
                    reject(new Error('aborted'))
                  })
                }),
        },
      })),
    )
    await expect(adapter.getZoomRange({ bpPerPx: 30 })).rejects.toThrow(
      'Subtrack "1": Error: 404',
    )
    expect(aborted.sort()).toEqual(['0', '2'])
  })

  it('answers none when no source declares one', async () => {
    expect(
      await adapterOver([undefined, undefined]).getZoomRange({ bpPerPx: 30 }),
    ).toBeUndefined()
  })

  it('asks no more sources at once than the fetch beside it reads', async () => {
    let inFlight = 0
    let peak = 0
    const adapter = new MultiWiggleAdapter(
      configSchema.create({
        bigWigs: Array.from({ length: 25 }, (_, i) => `https://x/${i}.bw`),
      }),
      jest.fn().mockImplementation(async () => ({
        dataAdapter: {
          getFeatures,
          getZoomRange: async () => {
            inFlight++
            peak = Math.max(peak, inFlight)
            await new Promise(res => setTimeout(res, 0))
            inFlight--
            return { minBpPerPx: 0, maxBpPerPx: 8 }
          },
        },
      })),
    )
    expect(await adapter.getZoomRange({ bpPerPx: 1 })).toEqual({
      minBpPerPx: 0,
      maxBpPerPx: 8,
    })
    expect(peak).toBe(10)
  })
})

describe('files that name a contig differently', () => {
  const files = ['1', 'chr1', '1'] as const
  const region = { assemblyName: 'a', refName: 'chr1', start: 0, end: 100 }
  const split = { ...region, fileRefNames: ['1', 'chr1'] }

  // each member answers only a region under its own name, and counts the times
  // it is asked what that is
  function stack(listed: (own: string) => string[] = own => [own, '2']) {
    const getRefNames = jest.fn()
    const adapter = new MultiWiggleAdapter(
      configSchema.create({
        bigWigs: files.map((_, i) => `https://x/${i}.bw`),
      }),
      jest.fn().mockImplementation(async (conf: { source: string }) => {
        const own = files[Number(conf.source)]!
        return {
          dataAdapter: {
            getRefNames: async () => {
              getRefNames()
              return listed(own)
            },
            getFeatures: ({ refName }: { refName: string }) =>
              refName === own
                ? of(
                    new SimpleFeature({
                      uniqueId: 'f',
                      source: conf.source,
                      refName,
                      start: 1,
                      end: 2,
                    }),
                  )
                : EMPTY,
            getFeatureArrays: async (regions: { refName: string }[]) =>
              regions.map(r => ({ count: r.refName === own ? 1 : 0 })),
            getRegionByteSize: async ([r]: { refName: string }[]) =>
              r!.refName === own ? 10 : 0,
          },
        }
      }),
    )
    return { adapter, getRefNames }
  }

  it('reads each file by its own name for the contig', async () => {
    const { adapter } = stack()
    const features = await adapter.getFeaturesArray(split)
    expect(features.map(f => f.get('source'))).toEqual(['0', '1', '2'])
    // each its file's, as its mate and subfeatures are
    expect(features.map(f => f.get('refName'))).toEqual(['1', 'chr1', '1'])
    expect(features.map(f => f.id())).toEqual(['f', 'f', 'f'])
    const streamed = await firstValueFrom(
      adapter.getFeatures(split).pipe(toArray()),
    )
    expect(streamed).toHaveLength(3)
    expect(await adapter.getRegionByteSize([split])).toBe(30)
    const arrays = await adapter.getMultiSourceFeatureArraysMulti([split])
    expect(arrays.map(({ raws }) => raws[0]!.count)).toEqual([1, 1, 1])
  })

  // the one it would be read by as a track of its own
  it('reads a file listing both names by the one the region has', async () => {
    const { adapter } = stack(() => ['1', 'chr1'])
    const features = await adapter.getFeaturesArray(split)
    expect(features.map(f => f.get('source'))).toEqual(['1'])
  })

  it('asks no file its names where they agree', async () => {
    const { adapter, getRefNames } = stack()
    expect(await adapter.getFeaturesArray(region)).toHaveLength(1)
    expect(getRefNames).not.toHaveBeenCalled()
  })
})

describe('MultiWiggleAdapter.getContigs', () => {
  it('lists every subadapter’s contigs at the longest length any states', async () => {
    const subadapters = [
      {
        getContigs: async () => [
          { refName: 'chr1', length: 100, hasData: null },
          { refName: 'chr2', length: 50, hasData: false },
        ],
      },
      {
        getContigs: async () => [
          { refName: 'chr1', length: 120, hasData: true },
          { refName: 'chr2', length: undefined, hasData: false },
        ],
      },
      { getRefNames: async () => ['chr1', 'chr3'] },
    ]
    const adapter = new MultiWiggleAdapter(
      configSchema.create({
        bigWigs: subadapters.map((_, i) => `https://x/${i}.bw`),
      }),
      jest.fn().mockImplementation(async (conf: { source: string }) => ({
        dataAdapter: { getFeatures, ...subadapters[Number(conf.source)] },
      })),
    )
    expect(await adapter.getContigs()).toEqual([
      { refName: 'chr1', length: 120, hasData: true },
      { refName: 'chr2', length: 50, hasData: false },
      { refName: 'chr3', length: undefined, hasData: null },
    ])
  })
})

describe('MultiWiggleAdapter.getAdapters with bigWigs config', () => {
  it('derives source names from URI filenames', async () => {
    const mockGetSubAdapter = jest
      .fn()
      .mockImplementation(async (conf: { source?: string }) => ({
        dataAdapter: { id: conf.source ?? 'mock', getFeatures },
      }))
    const adapter = new MultiWiggleAdapter(
      configSchema.create({
        bigWigs: [
          'https://example.com/path/sample.bw',
          'https://example.com/path/track.bigwig',
        ],
      }),
      mockGetSubAdapter,
    )
    const adapters = await adapter.getAdapters()
    expect(adapters[0]!.source).toBe('sample')
    expect(adapters[1]!.source).toBe('track')
  })

  it('does not strip the last char from filenames with no extension', async () => {
    const mockGetSubAdapter = jest
      .fn()
      .mockImplementation(async (conf: { source?: string }) => ({
        dataAdapter: { id: conf.source ?? 'mock', getFeatures },
      }))
    const adapter = new MultiWiggleAdapter(
      configSchema.create({ bigWigs: ['https://example.com/data/noext'] }),
      mockGetSubAdapter,
    )
    const adapters = await adapter.getAdapters()
    expect(adapters[0]!.source).toBe('noext')
  })

  it('disambiguates same-basename files in different directories (#5598)', async () => {
    const mockGetSubAdapter = jest
      .fn()
      .mockImplementation(async (conf: { source?: string }) => ({
        dataAdapter: { id: conf.source ?? 'mock', getFeatures },
      }))
    const adapter = new MultiWiggleAdapter(
      configSchema.create({
        bigWigs: [
          'https://example.com/cond1/sample.bw',
          'https://example.com/cond2/sample.bw',
        ],
      }),
      mockGetSubAdapter,
    )
    const adapters = await adapter.getAdapters()
    expect(adapters[0]!.source).toBe('cond1/sample')
    expect(adapters[1]!.source).toBe('cond2/sample')
  })

  it('labels Windows local paths by file and parent folder', async () => {
    const mockGetSubAdapter = jest
      .fn()
      .mockImplementation(async (conf: { source?: string }) => ({
        dataAdapter: { id: conf.source ?? 'mock', getFeatures },
      }))
    const local = (localPath: string) => ({
      type: 'BigWigAdapter',
      bigWigLocation: { localPath, locationType: 'LocalPathLocation' },
    })
    const adapter = new MultiWiggleAdapter(
      configSchema.create({
        subadapters: [
          local('C:\\cond1\\sample.bw'),
          local('C:\\cond2\\sample.bw'),
          local('C:\\cond2\\other.bw'),
        ],
      }),
      mockGetSubAdapter,
    )
    const adapters = await adapter.getAdapters()
    expect(adapters.map(a => a.source)).toEqual([
      'cond1/sample',
      'cond2/sample',
      'other',
    ])
  })

  it('falls back to a numeric suffix when paths do not disambiguate', async () => {
    const mockGetSubAdapter = jest
      .fn()
      .mockImplementation(async (conf: { source?: string }) => ({
        dataAdapter: { id: conf.source ?? 'mock', getFeatures },
      }))
    const adapter = new MultiWiggleAdapter(
      configSchema.create({
        subadapters: [
          {
            type: 'BigWigAdapter',
            source: 'dup',
            bigWigLocation: { uri: 'a' },
          },
          {
            type: 'BigWigAdapter',
            source: 'dup',
            bigWigLocation: { uri: 'b' },
          },
          {
            type: 'BigWigAdapter',
            source: 'dup',
            bigWigLocation: { uri: 'c' },
          },
        ],
      }),
      mockGetSubAdapter,
    )
    const adapters = await adapter.getAdapters()
    expect(adapters.map(a => a.source)).toEqual(['dup', 'dup (2)', 'dup (3)'])
  })

  it('handles filenames with multiple dots', async () => {
    const mockGetSubAdapter = jest
      .fn()
      .mockImplementation(async (conf: { source?: string }) => ({
        dataAdapter: { id: conf.source ?? 'mock', getFeatures },
      }))
    const adapter = new MultiWiggleAdapter(
      configSchema.create({
        bigWigs: ['https://example.com/data/sample.data.bw'],
      }),
      mockGetSubAdapter,
    )
    const adapters = await adapter.getAdapters()
    expect(adapters[0]!.source).toBe('sample.data')
  })

  it('disambiguates by the directory before the query, not inside it', async () => {
    const adapter = new MultiWiggleAdapter(
      configSchema.create({
        bigWigs: [
          'https://h/cond1/sample.bw?token=a/b',
          'https://h/cond2/sample.bw?token=a/b',
        ],
      }),
      jest.fn().mockResolvedValue({ dataAdapter: { id: 'mock', getFeatures } }),
    )
    const adapters = await adapter.getAdapters()
    expect(adapters.map(a => a.source)).toEqual([
      'cond1/sample',
      'cond2/sample',
    ])
  })

  it('names a dropped-file or file-handle member by its file', async () => {
    const adapter = new MultiWiggleAdapter(
      configSchema.create({
        subadapters: [
          {
            type: 'BigWigAdapter',
            bigWigLocation: {
              locationType: 'BlobLocation',
              blobId: 'b1',
              name: 'dropped.bw',
            },
          },
          {
            type: 'BigWigAdapter',
            bigWigLocation: {
              locationType: 'FileHandleLocation',
              handleId: 'h1',
              name: 'opened.bw',
            },
          },
        ],
      }),
      jest.fn().mockResolvedValue({
        dataAdapter: { id: 'adapter-hash', getFeatures },
      }),
    )
    const adapters = await adapter.getAdapters()
    expect(adapters.map(a => a.source)).toEqual(['dropped', 'opened'])
  })

  // The memo is what keeps every fetch, stats call and clustering run on a
  // track from rebuilding the subadapters; caching the rejection too meant one
  // failing subadapter permanently broke the track, with no way back short of
  // recreating it.
  it('does not cache a failed subadapter build', async () => {
    const mockGetSubAdapter = jest
      .fn()
      .mockRejectedValueOnce(new Error('adapter type not registered yet'))
      .mockImplementation(async (conf: { source?: string }) => ({
        dataAdapter: { id: conf.source ?? 'mock', getFeatures },
      }))
    const adapter = new MultiWiggleAdapter(
      configSchema.create({ bigWigs: ['https://example.com/path/sample.bw'] }),
      mockGetSubAdapter,
    )
    await expect(adapter.getAdapters()).rejects.toThrow(
      'adapter type not registered yet',
    )
    const adapters = await adapter.getAdapters()
    expect(adapters[0]!.source).toBe('sample')
  })

  it('refuses a member whose adapter serves no features, naming its type', async () => {
    const adapter = new MultiWiggleAdapter(
      configSchema.create({
        subadapters: [{ type: 'IndexedFastaAdapter', source: 'seq' }],
      }),
      jest.fn().mockResolvedValue({ dataAdapter: { id: 'seq' } }),
    )
    await expect(adapter.getAdapters()).rejects.toThrow(
      'Subtrack adapter IndexedFastaAdapter does not serve features',
    )
  })

  it('resolves relative bigWigs against the config location (#3562)', async () => {
    const snap = { type: 'MultiWiggleAdapter', bigWigs: ['data/sample.bw'] }
    const ingested = structuredClone(snap)
    addRelativeUris(
      ingested,
      new URL('https://example.com/jbrowse/config.json'),
    )
    const conf = configSchema.create(ingested)
    const mockGetSubAdapter = jest.fn().mockImplementation(async () => ({
      dataAdapter: stubDataAdapter,
    }))
    await new MultiWiggleAdapter(conf, mockGetSubAdapter).getAdapters()
    const [{ bigWigLocation }] = mockGetSubAdapter.mock.calls[0]!
    expect(resolveUriLocation(bigWigLocation).uri).toBe(
      'https://example.com/jbrowse/data/sample.bw',
    )
    expect(stripBaseUris(structuredClone(getSnapshot(conf)))).toEqual(snap)
  })
})

it("lists a subadapter's extra keys as row attributes and none of its slots", async () => {
  const adapter = new MultiWiggleAdapter(
    configSchema.create({
      subadapters: [
        {
          type: 'BigWigAdapter',
          name: 'Alpha',
          group: 'Islet',
          source: 'Alpha',
          bigWigLocation: { uri: 'https://x/alpha.bw' },
        },
      ],
    }),
    jest.fn().mockResolvedValue({ dataAdapter: stubDataAdapter }),
    {
      getAdapterType: () => ({ configSchema: bigWigConfigSchema }),
    } as unknown as PluginManager,
  )
  expect(await adapter.getSources([])).toEqual([
    { name: 'Alpha', source: 'Alpha', group: 'Islet' },
  ])
})

describe('MultiWiggleAdapter.getSources', () => {
  let adapter: MultiWiggleAdapter

  describe('with subadapters using URI locations', () => {
    beforeEach(() => {
      adapter = new MultiWiggleAdapter(
        configSchema.create({
          subadapters: [
            {
              type: 'BigWigAdapter',
              name: 'test-data-1',
              bigWigLocation: {
                uri: 'https://example.com/data/sample1.bw',
              },
            },
            {
              type: 'BigWigAdapter',
              name: 'test-data-2',
              bigWigLocation: {
                uri: 'https://example.com/data/sample2.bw',
              },
            },
          ],
        }),
      )

      // Mock getAdapters
      adapter.getAdapters = jest.fn().mockResolvedValue([
        {
          source: 'source-1',
          type: 'BigWigAdapter',
          bigWigLocation: {
            uri: 'https://example.com/data/sample1.bw',
          },
          dataAdapter: stubDataAdapter,
        },
        {
          source: 'source-2',
          type: 'BigWigAdapter',
          bigWigLocation: {
            uri: 'https://example.com/data/sample2.bw',
          },
          dataAdapter: stubDataAdapter,
        },
      ])
    })

    it('should return sources with name equal to source', async () => {
      const sources = await adapter.getSources([
        {
          refName: 'chr1',
          start: 0,
          end: 100000,
          assemblyName: 'hg38',
        },
      ])

      expect(sources).toHaveLength(2)
      expect(sources[0]!).toMatchObject({
        name: 'source-1',
        source: 'source-1',
      })
      expect(sources[1]!).toMatchObject({
        name: 'source-2',
        source: 'source-2',
      })
    })
  })

  describe('with subadapters using localPath', () => {
    beforeEach(() => {
      adapter = new MultiWiggleAdapter(
        configSchema.create({
          subadapters: [
            {
              type: 'BigWigAdapter',
              bigWigLocation: {
                localPath: '/home/user/data/file1.bw',
              },
            },
          ],
        }),
      )

      adapter.getAdapters = jest.fn().mockResolvedValue([
        {
          source: 'file1-source',
          type: 'BigWigAdapter',
          bigWigLocation: {
            localPath: '/home/user/data/file1.bw',
          },
          dataAdapter: stubDataAdapter,
        },
      ])
    })

    it('should return name equal to source', async () => {
      const sources = await adapter.getSources([])

      expect(sources[0]!).toMatchObject({
        name: 'file1-source',
        source: 'file1-source',
      })
    })
  })

  describe('with subadapters using blob', () => {
    beforeEach(() => {
      const blobLocation = {
        locationType: 'BlobLocation',
        blobId: 'b1',
        name: 'sample-blob.bw',
      }

      adapter = new MultiWiggleAdapter(
        configSchema.create({
          subadapters: [
            {
              type: 'BigWigAdapter',
              bigWigLocation: blobLocation,
            },
          ],
        }),
      )

      adapter.getAdapters = jest.fn().mockResolvedValue([
        {
          source: 'blob-source',
          type: 'BigWigAdapter',
          bigWigLocation: blobLocation,
          dataAdapter: stubDataAdapter,
        },
      ])
    })

    it('should return name equal to source', async () => {
      const sources = await adapter.getSources([])

      expect(sources[0]!).toMatchObject({
        name: 'blob-source',
        source: 'blob-source',
      })
    })
  })

  describe('with fallback to name property', () => {
    beforeEach(() => {
      adapter = new MultiWiggleAdapter(
        configSchema.create({
          subadapters: [
            {
              type: 'BigWigAdapter',
              name: 'provided-name',
              bigWigLocation: {
                uri: 'https://example.com/data/sample.bw',
              },
            },
          ],
        }),
      )

      adapter.getAdapters = jest.fn().mockResolvedValue([
        {
          source: 'auto-source',
          name: 'provided-name',
          type: 'BigWigAdapter',
          bigWigLocation: {
            uri: 'https://example.com/data/sample.bw',
          },
          dataAdapter: stubDataAdapter,
        },
      ])
    })

    it('should return name equal to source', async () => {
      const sources = await adapter.getSources([])

      expect(sources[0]!).toMatchObject({
        name: 'auto-source',
        source: 'auto-source',
      })
    })
  })

  describe('with fallback to source property', () => {
    beforeEach(() => {
      adapter = new MultiWiggleAdapter(
        configSchema.create({
          subadapters: [],
        }),
      )

      adapter.getAdapters = jest.fn().mockResolvedValue([
        {
          source: 'fallback-source',
          type: 'OtherAdapter',
          dataAdapter: stubDataAdapter,
        },
      ])
    })

    it('should use source when name and filename extraction fail', async () => {
      const sources = await adapter.getSources([])

      expect(sources[0]!).toMatchObject({
        name: 'fallback-source',
        source: 'fallback-source',
      })
    })
  })

  describe('with empty array', () => {
    beforeEach(() => {
      adapter = new MultiWiggleAdapter(configSchema.create({}))

      adapter.getAdapters = jest.fn().mockResolvedValue([])
    })

    it('should return empty array when no adapters', async () => {
      const sources = await adapter.getSources([])

      expect(sources).toEqual([])
    })
  })

  describe('with additional properties', () => {
    beforeEach(() => {
      adapter = new MultiWiggleAdapter(
        configSchema.create({
          subadapters: [
            {
              type: 'BigWigAdapter',
              bigWigLocation: {
                uri: 'https://example.com/data/test.bw',
              },
              customProp: 'custom-value',
              anotherProp: 42,
            },
          ],
        }),
      )

      adapter.getAdapters = jest.fn().mockResolvedValue([
        {
          source: 'test-source',
          type: 'BigWigAdapter',
          bigWigLocation: {
            uri: 'https://example.com/data/test.bw',
          },
          customProp: 'custom-value',
          anotherProp: 42,
          dataAdapter: stubDataAdapter,
        },
      ])
    })

    it('should preserve custom properties in returned sources', async () => {
      const sources = await adapter.getSources([])

      expect(sources[0]!).toMatchObject({
        name: 'test-source',
        source: 'test-source',
        customProp: 'custom-value',
        anotherProp: 42,
      })
    })

    it('should exclude dataAdapter from returned sources', async () => {
      const sources = await adapter.getSources([])

      expect(sources[0]!).not.toHaveProperty('dataAdapter')
    })
  })

  describe('with complex URIs', () => {
    beforeEach(() => {
      adapter = new MultiWiggleAdapter(configSchema.create({}))

      adapter.getAdapters = jest.fn().mockResolvedValue([
        {
          source: 'test1',
          type: 'BigWigAdapter',
          bigWigLocation: {
            uri: 'https://example.com/path/to/deep/nested/sample.bw',
          },
          dataAdapter: stubDataAdapter,
        },
        {
          source: 'test2',
          type: 'BigWigAdapter',
          bigWigLocation: {
            uri: 'file:///local/path/file.with.dots.bw',
          },
          dataAdapter: stubDataAdapter,
        },
        {
          source: 'test3',
          type: 'BigWigAdapter',
          bigWigLocation: {
            uri: 'https://s3.amazonaws.com/bucket/key/data.no-extension',
          },
          dataAdapter: stubDataAdapter,
        },
      ])
    })

    it('should return name equal to source', async () => {
      const sources = await adapter.getSources([])

      expect(sources[0]!).toMatchObject({
        name: 'test1',
        source: 'test1',
      })
      expect(sources[1]!).toMatchObject({
        name: 'test2',
        source: 'test2',
      })
      expect(sources[2]!).toMatchObject({
        name: 'test3',
        source: 'test3',
      })
    })
  })

  describe('regions parameter handling', () => {
    beforeEach(() => {
      adapter = new MultiWiggleAdapter(configSchema.create({}))

      adapter.getAdapters = jest.fn().mockResolvedValue([
        {
          source: 'test-source',
          type: 'BigWigAdapter',
          bigWigLocation: {
            uri: 'https://example.com/data/test.bw',
          },
          dataAdapter: stubDataAdapter,
        },
      ])
    })

    it('should ignore regions parameter and return same sources', async () => {
      const regions1 = [
        { refName: 'chr1', start: 0, end: 1000, assemblyName: 'hg38' },
      ]
      const regions2 = [
        { refName: 'chr2', start: 5000, end: 10000, assemblyName: 'hg38' },
      ]

      const sources1 = await adapter.getSources(regions1)
      const sources2 = await adapter.getSources(regions2)

      expect(sources1).toEqual(sources2)
    })
  })
})

describe('MultiWiggleAdapter.listRowSources', () => {
  it('lists each subtrack as a source row with its own label and color', async () => {
    const adapter = new MultiWiggleAdapter(configSchema.create({}))
    adapter.getAdapters = jest.fn().mockResolvedValue([
      { source: 'k1', color: '#f00', group: 'g', dataAdapter: stubDataAdapter },
      {
        source: 'k2',
        label: 'Knockdown 2',
        color: '',
        dataAdapter: stubDataAdapter,
      },
      { source: 'k3', label: 3, dataAdapter: stubDataAdapter },
    ])
    expect(await adapter.listRowSources()).toEqual({
      field: 'source',
      sources: [
        { name: 'k1', color: '#f00', attributes: { group: 'g' } },
        { name: 'k2', label: 'Knockdown 2' },
        { name: 'k3' },
      ],
    })
  })
})

describe('MultiWiggleAdapter.listRowSources attribute values', () => {
  it('lists a numeric or boolean attribute as the text a row display reads from getSources', async () => {
    const adapter = new MultiWiggleAdapter(configSchema.create({}))
    adapter.getAdapters = jest.fn().mockResolvedValue([
      {
        source: 'k1',
        group: 1,
        replicate: 0,
        control: true,
        nested: { a: 1 },
        dataAdapter: stubDataAdapter,
      },
    ])
    const { sources } = await adapter.listRowSources()
    expect(sources[0]?.attributes).toEqual({
      group: '1',
      replicate: '0',
      control: 'true',
    })
  })
})

describe('MultiWiggleAdapter.getMultiSourceFeatureArraysMulti', () => {
  const region = { refName: 'chr1', start: 0, end: 100, assemblyName: 'hg38' }
  const region2 = {
    refName: 'chr1',
    start: 500,
    end: 600,
    assemblyName: 'hg38',
  }

  function makeRaw(score: number) {
    return {
      starts: new Uint32Array([10]),
      ends: new Uint32Array([20]),
      scores: new Float32Array([score]),
      count: 1,
    }
  }

  function makeAdapter(inner: Record<string, unknown>, sources = ['a', 'b']) {
    const mockGetSubAdapter = jest.fn().mockImplementation(
      async (conf: { source?: string }) =>
        ({
          dataAdapter: { id: conf.source ?? 'mock', getFeatures, ...inner },
        }) as any,
    )
    return new MultiWiggleAdapter(
      configSchema.create({
        subadapters: sources.map(source => ({
          type: 'BigWigAdapter',
          source,
          bigWigLocation: { uri: `${source}.bw` },
        })),
      }),
      mockGetSubAdapter,
    )
  }

  // The point of the batch: a subadapter that can serve every region in one
  // pass (BigWig coalesces adjacent on-disk blocks across region boundaries)
  // gets called ONCE with all of them, not once per region.
  it('hands a subadapter serving arrays all the regions in one call', async () => {
    const multi = jest.fn().mockResolvedValue([makeRaw(1), makeRaw(2)])
    const adapter = makeAdapter({ getFeatureArrays: multi }, ['a'])
    const result = await adapter.getMultiSourceFeatureArraysMulti(
      [region, region2],
      { bpPerPx: 1, resolution: 1 },
    )
    expect(multi).toHaveBeenCalledTimes(1)
    expect(multi.mock.calls[0]![0]).toEqual([region, region2])
    expect(result).toHaveLength(1)
    expect(result[0]!.source).toBe('a')
    expect(result[0]!.raws.map(r => r.scores[0])).toEqual([1, 2])
  })

  it('falls back to getFeaturesArray+featuresToRaw where a subadapter serves no arrays', async () => {
    const getFeaturesArray = jest
      .fn()
      .mockResolvedValue([
        { get: (k: string) => ({ start: 5, end: 15, score: 7 })[k] },
      ])
    const adapter = makeAdapter({ getFeaturesArray }, ['slow'])
    const result = await adapter.getMultiSourceFeatureArraysMulti([region], {
      bpPerPx: 1,
      resolution: 1,
    })
    expect(getFeaturesArray).toHaveBeenCalledTimes(1)
    expect(result[0]!.source).toBe('slow')
    expect(result[0]!.raws[0]!.scores[0]).toBe(7)
  })

  it('filters inner adapters by opts.sources', async () => {
    const fastA = jest.fn().mockResolvedValue([makeRaw(1)])
    const fastB = jest.fn().mockResolvedValue([makeRaw(2)])
    const mockGetSubAdapter = jest.fn().mockImplementation(
      async (conf: { source?: string }) =>
        ({
          dataAdapter: {
            id: conf.source,
            getFeatures,
            getFeatureArrays: conf.source === 'a' ? fastA : fastB,
          },
        }) as any,
    )
    const adapter = new MultiWiggleAdapter(
      configSchema.create({
        subadapters: [
          {
            type: 'BigWigAdapter',
            source: 'a',
            bigWigLocation: { uri: 'a.bw' },
          },
          {
            type: 'BigWigAdapter',
            source: 'b',
            bigWigLocation: { uri: 'b.bw' },
          },
        ],
      }),
      mockGetSubAdapter,
    )
    const result = await adapter.getMultiSourceFeatureArraysMulti([region], {
      bpPerPx: 1,
      resolution: 1,
      sources: [{ name: 'b' }],
    })
    expect(fastA).not.toHaveBeenCalled()
    expect(fastB).toHaveBeenCalledTimes(1)
    expect(result.map(r => r.source)).toEqual(['b'])
  })

  // 40 bigwigs downloading at once share one status field: unslotted, the last
  // writer won and the first file to finish blanked the label while the rest
  // were still going, so a multiwiggle showed no determinate progress at all.
  it('gives each subtrack its own status slot so progress aggregates', async () => {
    const slots: StatusCallback[] = []
    const fast = jest
      .fn()
      .mockImplementation(
        (_regions: unknown, opts: { statusCallback?: StatusCallback }) => {
          slots.push(opts.statusCallback!)
          return Promise.resolve([makeRaw(1)])
        },
      )
    const adapter = makeAdapter({ getFeatureArrays: fast }, ['a', 'b'])

    const seen: unknown[] = []
    await adapter.getMultiSourceFeatureArraysMulti([region], {
      bpPerPx: 1,
      resolution: 1,
      statusCallback: s => {
        seen.push(s)
      },
    })

    expect(slots).toHaveLength(2)
    expect(slots[0]).not.toBe(slots[1])

    seen.length = 0
    slots[0]!({ message: 'Downloading wiggle data', current: 5, total: 50 })
    slots[1]!({ message: 'Downloading wiggle data', current: 20, total: 40 })
    expect(seen.at(-1)).toEqual({
      message: 'Downloading wiggle data',
      current: 25,
      total: 90,
    })
  })

  it('returns raw arrays unchanged — bicolor split happens at the executor', async () => {
    const fast = jest.fn().mockResolvedValue([
      {
        starts: new Uint32Array([0, 10]),
        ends: new Uint32Array([5, 15]),
        scores: new Float32Array([3, -2]),
        count: 2,
      },
    ])
    const adapter = makeAdapter({ getFeatureArrays: fast }, ['a'])
    const result = await adapter.getMultiSourceFeatureArraysMulti([region], {
      bpPerPx: 1,
      resolution: 1,
    })
    expect(result[0]!.raws[0]!.count).toBe(2)
    expect(Array.from(result[0]!.raws[0]!.scores)).toEqual([3, -2])
  })
})

// The score-matrix clustering groups on feature.get('source') while keying its
// rows off the disambiguated names, so a subtrack whose features carry another
// name comes back empty (#5598 follow-up).
describe('MultiWiggleAdapter.getFeatures source stamping', () => {
  const region = {
    refName: 'chr1',
    start: 0,
    end: 100,
    assemblyName: 'hg38',
  }

  function collect(adapter: MultiWiggleAdapter) {
    return new Promise<Feature[]>((resolve, reject) => {
      const out: Feature[] = []
      adapter.getFeatures(region).subscribe({
        next: f => out.push(f),
        error: reject,
        complete: () => {
          resolve(out)
        },
      })
    })
  }

  function feature(source: unknown) {
    return new SimpleFeature({
      uniqueId: 'f1',
      refName: 'chr1',
      start: 0,
      end: 10,
      score: 1,
      source,
    })
  }

  // Each feature names the source its config carried, as a BigWig's does.
  function makeAdapter(
    subadapters: Record<string, unknown>[],
    pluginManager?: PluginManager,
  ) {
    const getSubAdapter = jest
      .fn()
      .mockImplementation(async (conf: { source?: string }) => ({
        dataAdapter: {
          id: 'adp-7',
          getFeatures: () => of(feature(conf.source)),
        },
      }))
    const adapter = new MultiWiggleAdapter(
      configSchema.create({ subadapters }),
      getSubAdapter,
      pluginManager,
    )
    return { adapter, getSubAdapter }
  }

  // both files are `sample.bw`, which disambiguateSources grows to
  // cond1/sample and cond2/sample
  const sameBasename = ['cond1', 'cond2'].map(dir => ({
    type: 'BigWigAdapter',
    bigWigLocation: { uri: `https://example.com/${dir}/sample.bw` },
  }))

  it('builds each subadapter under its disambiguated name and keeps its features', async () => {
    const { adapter, getSubAdapter } = makeAdapter(sameBasename)
    const feats = await collect(adapter)
    expect(
      getSubAdapter.mock.calls.map(
        ([conf]: [{ source: string }]) => conf.source,
      ),
    ).toEqual(['cond1/sample', 'cond2/sample'])
    expect(feats.map(f => f.get('source'))).toEqual([
      'cond1/sample',
      'cond2/sample',
    ])
    expect(feats.map(f => f.id())).toEqual(['f1', 'f1'])
  })

  it('restamps a subadapter whose schema drops the name', async () => {
    const noSourceSlot = ConfigurationSchema(
      'NoSourceAdapter',
      { bigWigLocation: { type: 'fileLocation', defaultValue: { uri: '' } } },
      { explicitlyTyped: true },
    )
    const { adapter } = makeAdapter(sameBasename, {
      getAdapterType: () => ({ configSchema: noSourceSlot }),
    } as unknown as PluginManager)
    const feats = await collect(adapter)
    expect(feats.map(f => f.get('source'))).toEqual([
      'cond1/sample',
      'cond2/sample',
    ])
    expect(new Set(feats.map(f => f.id())).size).toBe(2)
  })

  it('restamps a member its adapter id names, built once', async () => {
    const { adapter, getSubAdapter } = makeAdapter([{ type: 'NoPathAdapter' }])
    const feats = await collect(adapter)
    expect(getSubAdapter).toHaveBeenCalledTimes(1)
    expect(feats.map(f => f.get('source'))).toEqual(['adp-7'])
    expect(feats.map(f => f.id())).toEqual(['adp-7-f1'])
  })
})

// A multiwiggle is routinely pointed at hundreds of files. The fan-out is
// bounded because each in-flight subtrack fetch holds its downloaded block
// group, its wasm decompression output and its parsed arrays until it resolves
// — so unbounded, peak memory tracks the subtrack count rather than the machine
// (see SUBTRACK_FETCH_CONCURRENCY).
describe('MultiWiggleAdapter.getMultiSourceFeatureArraysMulti concurrency', () => {
  const REGIONS = [{ refName: 'chr1', start: 0, end: 100, assemblyName: 'a' }]

  function makeGatedAdapter(count: number) {
    let inFlight = 0
    let peak = 0
    const releases: (() => void)[] = []
    const started: string[] = []

    const mockGetSubAdapter = jest
      .fn()
      .mockImplementation(async (conf: { source?: string }) => ({
        dataAdapter: {
          getFeatures,
          getFeatureArrays: async () => {
            started.push(conf.source!)
            inFlight++
            peak = Math.max(peak, inFlight)
            await new Promise<void>(res => {
              releases.push(res)
            })
            inFlight--
            return [
              {
                starts: new Uint32Array(1),
                ends: new Uint32Array(1),
                scores: new Float32Array(1),
                count: 1,
              },
            ]
          },
        },
      }))

    const adapter = new MultiWiggleAdapter(
      configSchema.create({
        bigWigs: Array.from(
          { length: count },
          (_, i) => `https://example.com/s${i}.bw`,
        ),
      }),
      mockGetSubAdapter,
    )
    return { adapter, releases, started, peak: () => peak }
  }

  it('caps in-flight subtrack fetches and still returns every source in order', async () => {
    const count = 25
    const { adapter, releases, started, peak } = makeGatedAdapter(count)

    const p = adapter.getMultiSourceFeatureArraysMulti(REGIONS, {})

    // Drain by ticks rather than by draining `releases` to empty: the pool only
    // refills a slot after the task holding it resolves, so the queue is
    // legitimately empty between ticks and "empty" is not "finished". One tick
    // clears a whole poolful, so `count` of them is far more than enough, and
    // the spare ones are no-ops.
    for (let tick = 0; tick < count; tick++) {
      for (const release of releases.splice(0)) {
        release()
      }
      await new Promise(res => setTimeout(res, 0))
    }
    const out = await p

    expect(out).toHaveLength(count)
    expect(out.map(o => o.source)).toEqual(
      Array.from({ length: count }, (_, i) => `s${i}`),
    )
    expect(started).toHaveLength(count)
    // the bound itself
    expect(peak()).toBeLessThanOrEqual(10)
    // and it really did run them concurrently rather than one at a time
    expect(peak()).toBeGreaterThan(1)
  })
})

// A click re-runs the fetch and indexes the list by the position the first
// fetch gave the instance, so two fetches of one region must list the features
// in one order however the files' latencies fall.
describe('MultiWiggleAdapter.getFeaturesArray order', () => {
  it('lists the subtracks in their declared order, cold or warm', async () => {
    const fetches = new Map<string, number>()
    const latencyMs = (source: string, fetch: number) =>
      source === 'slow' ? (fetch === 0 ? 30 : 0) : 10
    const adapter = new MultiWiggleAdapter(
      configSchema.create({
        bigWigs: ['https://example.com/slow.bw', 'https://example.com/fast.bw'],
      }),
      jest.fn().mockImplementation(async (conf: { source: string }) => ({
        dataAdapter: {
          id: conf.source,
          getFeatures: () =>
            ObservableCreate<Feature>(async observer => {
              const fetch = fetches.get(conf.source) ?? 0
              fetches.set(conf.source, fetch + 1)
              await new Promise(res =>
                setTimeout(res, latencyMs(conf.source, fetch)),
              )
              observer.next(
                new SimpleFeature({
                  uniqueId: conf.source,
                  refName: 'chr1',
                  start: 0,
                  end: 10,
                  score: 1,
                  source: conf.source,
                }),
              )
              observer.complete()
            }),
        },
      })),
    )
    const region = { refName: 'chr1', start: 0, end: 100, assemblyName: 'a' }
    const cold = await adapter.getFeaturesArray(region)
    const warm = await adapter.getFeaturesArray(region)
    expect(warm.map(f => f.id())).toEqual(cold.map(f => f.id()))
    expect(cold.map(f => f.id())).toEqual(['slow', 'fast'])
  })
})

describe('MultiWiggleAdapter.getFeaturesArray fan-out', () => {
  const region = { refName: 'chr1', start: 0, end: 100, assemblyName: 'a' }

  function adapterOver(count: number, read: (source: string) => Promise<void>) {
    return new MultiWiggleAdapter(
      configSchema.create({
        bigWigs: Array.from({ length: count }, (_, i) => `https://x/s${i}.bw`),
      }),
      jest.fn().mockImplementation(async (conf: { source: string }) => ({
        dataAdapter: {
          getFeatures: () =>
            ObservableCreate<Feature>(async observer => {
              await read(conf.source)
              observer.complete()
            }),
        },
      })),
    )
  }

  it('reads no more subtracks at once than the render fetch does', async () => {
    let inFlight = 0
    let peak = 0
    await adapterOver(25, async () => {
      inFlight++
      peak = Math.max(peak, inFlight)
      await new Promise(res => setTimeout(res, 0))
      inFlight--
    }).getFeaturesArray(region)
    expect(peak).toBe(10)
  })

  it('names the subtrack whose read failed', async () => {
    await expect(
      adapterOver(3, async source => {
        if (source === 's1') {
          throw new Error('not a BigWig/BigBed file')
        }
      }).getFeaturesArray(region),
    ).rejects.toThrow('Subtrack "s1": Error: not a BigWig/BigBed file')
  })
})

describe('MultiWiggleAdapter with samplesTsvLocation', () => {
  function adapterWithTsv() {
    const getFeatureArrays = jest.fn().mockResolvedValue([
      {
        starts: new Uint32Array(0),
        ends: new Uint32Array(0),
        scores: new Float32Array(0),
        count: 0,
      },
    ])
    const adapter = new MultiWiggleAdapter(
      configSchema.create({
        bigWigs: ['https://x/a.bw', 'https://x/b.bw', 'https://x/c.bw'],
        samplesTsvLocation: {
          localPath: require.resolve('./test_data/samples.tsv'),
          locationType: 'LocalPathLocation',
        },
      }),
      jest.fn().mockImplementation(async (conf: { source: string }) => ({
        dataAdapter: { id: conf.source, getFeatures, getFeatureArrays },
      })),
      {
        getAdapterType: () => ({ configSchema: bigWigConfigSchema }),
      } as unknown as PluginManager,
    )
    return { adapter, getFeatureArrays }
  }

  it('narrows the subtracks to the table, in its order, carrying its columns', async () => {
    const { adapter } = adapterWithTsv()
    const { sources, warnings } = await adapter.getSourcesAndWarnings()
    expect(sources).toEqual([
      { name: 'c', source: 'c', tissue: 'liver', color: '#f00' },
      { name: 'a', source: 'a', tissue: 'brain', color: '#00f' },
    ])
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('1 of the 3 samples in the subtrack list')
  })

  it('lists the rows in the table order with its colors, columns and warnings', async () => {
    const { adapter } = adapterWithTsv()
    expect(await adapter.listRowSources()).toEqual({
      field: 'source',
      sources: [
        { name: 'c', color: '#f00', attributes: { tissue: 'liver' } },
        { name: 'a', color: '#00f', attributes: { tissue: 'brain' } },
      ],
      warnings: [expect.stringContaining('1 of the 3 samples')],
    })
  })

  it('fetches only the listed subtracks when the caller names none', async () => {
    const { adapter, getFeatureArrays } = adapterWithTsv()
    const result = await adapter.getMultiSourceFeatureArraysMulti(
      [{ refName: 'chr1', start: 0, end: 100, assemblyName: 'hg38' }],
      { bpPerPx: 1, resolution: 1 },
    )
    expect(result.map(r => r.source)).toEqual(['a', 'c'])
    expect(getFeatureArrays).toHaveBeenCalledTimes(2)
  })

  it('reports the table download to the fetch that triggers it', async () => {
    const { adapter } = adapterWithTsv()
    const statuses: unknown[] = []
    await adapter.getMultiSourceFeatureArraysMulti(
      [{ refName: 'chr1', start: 0, end: 100, assemblyName: 'hg38' }],
      {
        bpPerPx: 1,
        resolution: 1,
        statusCallback: status => statuses.push(status),
      },
    )
    expect(JSON.stringify(statuses)).toContain('Downloading sample metadata')
  })

  it("fills a subtrack's fields where its cells do, and never renames it", async () => {
    const adapter = new MultiWiggleAdapter(
      configSchema.create({
        samplesTsvLocation: {
          localPath: require.resolve('./test_data/samples-sparse.tsv'),
          locationType: 'LocalPathLocation',
        },
      }),
    )
    adapter.getAdapters = jest.fn().mockResolvedValue([
      {
        source: 'k1',
        color: '#f00',
        group: 'g1',
        dataAdapter: stubDataAdapter,
      },
      {
        source: 'k2',
        color: '#00f',
        group: 'g2',
        dataAdapter: stubDataAdapter,
      },
    ])
    expect((await adapter.getSourcesAndWarnings()).sources).toEqual([
      { name: 'k1', source: 'k1', color: '#f00', group: 'liver' },
      { name: 'k2', source: 'k2', color: '#0f0', group: 'g2' },
    ])
  })

  it('stops waiting on the table when the fetch is aborted', async () => {
    const { adapter, getFeatureArrays } = adapterWithTsv()
    const controller = new AbortController()
    controller.abort()
    await expect(
      adapter.getMultiSourceFeatureArraysMulti(
        [{ refName: 'chr1', start: 0, end: 100, assemblyName: 'hg38' }],
        { bpPerPx: 1, resolution: 1, signal: controller.signal },
      ),
    ).rejects.toThrow()
    expect(getFeatureArrays).not.toHaveBeenCalled()
  })
})

test("a subadapter's row metadata stays off the config its adapter is created from", async () => {
  const getSubAdapter = jest
    .fn()
    .mockResolvedValue({ dataAdapter: { getFeatures } })
  const adapter = new MultiWiggleAdapter(
    configSchema.create({
      subadapters: [
        {
          type: 'BigWigAdapter',
          uri: 'https://x/a.bw',
          name: 'Alpha',
          group: 'Islet',
          color: '#e6194b',
        },
      ],
    }),
    getSubAdapter,
    {
      getAdapterType: () => ({ configSchema: bigWigConfigSchema }),
    } as unknown as PluginManager,
  )
  const sources = await adapter.getSources([])
  expect(sources).toEqual([
    expect.objectContaining({
      name: 'Alpha',
      group: 'Islet',
      color: '#e6194b',
    }),
  ])
  expect(sources[0]).not.toHaveProperty('stamped')
  expect(getSubAdapter).toHaveBeenCalledWith({
    type: 'BigWigAdapter',
    source: 'Alpha',
    bigWigLocation: { uri: 'https://x/a.bw', baseUri: undefined },
  })
})

test('a member written by the uri shorthand lists no location as a row attribute', async () => {
  const adapter = new MultiWiggleAdapter(
    configSchema.create({
      subadapters: [
        {
          type: 'BigWigAdapter',
          uri: 'a.bw',
          baseUri: 'https://x/',
          group: 'Islet',
        },
        { type: 'BigWigAdapter', uri: 'https://x/b.bw' },
      ],
    }),
    jest.fn().mockResolvedValue({ dataAdapter: { getFeatures } }),
    {
      getAdapterType: () => ({ configSchema: bigWigConfigSchema }),
    } as unknown as PluginManager,
  )
  expect(await adapter.getSources([])).toEqual([
    { name: 'a', source: 'a', group: 'Islet' },
    { name: 'b', source: 'b' },
  ])
})
