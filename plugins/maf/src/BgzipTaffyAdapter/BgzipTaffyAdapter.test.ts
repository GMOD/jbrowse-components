import { queryBlockSpan } from '@gmod/taffy'
import { isAbortException } from '@jbrowse/core/util/aborting'
import * as io from '@jbrowse/core/util/io'
import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import { readUnderAbort } from '../util/parsedBlocks.fixture.ts'
import BgzipTaffyAdapter from './BgzipTaffyAdapter.ts'
import configSchema from './configSchema.ts'

describe('BgzipTaffyAdapter integration tests', () => {
  test('adapter can fetch features from celegans chrI.taf.gz', async () => {
    const adapter = new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
        treeLocation: {
          localPath: require.resolve('../../test_data/celegans/ce10.7way.nh'),
          locationType: 'LocalPathLocation',
        },
      }),
    )

    const features = adapter.getFeatures({
      assemblyName: 'ce10',
      refName: 'chrI',
      start: 3700,
      end: 4000,
    })

    const featuresArray = await firstValueFrom(features.pipe(toArray()))
    expect(featuresArray.length).toBeGreaterThan(0)

    const first = featuresArray[0]!
    expect(first.get('refName')).toBe('chrI')
    expect(first.get('start')).toBeGreaterThanOrEqual(0)
    expect(first.get('end')).toBeGreaterThan(first.get('start'))
    expect(first.get('alignments')).toBeDefined()
  })

  // Every read has to go through the plugin manager, which is what finds the
  // internet account a login-gated file needs.
  test('every file it reads is opened through the plugin manager', async () => {
    const pluginManager = {} as ConstructorParameters<
      typeof BgzipTaffyAdapter
    >[2]
    const open = jest.spyOn(io, 'openLocation')
    const adapter = new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
        treeLocation: {
          localPath: require.resolve('../../test_data/celegans/ce10.7way.nh'),
          locationType: 'LocalPathLocation',
        },
      }),
      undefined,
      pluginManager,
    )
    await adapter.getSamples()
    await firstValueFrom(
      adapter
        .getFeatures({
          assemblyName: 'ce10',
          refName: 'chrI',
          start: 3700,
          end: 4000,
        })
        .pipe(toArray()),
    )
    expect(open).toHaveBeenCalledTimes(3)
    expect(open.mock.calls.filter(c => c[1] !== pluginManager)).toEqual([])
    open.mockRestore()
  })

  test('adapter returns correct ref names', async () => {
    const adapter = new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
      }),
    )

    const refNames = await adapter.getRefNames()
    expect(refNames).toContain('chrI')
  })

  test('adapter can fetch samples with newick tree', async () => {
    const adapter = new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
        treeLocation: {
          localPath: require.resolve('../../test_data/celegans/ce10.7way.nh'),
          locationType: 'LocalPathLocation',
        },
      }),
    )

    const result = await adapter.getSamples()

    expect(result.treeNewick).toBeDefined()
  })

  test('adapter can fetch features from a larger region', async () => {
    const adapter = new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
      }),
    )

    const features = adapter.getFeatures({
      assemblyName: 'ce10',
      refName: 'chrI',
      start: 3700,
      end: 50000,
    })

    const featuresArray = await firstValueFrom(features.pipe(toArray()))
    expect(featuresArray.length).toBeGreaterThan(0)

    for (const feat of featuresArray) {
      expect(feat.get('alignments')).toBeDefined()
      expect(feat.get('seq')).toBeDefined()
      expect(feat.get('start')).toBeLessThan(feat.get('end'))
    }
  })

  test('adapter fetches the chromosome tail past the last index entry', async () => {
    // chrI's last .tai entry is at start ~15,053,438; a query starting after
    // it and running past the chromosome end exercises the read past the last index entry
    // (read to the end of the file).
    const adapter = new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
      }),
    )

    const features = adapter.getFeatures({
      assemblyName: 'ce10',
      refName: 'chrI',
      start: 15_053_500,
      end: 15_200_000,
    })

    const featuresArray = await firstValueFrom(features.pipe(toArray()))
    expect(featuresArray.length).toBeGreaterThan(0)
    // Features land in the queried tail, not stale earlier blocks.
    expect(Math.max(...featuresArray.map(f => f.get('end')))).toBeGreaterThan(
      15_053_500,
    )
  })

  // The estimate feeds the fetch gate, so it has to track the size of the read
  // `getFeatures` would issue — both now derive it from one `queryBlockSpan`.
  test('getRegionByteSize grows with the region and is 0 off-index', async () => {
    const adapter = new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
      }),
    )
    const region = (start: number, end: number) => ({
      assemblyName: 'ce10',
      refName: 'chrI',
      start,
      end,
    })

    const narrow = await adapter.getRegionByteSize([region(3700, 50_000)])
    const wide = await adapter.getRegionByteSize([region(3700, 500_000)])
    expect(narrow).toBeGreaterThan(0)
    expect(wide).toBeGreaterThan(narrow)

    // Several regions accumulate rather than reporting only the last.
    const both = await adapter.getRegionByteSize([
      region(3700, 50_000),
      region(200_000, 300_000),
    ])
    expect(both).toBeGreaterThan(narrow)

    expect(
      await adapter.getRegionByteSize([
        { assemblyName: 'ce10', refName: 'chrNope', start: 0, end: 1000 },
      ]),
    ).toBe(0)

    // Only an unknown chromosome costs nothing. A query landing inside one
    // sparse bracket resolves to a zero-width block span — but the read is
    // still a whole bgzf block, and reporting the span alone had the gate treat
    // it as free. One running past the last entry reads to the end of the file,
    // which costs at least the way to that entry and its block.
    expect(await adapter.getRegionByteSize([region(3700, 4000)])).toBe(65536)
    expect(
      await adapter.getRegionByteSize([region(15_000_000, 15_100_000)]),
    ).toBe(112_063)
  })

  test('adapter returns empty array for region with no data', async () => {
    const adapter = new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
      }),
    )

    const features = adapter.getFeatures({
      assemblyName: 'ce10',
      refName: 'nonexistent',
      start: 0,
      end: 1000,
    })

    const featuresArray = await firstValueFrom(features.pipe(toArray()))
    expect(featuresArray.length).toBe(0)
  })

  test('adapter handles single-entry index files (evolverMammals)', async () => {
    const adapter = new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/evolverMammals.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/evolverMammals.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
      }),
    )

    const refNames = await adapter.getRefNames()
    expect(refNames).toContain('Anc0refChr0')

    const features = adapter.getFeatures({
      assemblyName: 'Anc0',
      refName: 'Anc0refChr0',
      start: 0,
      end: 100,
    })

    const featuresArray = await firstValueFrom(features.pipe(toArray()))
    expect(featuresArray.length).toBeGreaterThan(0)

    const first = featuresArray[0]!
    expect(first.get('alignments')).toBeDefined()
    expect(first.get('seq')).toBeDefined()
  })

  test('feature alignments contain expected organism data', async () => {
    const adapter = new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
      }),
    )

    const features = adapter.getFeatures({
      assemblyName: 'ce10',
      refName: 'chrI',
      start: 3700,
      end: 4000,
    })

    const featuresArray = await firstValueFrom(features.pipe(toArray()))
    expect(featuresArray.length).toBeGreaterThan(0)

    const first = featuresArray[0]!
    const alignments = first.get('alignments') as Record<string, unknown>

    expect(alignments).toBeDefined()
    expect(typeof alignments).toBe('object')

    const organismNames = Object.keys(alignments)
    expect(organismNames.length).toBeGreaterThan(0)

    const firstOrganism = alignments[organismNames[0]!]
    expect(firstOrganism).toHaveProperty('srcRefName')
    expect(firstOrganism).toHaveProperty('srcStart')
    expect(firstOrganism).toHaveProperty('seq')
  })
})

// Every other MAF adapter passes `opts.signal` into `ObservableCreate`, which
// is what wires a cancel through to the rxjs chain. TAF's didn't, so a pan or
// zoom that rotated the signal left this fetch delivering into a subscriber
// whose result had already been discarded — no error, no cancellation, just work
// nobody was waiting for on the one adapter whose reads are whole bgzf blocks.
describe('BgzipTaffyAdapter honors the signal', () => {
  function tafAdapter() {
    return new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
      }),
    )
  }
  const region = {
    assemblyName: 'ce10',
    refName: 'chrI',
    start: 3700,
    end: 50_000,
  }

  test('a signal aborted before subscribe errors instead of delivering', async () => {
    const signalController = new AbortController()
    const signal = signalController.signal
    signalController.abort()
    await expect(
      firstValueFrom(
        tafAdapter().getFeatures(region, { signal }).pipe(toArray()),
      ),
    ).rejects.toThrow()
  })

  test('a live signal delivers as before', async () => {
    const signalController = new AbortController()
    const signal = signalController.signal
    const out = await firstValueFrom(
      tafAdapter().getFeatures(region, { signal }).pipe(toArray()),
    )
    expect(out.length).toBeGreaterThan(0)
  })
})

test('an unreadable file rejects instead of reading as one with no header', async () => {
  const adapter = new BgzipTaffyAdapter(
    configSchema.create({
      tafGzLocation: {
        localPath: '/nonexistent/missing.taf.gz',
        locationType: 'LocalPathLocation',
      },
      taiLocation: {
        localPath: require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
        locationType: 'LocalPathLocation',
      },
    }),
  )
  await expect(adapter.configure()).rejects.toThrow()
})

// The parse is synchronous, so a cancel is heard at the read's awaits and not
// between blocks.
describe('a cancelled TAF read', () => {
  const adapter = () =>
    new BgzipTaffyAdapter(
      configSchema.create({
        tafGzLocation: {
          localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
          locationType: 'LocalPathLocation',
        },
        taiLocation: {
          localPath:
            require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
          locationType: 'LocalPathLocation',
        },
      }),
    )
  const query = {
    assemblyName: 'ce10',
    refName: 'chrI',
    start: 3700,
    end: 50_000,
  }

  test('reads its blocks when nothing aborts', async () => {
    const { ids, error } = await readUnderAbort(adapter(), query)
    expect(error).toBeUndefined()
    expect(ids.length).toBeGreaterThan(0)
  })

  test('rejects an already-aborted signal before parsing a block', async () => {
    const { ids, error } = await readUnderAbort(adapter(), query, 'before')
    expect(isAbortException(error)).toBe(true)
    expect(ids).toEqual([])
  })

  test('rejects a signal aborted during the unzip with no blocks', async () => {
    const { ids, error } = await readUnderAbort(adapter(), query, 'atUnzip')
    expect(isAbortException(error)).toBe(true)
    expect(ids).toEqual([])
  })
})

// A query on `ctgA` past its last sparse `.tai` entry is bounded by `ctgB`'s
// first entry, so over a real bgzf read the slice stops where `ctgB` begins
// instead of carrying its blocks, which restart their coordinates and overlap
// the query numerically. The chromosome filter stays as the second line.
//
// It takes a SHORT contig to be reachable, which is why the fixture has one:
// the query has to sit in its contig's last sparse `.tai` interval (entries are
// ~10kb apart in taffy's output).
describe('a query near a short contig end does not take the next contig', () => {
  const adapter = new BgzipTaffyAdapter(
    configSchema.create({
      tafGzLocation: {
        localPath: require.resolve('../../test_data/twoContig.taf.gz'),
        locationType: 'LocalPathLocation',
      },
      taiLocation: {
        localPath: require.resolve('../../test_data/twoContig.taf.gz.tai'),
        locationType: 'LocalPathLocation',
      },
    }),
  )
  const query = {
    assemblyName: 'sp',
    refName: 'ctgA',
    start: 0,
    end: 4,
  }

  test('only the queried contig is emitted', async () => {
    const features = await firstValueFrom(
      adapter.getFeatures(query).pipe(toArray()),
    )
    expect(
      features.map(
        f => `${f.get('refName')}:${f.get('start')}-${f.get('end')}`,
      ),
    ).toEqual(['ctgA:0-4'])
  })
})

describe('block ids', () => {
  const celegans = new BgzipTaffyAdapter(
    configSchema.create({
      tafGzLocation: {
        localPath: require.resolve('../../test_data/celegans/chrI.taf.gz'),
        locationType: 'LocalPathLocation',
      },
      taiLocation: {
        localPath: require.resolve('../../test_data/celegans/chrI.taf.gz.tai'),
        locationType: 'LocalPathLocation',
      },
    }),
  )
  const idsOver = async (start: number, end: number) => {
    const features = await firstValueFrom(
      celegans
        .getFeatures({ assemblyName: 'ce10', refName: 'chrI', start, end })
        .pipe(toArray()),
    )
    return features.map(f => `${f.get('start')}-${f.get('end')} ${f.id()}`)
  }

  test('a block keeps its id across reads from different bgzf blocks', async () => {
    const { index } = await celegans.configure()
    expect(
      [20_000, 45_000].map(
        start => queryBlockSpan(index, 'chrI', start, 60_000)?.startBlock,
      ),
    ).toEqual([62, 15333])
    const wide = await idsOver(20_000, 60_000)
    const narrow = await idsOver(45_000, 60_000)
    expect(narrow.length).toBeGreaterThan(0)
    expect(wide).toEqual(expect.arrayContaining(narrow))
    const ids = wide.map(spanAndId => spanAndId.split(' ')[1])
    expect(new Set(ids).size).toBe(ids.length)
  })
})
