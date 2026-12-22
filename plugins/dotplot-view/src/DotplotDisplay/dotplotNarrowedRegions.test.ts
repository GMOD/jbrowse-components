import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import { SimpleFeature } from '@jbrowse/core/util'

import { matchStretchEnds } from './dotplotCigarDetail.ts'
import { buildLineSegments } from './dotplotGeometry.ts'
import { executeDotplotFeaturesAndPositions } from './executeDotplotFeaturesAndPositions.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

jest.mock('@jbrowse/core/data_adapters/getFeatureAdapter')

const axis = (refName: string, start: number, end: number) => ({
  bpPerPx: 10,
  displayedRegions: [{ assemblyName: refName, refName, start, end }],
})

// 10 kb aligned, a 100 kb deletion, 90 kb aligned: q:120000 is t:20000, where a
// straight line between the corners says t:60000
async function run(
  h: ReturnType<typeof axis>,
  v: ReturnType<typeof axis>,
  strand = 1,
) {
  jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
    getFeaturesInMultipleRegionsArray: jest.fn(async () => [
      new SimpleFeature({
        uniqueId: 'chain',
        refName: 'q',
        start: 0,
        end: 200000,
        strand,
        CIGAR: '10000M100000D90000M',
        mate: { refName: 't', assemblyName: 't', start: 0, end: 100000 },
      }),
    ]),
  } as never)
  const { value } = await executeDotplotFeaturesAndPositions({
    pluginManager: {} as PluginManager,
    sessionId: 's',
    adapterConfig: { type: 'PAFAdapter' },
    regions: h.displayedRegions,
    hViewSnap: h,
    vViewSnap: v,
  })
  const lines = buildLineSegments(value, true, 0, 10, 10, 0, 0)
  const last = lines.instanceCount - 1
  return {
    skipped: value.skippedFeatureCount,
    from: [lines.x1[0], lines.y1[0]],
    to: [lines.x2[last], lines.y2[last]],
  }
}

test('axes narrowed to two aligned loci draw the line between them', async () => {
  expect(await run(axis('q', 120000, 130000), axis('t', 20000, 30000))).toEqual(
    { skipped: 0, from: [0, 0], to: [10000, 10000] },
  )
})

test('a reverse-strand block narrowed on both axes keeps its slope', async () => {
  // the CIGAR walks the query forward and the mate down from its end
  expect(
    await run(axis('q', 120000, 130000), axis('t', 70000, 80000), -1),
  ).toEqual({ skipped: 0, from: [0, 10000], to: [10000, 0] })
})

test('axes narrowed to loci the CIGAR does not pair draw nothing', async () => {
  const { skipped } = await run(
    axis('q', 120000, 130000),
    axis('t', 60000, 65000),
  )
  expect(skipped).toBe(1)
})

// what "Collapse introns" and a multi-locus search leave: slices of one contig
async function runSliced(h: [number, number][], v: [number, number][]) {
  jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
    getFeaturesInMultipleRegionsArray: jest.fn(async () => [
      new SimpleFeature({
        uniqueId: 'chain',
        refName: 'q',
        start: 0,
        end: 1_000_000,
        strand: 1,
        CIGAR: '1000000M',
        mate: { refName: 't', assemblyName: 't', start: 0, end: 1_000_000 },
      }),
    ]),
  } as never)
  const slices = (refName: string, spans: [number, number][]) => ({
    bpPerPx: 10,
    displayedRegions: spans.map(([start, end]) => ({
      assemblyName: refName,
      refName,
      start,
      end,
    })),
  })
  const hViewSnap = slices('q', h)
  const { value } = await executeDotplotFeaturesAndPositions({
    pluginManager: {} as PluginManager,
    sessionId: 's',
    adapterConfig: { type: 'PAFAdapter' },
    regions: hViewSnap.displayedRegions,
    hViewSnap,
    vViewSnap: slices('t', v),
  })
  return { value, lines: buildLineSegments(value, true, 0, 1000, 1000, 0, 0) }
}

test('a chain draws where any slice of either axis meets it, as one alignment', async () => {
  const { value, lines } = await runSliced(
    [
      [100_000, 100_300],
      [200_000, 200_200],
      [300_000, 300_250],
    ],
    [
      [200_000, 200_200],
      [100_000, 100_300],
    ],
  )
  const ends = (i: number) => [
    [lines.x1[i], lines.x2[i]],
    [lines.y1[i], lines.y2[i]],
  ]
  expect(Array.from(lines.x1.keys(), ends)).toEqual([
    [
      [0, 300],
      [200, 500],
    ],
    [
      [300, 500],
      [0, 200],
    ],
  ])
  expect(value.skippedFeatureCount).toBe(0)
  expect([...lines.instanceFeatureIdx]).toEqual([0, 0])
  expect(value.starts).toHaveLength(1)
})

test('slices that abut on both axes stay two stretches of matches', async () => {
  const exons: [number, number][] = [
    [100_000, 100_300],
    [200_000, 200_200],
  ]
  const { lines } = await runSliced(exons, exons)
  expect(matchStretchEnds(lines, 1)).toEqual({
    x1: 300,
    y1: 300,
    x2: 500,
    y2: 500,
    openEnds: 2,
  })
})

test('a chain far wider than the fetch window ships the ops the window shows, and its whole extent', async () => {
  const OPS = 50_000
  const end = OPS * 105
  jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
    getFeaturesInMultipleRegionsArray: jest.fn(async () => [
      new SimpleFeature({
        uniqueId: 'chain',
        refName: 'q',
        start: 0,
        end,
        strand: 1,
        CIGAR: '100M5D'.repeat(OPS),
        mate: { refName: 't', assemblyName: 't', start: 0, end: OPS * 100 },
      }),
    ]),
  } as never)
  const { value } = await executeDotplotFeaturesAndPositions({
    pluginManager: {} as PluginManager,
    sessionId: 's',
    adapterConfig: { type: 'PAFAdapter' },
    regions: [
      { assemblyName: 'q', refName: 'q', start: 1_050_000, end: 1_060_500 },
    ],
    hViewSnap: { ...axis('q', 0, end), bpPerPx: 1 },
    vViewSnap: { ...axis('t', 0, end), bpPerPx: 1 },
  })
  expect([value.p11[0], value.p12[0]]).toEqual([1_050_000, 1_060_500])
  expect([value.p21[0], value.p22[0]]).toEqual([1_000_000, 1_010_000])
  expect(value.cigarData).toHaveLength(200)
  expect([value.starts[0], value.ends[0]]).toEqual([0, end])
  expect([value.mateStarts[0], value.mateEnds[0]]).toEqual([0, OPS * 100])
})
