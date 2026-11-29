import { makeAbortError } from '@jbrowse/core/util/aborting'
import { CachedFilehandle } from '@jbrowse/core/util/io'
import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import BedGraphTabixAdapter from './BedGraphTabixAdapter.ts'
import configSchema from './configSchema.ts'

function makeAdapter() {
  return new BedGraphTabixAdapter(
    configSchema.create({
      bedGraphGzLocation: {
        localPath: require.resolve('./test_data/test.bg.gz'),
        locationType: 'LocalPathLocation',
      },
      index: {
        location: {
          localPath: require.resolve('./test_data/test.bg.gz.tbi'),
          locationType: 'LocalPathLocation',
        },
      },
    }),
  )
}
test('basic', async () => {
  const adapter = makeAdapter()

  const features = await firstValueFrom(
    adapter
      .getFeatures({
        assemblyName: 'volvox',
        refName: 'chr1',
        start: 0,
        end: 10000,
      })
      .pipe(toArray()),
  )

  expect(features).toMatchSnapshot()
})

function gwasAdapter(file: string) {
  return new BedGraphTabixAdapter(
    configSchema.create({
      bedGraphGzLocation: {
        localPath: require.resolve(`./test_data/${file}`),
        locationType: 'LocalPathLocation',
      },
      index: {
        location: {
          localPath: require.resolve(`./test_data/${file}.tbi`),
          locationType: 'LocalPathLocation',
        },
      },
    }),
  )
}

async function pValueLoci(file: string, start: number, end: number) {
  const features = await firstValueFrom(
    gwasAdapter(file)
      .getFeatures({ assemblyName: 'hg19', refName: '1', start, end })
      .pipe(toArray()),
  )
  return features
    .filter(f => f.get('source') === 'neg_log_pvalue')
    .map(f => [f.get('start'), f.get('end')])
}

// The same lone position column, indexed `tabix -s1 -b2 -e2` (1-based) and
// with `-0` (0-based): the index's coordinate type decides where it lands
test('a lone position column is placed as its index declares', async () => {
  expect(await pValueLoci('gwas.txt.gz', 721_289, 753_000)).toEqual([
    [721_289, 721_290],
    [752_565, 752_566],
  ])
  expect(await pValueLoci('gwas0.txt.gz', 721_000, 753_000)).toEqual([
    [721_290, 721_291],
    [752_566, 752_567],
  ])
  expect(await pValueLoci('gwas.txt.gz', 721_290, 753_000)).toEqual([
    [752_565, 752_566],
  ])
})

test('a file indexed with no end column reads its values after the position', async () => {
  const file = '../../BedTabixAdapter/test_data/gwas_point_noend.tsv.bgz'
  const features = await firstValueFrom(
    gwasAdapter(file)
      .getFeatures({ assemblyName: 'hg19', refName: '1', start: 0, end: 3000 })
      .pipe(toArray()),
  )
  expect(
    features.map(f => [
      f.get('start'),
      f.get('end'),
      f.get('source'),
      f.get('score'),
    ]),
  ).toEqual([
    [999, 1000, 'neg_log_pvalue', 5.5],
    [2499, 2500, 'neg_log_pvalue', 12.3],
  ])
})

// A bedGraph whose header is a plain row skipped with `tabix -S 1` rather than
// a `#` comment. tabix's getHeader() returns nothing for those, so the value
// columns used to come back unnamed with no error anywhere — the track drew,
// the names were just gone.
test('names value columns from a skip-line header', async () => {
  const adapter = new BedGraphTabixAdapter(
    configSchema.create({
      bedGraphGzLocation: {
        localPath: require.resolve('./test_data/skipline.bg.gz'),
        locationType: 'LocalPathLocation',
      },
      index: {
        location: {
          localPath: require.resolve('./test_data/skipline.bg.gz.tbi'),
          locationType: 'LocalPathLocation',
        },
      },
    }),
  )
  expect(await adapter.getNames()).toEqual([
    'chrom',
    'start',
    'end',
    'gain',
    'loss',
  ])
})

function skiplineAdapter(samplesTsv?: string) {
  return new BedGraphTabixAdapter(
    configSchema.create({
      bedGraphGzLocation: {
        localPath: require.resolve('./test_data/skipline.bg.gz'),
        locationType: 'LocalPathLocation',
      },
      index: {
        location: {
          localPath: require.resolve('./test_data/skipline.bg.gz.tbi'),
          locationType: 'LocalPathLocation',
        },
      },
      ...(samplesTsv
        ? {
            samplesTsvLocation: {
              localPath: require.resolve(samplesTsv),
              locationType: 'LocalPathLocation',
            },
          }
        : {}),
    }),
  )
}

test('a samples table gives the value columns its attributes and narrows them to its rows', async () => {
  const listing = await skiplineAdapter(
    './test_data/skipline.samples.tsv',
  ).getSourcesAndWarnings()
  expect(listing?.sources).toEqual([{ name: 'loss', group: 'deleted' }])
  expect(listing?.warnings).toEqual([expect.stringContaining('gain')])
})

test('without a samples table the rows come from the features', async () => {
  expect(await skiplineAdapter().getSourcesAndWarnings()).toBeUndefined()
})

function hangReadsOf(suffix: string) {
  const signals: (AbortSignal | undefined)[] = []
  const { readFile } = CachedFilehandle.prototype
  jest
    .spyOn(CachedFilehandle.prototype, 'readFile')
    .mockImplementation(function (this: CachedFilehandle, opts) {
      if (!this.source?.endsWith(suffix)) {
        return readFile.call(this, opts)
      }
      const signal = typeof opts === 'object' ? opts.signal : undefined
      signals.push(signal)
      return new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () => {
          reject(makeAbortError())
        })
      })
    })
  return signals
}

async function until(done: () => boolean) {
  for (let i = 0; i < 100 && !done(); i++) {
    await new Promise(resolve => setTimeout(resolve, 5))
  }
}

describe('an abandoned setup', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('aborts its index read', async () => {
    const reads = hangReadsOf('.tbi')
    const adapter = makeAdapter()
    const caller = new AbortController()
    const pending = adapter.getRefNames({ signal: caller.signal })
    await until(() => reads.length > 0)
    caller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    await until(() => reads.every(signal => signal?.aborted))
    expect(reads).not.toHaveLength(0)
    expect(reads.every(signal => signal?.aborted)).toBe(true)
  })
})
