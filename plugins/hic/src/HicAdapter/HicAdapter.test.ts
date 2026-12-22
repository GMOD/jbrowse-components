import { isAbortException } from '@jbrowse/core/util'
import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import HicAdapter from './HicAdapter.ts'
import configSchema from './configSchema.ts'

import type { ExpectedValues } from '@gmod/hic'
import type { RpcStatus } from '@jbrowse/core/util'
import type { Region } from '@jbrowse/core/util/types'

const metadata = {
  chromosomes: [
    { name: '1', size: 1000000, index: 1 },
    { name: '2', size: 1000000, index: 2 },
  ],
  resolutions: [100000],
}

// `@gmod/hic` hands back struct-of-arrays, `bin1` along the first region, plus
// the normalization it actually applied. Spell one contact out readably.
function oneContact(
  bin1: number,
  bin2: number,
  counts: number,
  { appliedNormalization = 'NONE' }: { appliedNormalization?: string } = {},
) {
  return {
    records: {
      bin1: Int32Array.of(bin1),
      bin2: Int32Array.of(bin2),
      counts: Float32Array.of(counts),
    },
    appliedNormalization,
  }
}

function noContacts({ appliedNormalization = 'NONE' } = {}) {
  return {
    records: {
      bin1: new Int32Array(0),
      bin2: new Int32Array(0),
      counts: new Float32Array(0),
    },
    appliedNormalization,
  }
}

// Mock parser with no inter-chromosomal matrix at the binsize, which
// `@gmod/hic` answers with no records, while intra-chrom queries succeed.
function makeMockParser() {
  return {
    getMetaData: () => Promise.resolve(metadata),
    getNormalizationOptions: () => Promise.resolve(['NONE']),
    getContactRecords: (
      _norm: string,
      ref: { chr: string },
      ref2: { chr: string },
    ) =>
      Promise.resolve(
        ref.chr === ref2.chr ? oneContact(0, 0, 5) : noContacts(),
      ),
  }
}

// The slice of `@gmod/hic` the adapter actually calls, spelled out so the stubs
// below are checked against it rather than typed through `never[]`/`unknown`.
interface MockParser {
  getMetaData: () => Promise<typeof metadata>
  getNormalizationOptions: (opts?: {
    onProgress?: (current: number, total: number) => void
  }) => Promise<string[]>
  getContactRecords: (
    norm: string,
    ref: { chr: string },
    ref2: { chr: string },
    binsize?: number,
    opts?: {
      onProgress?: (current: number, total: number) => void
      bothOrientations?: boolean
    },
  ) => Promise<ReturnType<typeof oneContact>>
  getExpectedValues?: (
    norm: string,
    ref: { chr: string },
    ref2: { chr: string },
  ) => Promise<ExpectedValues | undefined>
}

function makeAdapter(hic: MockParser) {
  const adapter = new HicAdapter(
    configSchema.create({
      hicLocation: { uri: 'test.hic', locationType: 'UriLocation' },
    }),
  )
  ;(adapter as unknown as { hic: MockParser }).hic = hic
  return adapter
}

test('a pair with no matrix at the binsize contributes nothing', async () => {
  const adapter = makeAdapter(makeMockParser())
  const regions: Region[] = [
    { assemblyName: 'test', refName: '1', start: 0, end: 1000000 },
    { assemblyName: 'test', refName: '2', start: 0, end: 1000000 },
  ]

  const { numContacts, pairs } = await adapter.getMultiRegionContactRecords(
    regions,
    { resolution: 100000, normalization: 'NONE' },
  )

  // both intra-chromosomal pairs (0,0) and (1,1) survive; the empty inter pair
  // (0,1) is left out
  expect(numContacts).toBe(2)
  expect(pairs.map(p => [p.region1Idx, p.region2Idx, p.bin1.length])).toEqual([
    [0, 0, 1],
    [1, 1, 1],
  ])
})

// Locating the normalization-vector index on a pre-v9 file walks the
// expected-value vectors with two sequential range reads per chunk, which is
// the slowest part of opening a `.hic` and used to sit under a bare label.
test('the normalization-index walk reports its chunks', async () => {
  const adapter = makeAdapter({
    getMetaData: () => Promise.resolve(metadata),
    getNormalizationOptions: opts => {
      opts?.onProgress?.(3, 8)
      return Promise.resolve(['NONE'])
    },
    getContactRecords: () => Promise.resolve(oneContact(0, 0, 5)),
  })
  const statuses: RpcStatus[] = []

  await adapter.getHeader({
    statusCallback: status => {
      statuses.push(status)
    },
  })

  expect(statuses).toContainEqual({
    message: 'Downloading normalization data',
    current: 3,
    total: 8,
  })
})

// Pairs are the denominator — a whole-genome view is 325 of them, and it is the
// one total known before any read goes out.
test('a multi-pair fetch reports determinate progress', async () => {
  const adapter = makeAdapter(makeMockParser())
  const regions: Region[] = [
    { assemblyName: 'test', refName: '1', start: 0, end: 1000000 },
    { assemblyName: 'test', refName: '2', start: 0, end: 1000000 },
  ]
  const statuses: RpcStatus[] = []

  await adapter.getMultiRegionContactRecords(regions, {
    resolution: 100000,
    normalization: 'NONE',
    statusCallback: status => {
      statuses.push(status)
    },
  })

  // Emission is time-gated at 100ms and the mock resolves instantly, so only the
  // first completion is guaranteed to land — what matters is that the phase is
  // measurable at all, and against the three pairs two regions make.
  expect(
    statuses.filter(
      s => typeof s === 'object' && s.message === 'Downloading data',
    ),
  ).toContainEqual({ message: 'Downloading data', current: 1, total: 3 })
})

// A pair holds many blocks, and its own block ticks are what move the bar
// inside it. That is the whole of a single-region fetch — one pair, which
// without them could only read 0% until it was done.
test('block progress inside a pair moves the bar', async () => {
  const adapter = makeAdapter({
    getMetaData: () => Promise.resolve(metadata),
    getNormalizationOptions: () => Promise.resolve(['NONE']),
    getContactRecords: (_norm, _ref, _ref2, _binsize, opts) => {
      opts?.onProgress?.(1, 4)
      return Promise.resolve(oneContact(0, 0, 5))
    },
  })
  const regions: Region[] = [
    { assemblyName: 'test', refName: '1', start: 0, end: 1000000 },
  ]
  const statuses: RpcStatus[] = []

  await adapter.getMultiRegionContactRecords(regions, {
    resolution: 100000,
    normalization: 'NONE',
    statusCallback: status => {
      statuses.push(status)
    },
  })

  // One of four blocks, on the fetch's only pair: a quarter of the way through.
  expect(statuses).toContainEqual({
    message: 'Downloading data',
    current: 0.25,
    total: 1,
  })
})

// A pair the file has no matrix for reads nothing at all, so nothing but its
// completion can move it off zero — and a fetch that ends below its own total
// reads as stalled.
test('a pair that reads no blocks still completes', async () => {
  const adapter = makeAdapter({
    getMetaData: () => Promise.resolve(metadata),
    getNormalizationOptions: () => Promise.resolve(['NONE']),
    getContactRecords: () => Promise.resolve(noContacts()),
  })
  const regions: Region[] = [
    { assemblyName: 'test', refName: '1', start: 0, end: 1000000 },
  ]
  const statuses: RpcStatus[] = []

  await adapter.getMultiRegionContactRecords(regions, {
    resolution: 100000,
    normalization: 'NONE',
    statusCallback: status => {
      statuses.push(status)
    },
  })

  expect(statuses).toContainEqual({
    message: 'Downloading data',
    current: 1,
    total: 1,
  })
})

test('an already-aborted signal aborts the multi-region fetch', async () => {
  const adapter = makeAdapter(makeMockParser())
  const regions: Region[] = [
    { assemblyName: 'test', refName: '1', start: 0, end: 1000000 },
    { assemblyName: 'test', refName: '2', start: 0, end: 1000000 },
  ]
  const signalController = new AbortController()
  const signal = signalController.signal
  signalController.abort()

  const err = await adapter
    .getMultiRegionContactRecords(regions, {
      resolution: 100000,
      normalization: 'NONE',
      signal,
    })
    .then(() => undefined)
    .catch((e: unknown) => e)
  expect(err).toBeDefined()
  expect(isAbortException(err)).toBe(true)
})

// Two overlapping regions of one chromosome: the block between them draws a
// contact inside both windows at both its cells, where a region's own
// triangle draws it once.
test('the block between two regions asks for both orientations, a region with itself for one', async () => {
  const asked: string[] = []
  const adapter = makeAdapter({
    getMetaData: () => Promise.resolve(metadata),
    getNormalizationOptions: () => Promise.resolve(['NONE']),
    getContactRecords: (_norm, ref, ref2, _binsize, opts) => {
      asked.push(
        `${JSON.stringify(ref)} ${JSON.stringify(ref2)} ${opts?.bothOrientations}`,
      )
      return Promise.resolve(oneContact(0, 0, 5))
    },
  })
  const a = { chr: '1', start: 0, end: 600000 }
  const b = { chr: '1', start: 400000, end: 1000000 }
  await adapter.getMultiRegionContactRecords(
    [
      { assemblyName: 'test', refName: '1', start: 0, end: 600000 },
      { assemblyName: 'test', refName: '1', start: 400000, end: 1000000 },
    ],
    { resolution: 100000, normalization: 'NONE' },
  )
  expect(asked.sort()).toEqual(
    [
      `${JSON.stringify(a)} ${JSON.stringify(a)} false`,
      `${JSON.stringify(a)} ${JSON.stringify(b)} true`,
      `${JSON.stringify(b)} ${JSON.stringify(b)} false`,
    ].sort(),
  )
})

test('a region on a chromosome the file lacks is in no pair the parser is asked for', async () => {
  const asked: string[] = []
  const adapter = makeAdapter({
    getMetaData: () => Promise.resolve(metadata),
    getNormalizationOptions: () => Promise.resolve(['NONE']),
    getContactRecords: (_norm, ref, ref2) => {
      asked.push(`${ref.chr} ${ref2.chr}`)
      return Promise.resolve(oneContact(0, 0, 5))
    },
  })
  const { pairs } = await adapter.getMultiRegionContactRecords(
    ['1', 'chrEBV', '2'].map(refName => ({
      assemblyName: 'test',
      refName,
      start: 0,
      end: 1000000,
    })),
    { resolution: 100000, normalization: 'NONE' },
  )
  expect(asked.sort()).toEqual(['1 1', '1 2', '2 2'])
  expect(pairs.map(p => [p.region1Idx, p.region2Idx])).toEqual([
    [0, 0],
    [0, 2],
    [2, 2],
  ])
})

// Normalization vectors are stored per (type, chr, unit, binsize), so a pair
// that carries no contacts at this binsize routinely also carries no vector and
// reports NONE. It has no data on screen to describe, so it must not be what the
// track menu ticks.
test('an empty pair does not downgrade the reported normalization', async () => {
  const adapter = makeAdapter({
    getMetaData: () => Promise.resolve(metadata),
    getNormalizationOptions: () => Promise.resolve(['NONE', 'KR']),
    getContactRecords: (_norm, ref, ref2) =>
      Promise.resolve(
        ref.chr === ref2.chr
          ? oneContact(0, 0, 5, { appliedNormalization: 'KR' })
          : noContacts(),
      ),
  })
  const regions: Region[] = [
    { assemblyName: 'test', refName: '1', start: 0, end: 1000000 },
    { assemblyName: 'test', refName: '2', start: 0, end: 1000000 },
  ]

  const { numContacts, appliedNormalizations } =
    await adapter.getMultiRegionContactRecords(regions, {
      resolution: 100000,
      normalization: 'KR',
    })

  expect(numContacts).toBe(2)
  expect(appliedNormalizations).toEqual(['KR'])
})

// But a pair that did contribute contacts still speaks: partial coverage is a
// real state (test.hic's chrY has no SCALE), so the matrix names every
// normalization its pairs got rather than whichever pair came last.
test('a non-empty pair that fell back is reported beside the requested one', async () => {
  const adapter = makeAdapter({
    getMetaData: () => Promise.resolve(metadata),
    getNormalizationOptions: () => Promise.resolve(['NONE', 'KR']),
    getContactRecords: (_norm, ref, ref2) =>
      Promise.resolve(
        oneContact(0, 0, 5, {
          appliedNormalization: ref.chr === ref2.chr ? 'KR' : 'NONE',
        }),
      ),
  })
  const regions: Region[] = [
    { assemblyName: 'test', refName: '1', start: 0, end: 1000000 },
    { assemblyName: 'test', refName: '2', start: 0, end: 1000000 },
  ]

  const { appliedNormalizations } = await adapter.getMultiRegionContactRecords(
    regions,
    { resolution: 100000, normalization: 'KR' },
  )

  expect(appliedNormalizations).toEqual(['KR', 'NONE'])
})

// Each normalization has its own expected vector, and a file can lack one
// for a chromosome: dividing a pair's counts by another normalization's
// expected values draws a plausible, wrong ratio.
test('each pair asks for its expected counts under the normalization it got', async () => {
  const asked: string[] = []
  const adapter = makeAdapter({
    getMetaData: () => Promise.resolve(metadata),
    getNormalizationOptions: () => Promise.resolve(['NONE', 'KR']),
    getContactRecords: (_norm, ref, ref2) =>
      Promise.resolve(
        oneContact(0, 1, 5, {
          appliedNormalization:
            ref.chr === '2' && ref2.chr === '2' ? 'NONE' : 'KR',
        }),
      ),
    getExpectedValues: (norm, ref, ref2) => {
      asked.push(`${ref.chr}-${ref2.chr}:${norm}`)
      return Promise.resolve({ kind: 'inter', average: 2 })
    },
  })
  const { pairs } = await adapter.getMultiRegionContactRecords(
    [
      { assemblyName: 'test', refName: '1', start: 0, end: 1000000 },
      { assemblyName: 'test', refName: '2', start: 0, end: 1000000 },
    ],
    { resolution: 100000, normalization: 'KR', expected: true },
  )
  expect(asked.sort()).toEqual(['1-1:KR', '1-2:KR', '2-2:NONE'])
  expect(pairs.map(p => [p.appliedNormalization, p.expected?.kind])).toEqual([
    ['KR', 'inter'],
    ['KR', 'inter'],
    ['NONE', 'inter'],
  ])
})

test('counts alone ask the file for no expected values', async () => {
  const getExpectedValues = jest.fn()
  const adapter = makeAdapter({
    ...makeMockParser(),
    getExpectedValues,
  })
  await adapter.getMultiRegionContactRecords(
    [{ assemblyName: 'test', refName: '1', start: 0, end: 1000000 }],
    { resolution: 100000, normalization: 'NONE' },
  )
  expect(getExpectedValues).not.toHaveBeenCalled()
})

test('asked for features, it says there are none to list rather than answering none', async () => {
  const adapter = makeAdapter(makeMockParser())
  await expect(
    firstValueFrom(
      adapter
        .getFeaturesInMultipleRegions([
          { assemblyName: 'test', refName: '1', start: 0, end: 1000 },
        ])
        .pipe(toArray()),
    ),
  ).rejects.toThrow(/contact matrix, not features/)
})
