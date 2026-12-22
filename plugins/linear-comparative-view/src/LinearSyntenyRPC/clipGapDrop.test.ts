import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import { SimpleFeature } from '@jbrowse/core/util'

import { executeSyntenyFeaturesAndPositions } from './executeSyntenyFeaturesAndPositions.ts'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { Feature, Region } from '@jbrowse/core/util'

jest.mock('@jbrowse/core/data_adapters/getFeatureAdapter')

// A chain converted to PAF is ONE record carrying the chain's gaps as CIGAR ops,
// and the top-level chain over a whole chromosome carries enormous ones — chimp
// chr19 -> hg38 chr17 is a single 86Mb record with a 30,846,489bp `D` where the
// pericentric inversion is, and the inverted segment is a separate record that
// covers it. `clipLargeBlockToWindow` re-anchors such a block to the visible
// window; a window inside the gap keeps only query-consuming ops, so the block
// comes back spanning the window against a mate span of ZERO.
//
// That is `clipSyntenyFeature` saying, correctly, that nothing here aligns.
// Kept, the single point it is anchored at gets read as a POSITION: a ribbon
// collapsing to a vertex tens of Mb from the alignments around it, culled by the
// band, and then marked by `culledRibbonMates` as an off-screen mate — which
// tells the reader to scroll to a mate that does not exist.

const QUERY_ASM = 'query'
const TARGET_ASM = 'target'

function region(
  assemblyName: string,
  refName: string,
  end: number,
  start = 0,
): Region {
  return { assemblyName, refName, start, end }
}

// bpPerPx 1 and a 800px viewport at offsetPx 20000, whose fetch window is
// [18000, 22800]: the viewport plus `syntenyPanBufferPx`, which floors at
// 2000px on a view this narrow. `clipLargeBlockToWindow` re-anchors to it.
const queryView = {
  bpPerPx: 1,
  offsetPx: 20000,
  width: 800,
  displayedRegions: [region(QUERY_ASM, 'q1', 100000)],
  fetchRegions: [region(QUERY_ASM, 'q1', 22800, 18000)],
}

const targetView = {
  bpPerPx: 1,
  offsetPx: 0,
  displayedRegions: [region(TARGET_ASM, 't1', 100000)],
  windowRegions: [region(TARGET_ASM, 't1', 100000)],
}

function alignment({
  id,
  start,
  end,
  mateStart,
  mateEnd,
  cigar,
}: {
  id: string
  start: number
  end: number
  mateStart: number
  mateEnd: number
  cigar: string
}): Feature {
  return new SimpleFeature({
    uniqueId: id,
    refName: 'q1',
    start,
    end,
    strand: 1,
    CIGAR: cigar,
    mate: {
      refName: 't1',
      start: mateStart,
      end: mateEnd,
      assemblyName: TARGET_ASM,
    },
  })
}

async function run(features: Feature[]) {
  jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
    getFeaturesInMultipleRegionsArray: jest.fn(async () => features),
  } as never)
  const { value } = await executeSyntenyFeaturesAndPositions({
    pluginManager: {} as PluginManager,
    sessionId: 't1',
    adapterConfig: { type: 'PAFAdapter' },
    queryView,
    targetView,
  })
  return value
}

// 1000M then a 50,000bp deletion then 1000M: 52,000bp of query against 2,000bp
// of target, which clears CLIP_SPAN_RATIO x the 4,800bp window many times over.
// The window [18000, 22800] lands wholly inside the deletion.
const GAP_BLOCK = {
  id: 'chain-gap',
  start: 0,
  end: 52000,
  mateStart: 0,
  mateEnd: 2000,
  cigar: '1000M50000D1000M',
}

// The same block seen from a viewport over its LEADING match, where the clip
// keeps real alignment: the drop must be about the gap, not about the size.
const overLeadingMatch = {
  ...queryView,
  offsetPx: 0,
  fetchRegions: [region(QUERY_ASM, 'q1', 2800)],
}

test('a clip that lands wholly inside a chain gap drops the block', async () => {
  const value = await run([alignment(GAP_BLOCK)])

  expect(value.featureIds).toEqual([])
})

test('a block that still aligns in the window is kept', async () => {
  const value = await run([
    alignment(GAP_BLOCK),
    alignment({
      id: 'ordinary',
      start: 20000,
      end: 20500,
      mateStart: 20000,
      mateEnd: 20500,
      cigar: '500M',
    }),
  ])

  expect(value.featureIds).toEqual(['ordinary'])
})

// THE OTHER DOOR. The clip runs twice — the oversized-block re-anchor above,
// and the region-containment trim that follows it — and either produces this.
// A displayed region that is ITSELF a slice inside the gap reaches the second
// without going near the first's size gate: at 100bp/px the window is 480kb, so
// a 52kb block is nowhere near `CLIP_SPAN_RATIO` x it. Guarding the first call
// alone left the wedge, the cull and the phantom mark exactly as they were.
test('a region sliced inside the gap drops the block too', async () => {
  jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
    getFeaturesInMultipleRegionsArray: jest.fn(async () => [
      alignment(GAP_BLOCK),
    ]),
  } as never)
  const sliced = [region(QUERY_ASM, 'q1', 100000)].map(r => ({
    ...r,
    start: 20000,
    end: 21000,
  }))
  const { value } = await executeSyntenyFeaturesAndPositions({
    pluginManager: {} as PluginManager,
    sessionId: 't1',
    adapterConfig: { type: 'PAFAdapter' },
    queryView: {
      bpPerPx: 100,
      offsetPx: 200,
      width: 800,
      displayedRegions: sliced,
      fetchRegions: sliced,
    },
    targetView: { ...targetView, bpPerPx: 100 },
  })

  expect(value.featureIds).toEqual([])
  expect(value.instanceData.instanceCount).toBe(0)
})

// THE OTHER DEGENERACY, and the rule has no business claiming it. A block that
// meets its region at a single point collapses BOTH axes, so the mate span is
// zero for a reason that says nothing about whether the block aligns —
// widening the gate to `fStart <= fEnd` drops it along with the real gaps.
test('a block collapsed on both axes is kept', async () => {
  jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
    getFeaturesInMultipleRegionsArray: jest.fn(async () => [
      alignment({
        id: 'at-the-edge',
        start: 1000,
        end: 2000,
        mateStart: 1000,
        mateEnd: 2000,
        cigar: '1000M',
      }),
    ]),
  } as never)
  // both regions end where the block starts, so the trim keeps the single
  // parameter t=0 and every corner lands on 1000
  const edge = [{ ...region(QUERY_ASM, 'q1', 1000) }]
  const { value } = await executeSyntenyFeaturesAndPositions({
    pluginManager: {} as PluginManager,
    sessionId: 't1',
    adapterConfig: { type: 'PAFAdapter' },
    queryView: {
      bpPerPx: 1,
      offsetPx: 0,
      width: 800,
      displayedRegions: edge,
      fetchRegions: edge,
    },
    targetView: {
      ...targetView,
      displayedRegions: [region(TARGET_ASM, 't1', 1000)],
      windowRegions: [region(TARGET_ASM, 't1', 1000)],
    },
  })

  expect(value.featureIds).toEqual(['at-the-edge'])
})

test('the same oversized block is kept where the clip finds alignment', async () => {
  jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
    getFeaturesInMultipleRegionsArray: jest.fn(async () => [
      alignment(GAP_BLOCK),
    ]),
  } as never)
  const { value } = await executeSyntenyFeaturesAndPositions({
    pluginManager: {} as PluginManager,
    sessionId: 't1',
    adapterConfig: { type: 'PAFAdapter' },
    queryView: overLeadingMatch,
    targetView,
  })

  expect(value.featureIds).toEqual(['chain-gap'])
  expect(value.mateStarts[0]).toBe(0)
  expect(value.mateEnds[0]).toBe(2000)
})

// Both rows narrowed to a slice, at a zoom where the block is under
// `CLIP_SPAN_RATIO` x the window, so only the region cut places it.
async function narrowed(
  queryRegion: Region,
  targetRegion: Region,
  feature: Feature,
) {
  jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
    getFeaturesInMultipleRegionsArray: jest.fn(async () => [feature]),
  } as never)
  const { value } = await executeSyntenyFeaturesAndPositions({
    pluginManager: {} as PluginManager,
    sessionId: 't1',
    adapterConfig: { type: 'PAFAdapter' },
    queryView: {
      bpPerPx: 10,
      offsetPx: 0,
      width: 800,
      displayedRegions: [queryRegion],
      fetchRegions: [queryRegion],
    },
    targetView: {
      bpPerPx: 10,
      offsetPx: 0,
      displayedRegions: [targetRegion],
      windowRegions: [targetRegion],
    },
  })
  return value
}

test('a block over two narrowed rows draws where its CIGAR pairs them', async () => {
  // q1:20000-30000 is t1:10000-20000; a straight line between the corners puts
  // it at t1:14286-21429
  const value = await narrowed(
    region(QUERY_ASM, 'q1', 30000, 20000),
    region(TARGET_ASM, 't1', 20000, 10000),
    alignment({
      id: 'mid',
      start: 0,
      end: 35000,
      mateStart: 0,
      mateEnd: 25000,
      cigar: '1000M10000D24000M',
    }),
  )
  expect(value.featureIds).toEqual(['mid'])
  const { bp1, bp2, bp3, bp4 } = value.instanceData.featureCorners!
  expect([bp1[0], bp2[0], bp4[0], bp3[0]]).toEqual([0, 10000, 0, 10000])
})

test('a gap whose edge is off the target row leaves no off-screen mark', async () => {
  const value = await narrowed(
    region(QUERY_ASM, 'q1', 21000, 20000),
    region(TARGET_ASM, 't1', 2000, 1500),
    alignment(GAP_BLOCK),
  )
  expect(value.featureIds).toEqual([])
  expect(value.offscreenMates.starts).toHaveLength(0)
})
