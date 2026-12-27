import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { BigWig } from '@gmod/bbi'
import { decompressedBytesBudget } from '@jbrowse/core/util/cacheBudgets'
import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import BigWigAdapter from './BigWigAdapter.ts'
import configSchema from './configSchema.ts'
import { sampledReductionLevels } from './syntheticTiers.ts'

jest.mock('./syntheticTiers.ts', () => {
  const actual = jest.requireActual('./syntheticTiers.ts')
  return {
    ...actual,
    sampledReductionLevels: jest.fn(actual.sampledReductionLevels),
  }
})

// Under the shared budget, a MultiWiggle of many large files is bounded with
// every other parser cache rather than per zoom level per file.
it("holds the file's index under the shared parser budget", async () => {
  const adapter = new BigWigAdapter(
    configSchema.create({
      bigWigLocation: {
        localPath: require.resolve('./test_data/volvox.bw'),
        locationType: 'LocalPathLocation',
      },
    }),
  )
  const before = decompressedBytesBudget.total
  await adapter.getFeaturesArray({
    refName: 'ctgA',
    start: 0,
    end: 20000,
    assemblyName: 'volvox',
  })
  expect(decompressedBytesBudget.total).toBeGreaterThan(before)
})

describe('adapter can fetch features from volvox.bw', () => {
  let adapter: BigWigAdapter
  beforeEach(() => {
    adapter = new BigWigAdapter(
      configSchema.create({
        bigWigLocation: {
          localPath: require.resolve('./test_data/volvox.bw'),
          locationType: 'LocalPathLocation',
        },
      }),
    )
  })
  it('test basic aspects of getfeatures', async () => {
    const features = adapter.getFeatures({
      refName: 'ctgA',
      start: 0,
      end: 20000,
      assemblyName: 'volvox',
    })
    expect(await adapter.hasDataForRefName('ctgA')).toBe(true)
    expect(await adapter.hasDataForRefName('ctgB')).toBe(false)

    const featuresArray = await firstValueFrom(features.pipe(toArray()))
    const featuresJsonArray = featuresArray.map(f => f.toJSON())
    expect(featuresJsonArray.slice(1000, 1010)).toMatchSnapshot()
  })
  it.each([
    ['raw records', {}, false],
    ['a summary tier', { bpPerPx: 1000, resolution: 1 }, true],
    ['a synthetic tier', { bpPerPx: 5, resolution: 1 }, true],
  ])('answers features over %s', async (_, opts, summary) => {
    const region = {
      refName: 'ctgA',
      start: 0,
      end: 40000,
      assemblyName: 'volvox',
    }
    const features = await adapter.getFeaturesArray(region, opts)
    const [rows] = await adapter.getFeatureArrays([region], opts)
    expect(features.length).toBeGreaterThan(0)
    expect(features).toHaveLength(rows!.count)
    const first = features[0]!.toJSON()
    expect(first).toMatchObject({
      start: rows!.starts[0],
      end: rows!.ends[0],
      score: rows!.scores[0],
      uniqueId: features[0]!.id(),
      summary,
    })
    expect(first.minScore).toBeLessThanOrEqual(rows!.scores[0]!)
  })

  // bbi packs positions as Int32, which wrap there
  it.each([
    ['raw records', {}],
    ['a synthetic tier', { bpPerPx: 5, resolution: 1 }],
  ])('keeps positions past 2^31 positive, over %s', async (_, opts) => {
    const start = 2_200_000_000
    await adapter.getReductionLevels()
    const read = jest
      .spyOn(BigWig.prototype, 'getFeaturesAsArraysMulti')
      .mockResolvedValue({
        starts: Int32Array.of(start),
        ends: Int32Array.of(start + 100),
        scores: Float32Array.of(5),
        regionOffsets: [0, 1],
        isSummary: false,
      } as never)
    const region = {
      refName: 'ctgA',
      start: start - 1000,
      end: start + 1000,
      assemblyName: 'volvox',
    }
    const [feature] = await adapter.getFeaturesArray(region, opts)
    const [rows] = await adapter.getFeatureArrays([region], opts)
    read.mockRestore()
    expect(feature!.get('start')).toBe(start)
    expect(feature!.get('end')).toBe(start + 100)
    expect(rows!.starts[0]).toBe(start)
    expect(rows!.ends[0]).toBe(start + 100)
  })
  it('getFeatureArrays returns one result per region at base resolution', async () => {
    const regions = [
      { refName: 'ctgA', start: 0, end: 10000, assemblyName: 'volvox' },
      { refName: 'ctgA', start: 10000, end: 20000, assemblyName: 'volvox' },
    ]
    const results = await adapter.getFeatureArrays(regions, {
      bpPerPx: 1,
      resolution: 1,
    })
    expect(results).toHaveLength(2)

    // base resolution: no summary min/max
    expect(results[0]!.summary).toBeUndefined()
    // count matches typed-array length
    expect(results[0]!.count).toBe(results[0]!.starts.length)
    expect(results[1]!.count).toBe(results[1]!.starts.length)
    // each region's starts are within its requested range
    expect(Math.min(...Array.from(results[0]!.starts))).toBeGreaterThanOrEqual(
      0,
    )
    expect(Math.max(...Array.from(results[0]!.ends))).toBeLessThanOrEqual(10000)
    expect(Math.min(...Array.from(results[1]!.starts))).toBeGreaterThanOrEqual(
      10000,
    )
    expect(Math.max(...Array.from(results[1]!.ends))).toBeLessThanOrEqual(20000)
  })

  it('getFeatureArrays returns summary min/max at zoom resolution', async () => {
    const regions = [
      { refName: 'ctgA', start: 0, end: 40000, assemblyName: 'volvox' },
      { refName: 'ctgA', start: 0, end: 20000, assemblyName: 'volvox' },
    ]
    // basesPerSpan=1000 triggers a zoom level (isSummary=true in bbi)
    const results = await adapter.getFeatureArrays(regions, {
      bpPerPx: 1000,
      resolution: 1,
    })
    expect(results).toHaveLength(2)
    // summary path: the bins carry their extremes
    expect(results[0]!.summary).toBeDefined()
    expect(results[0]!.summary!.minScores.length).toBe(results[0]!.count)
    expect(results[0]!.summary!.maxScores.length).toBe(results[0]!.count)
    // wider region gets more bins
    expect(results[0]!.count).toBeGreaterThan(results[1]!.count)
  })
})

describe('the raw sample synthetic tiers are sized from', () => {
  const region = { refName: 'ctgA', start: 0, end: 20000, assemblyName: 'v' }
  function coverage() {
    return new BigWigAdapter(
      configSchema.create({
        bigWigLocation: {
          localPath: require.resolve('./test_data/volvox.bw'),
          locationType: 'LocalPathLocation',
        },
      }),
    )
  }
  beforeEach(() => {
    jest.mocked(sampledReductionLevels).mockClear()
  })

  it('is never read by a fetch that sends no zoom, or one finer than any bin', async () => {
    const adapter = coverage()
    await firstValueFrom(adapter.getFeatures(region).pipe(toArray()))
    await adapter.getFeatureArrays([region])
    await adapter.getFeatureArrays([region], { bpPerPx: 1 })
    expect(await adapter.getZoomRange({})).toEqual({
      minBpPerPx: 0,
      maxBpPerPx: 2,
    })
    expect(await adapter.getZoomRange({ bpPerPx: 400 })).toEqual({
      minBpPerPx: 320,
      maxBpPerPx: 1280,
    })
    expect(sampledReductionLevels).not.toHaveBeenCalled()
  })

  it('is read once, at the first zoom a synthetic bin could serve', async () => {
    const adapter = coverage()
    const [rows] = await adapter.getFeatureArrays([region], { bpPerPx: 2 })
    expect(rows!.summary).toBeDefined()
    await adapter.getZoomRange({ bpPerPx: 19 })
    expect(sampledReductionLevels).toHaveBeenCalledTimes(1)
  })
})

function adapterAt(localPath: string) {
  return new BigWigAdapter(
    configSchema.create({
      bigWigLocation: { localPath, locationType: 'LocalPathLocation' },
    }),
  )
}

function rowsOf(
  r: Awaited<ReturnType<BigWigAdapter['getFeatureArrays']>>[number],
) {
  return Array.from({ length: r.count }, (_, i) => [
    r.starts[i],
    r.ends[i],
    r.scores[i],
    r.summary?.minScores[i],
    r.summary?.maxScores[i],
  ])
}

describe('a synthetic zoom over several regions', () => {
  it('bins each region as a fetch of that region alone does', async () => {
    const adapter = adapterAt(require.resolve('./test_data/volvox.bw'))
    const regions = [
      { refName: 'ctgA', start: 1000, end: 3000, assemblyName: 'v' },
      { refName: 'ctgA', start: 2501, end: 6003, assemblyName: 'v' },
      { refName: 'ctgB', start: 0, end: 100, assemblyName: 'v' },
      { refName: 'ctgA', start: 20003, end: 21007, assemblyName: 'v' },
    ]
    const together = await adapter.getFeatureArrays(regions, {
      bpPerPx: 5,
    })
    expect(together).toHaveLength(4)
    for (const [i, region] of regions.entries()) {
      const [alone] = await adapter.getFeatureArrays([region], { bpPerPx: 5 })
      expect(rowsOf(together[i]!)).toEqual(rowsOf(alone!))
    }
    expect(together[0]!.summary).toBeDefined()
    expect(together[0]!.count).toBeGreaterThan(100)
    expect(together[2]!.count).toBe(0)
  })
})

describe('a BigWig with no zoom levels', () => {
  let dir: string
  let path: string
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'bigwig-no-zoom-'))
    path = join(dir, 'no_zoom_levels.bw')
    const bytes = readFileSync(require.resolve('./test_data/volvox.bw'))
    bytes.writeUInt16LE(0, 6)
    writeFileSync(path, bytes)
  })
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true })
  })
  beforeEach(() => {
    jest.mocked(sampledReductionLevels).mockClear()
  })

  it('answers raw records at every zoom, over one range, with no sample', async () => {
    const adapter = adapterAt(path)
    const region = {
      refName: 'ctgA',
      start: 1000,
      end: 9000,
      assemblyName: 'v',
    }
    const { fileLevels } = await adapter.setup()
    expect(fileLevels).toEqual([])
    expect(await adapter.getReductionLevels()).toEqual([])
    const [raw] = await adapterAt(
      require.resolve('./test_data/volvox.bw'),
    ).getFeatureArrays([region], { bpPerPx: 1 })
    for (const bpPerPx of [0.5, 5, 19, 1000]) {
      expect(await adapter.getZoomRange({ bpPerPx })).toEqual({
        minBpPerPx: 0,
        maxBpPerPx: Infinity,
      })
      const [rows] = await adapter.getFeatureArrays([region], { bpPerPx })
      expect(rows!.summary).toBeUndefined()
      expect(rowsOf(rows!)).toEqual(rowsOf(raw!))
    }
    expect(sampledReductionLevels).not.toHaveBeenCalled()
  })
})

// 1584 / 2 round-trips through bbi's `1 / (1 / span)` to just under 792, which
// read the raw section while the adapter declared the 1584 tier's range
it('reads the tier it declares at a bpPerPx on the tier boundary', async () => {
  const adapter = adapterAt(
    require.resolve('../../../../test_data/volvox/posneg_rw1.bw'),
  )
  const region = { refName: 'ctgA', start: 0, end: 50000, assemblyName: 'v' }
  for (const bpPerPx of [791, 792, 793]) {
    const { minBpPerPx } = await adapter.getZoomRange({ bpPerPx })
    const [rows] = await adapter.getFeatureArrays([region], { bpPerPx })
    expect({ bpPerPx, summary: rows!.summary !== undefined }).toEqual({
      bpPerPx,
      summary: minBpPerPx > 0,
    })
  }
  expect(await adapter.getZoomRange({ bpPerPx: 792 })).toEqual({
    minBpPerPx: 792,
    maxBpPerPx: 3168,
  })
})
