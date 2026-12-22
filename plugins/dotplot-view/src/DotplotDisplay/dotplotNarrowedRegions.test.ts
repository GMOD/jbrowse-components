import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import { SimpleFeature } from '@jbrowse/core/util'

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
