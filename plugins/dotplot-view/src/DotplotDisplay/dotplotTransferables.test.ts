import { SimpleFeature } from '@jbrowse/core/util'

import { executeDotplotFeaturesAndPositions } from './executeDotplotFeaturesAndPositions.ts'

import type PluginManager from '@jbrowse/core/PluginManager'
import type { Feature } from '@jbrowse/core/util'
import type { RpcResult } from '@jbrowse/core/util/librpc'

let mockFeatures: Feature[] = []

jest.mock('@jbrowse/core/data_adapters/getFeatureAdapter', () => ({
  getFeatureAdapterOrThrow: async () => ({
    getFeaturesInMultipleRegionsArray: async () => mockFeatures,
  }),
}))

const human = { assemblyName: 'hg38', refName: 'chr1', start: 0, end: 10_000 }
const mouse = { assemblyName: 'mm39', refName: 'chr7', start: 0, end: 10_000 }

function alignment(id: string) {
  return new SimpleFeature({
    uniqueId: id,
    refName: 'chr1',
    start: 1000,
    end: 2000,
    strand: 1,
    assemblyName: 'hg38',
    CIGAR: '1000M',
    mate: { refName: 'chr7', start: 5000, end: 6000, assemblyName: 'mm39' },
  })
}

// What postMessage does to a reply's transfer list. A buffer an earlier reply
// already moved throws here as it does there.
function post({ transferables }: RpcResult) {
  for (const buffer of transferables) {
    ;(buffer as ArrayBuffer).transfer()
  }
}

async function fetchDotplot(features: Feature[]) {
  mockFeatures = features
  return executeDotplotFeaturesAndPositions({
    pluginManager: {} as PluginManager,
    sessionId: 'test',
    adapterConfig: {},
    regions: [human],
    hViewSnap: { bpPerPx: 1, displayedRegions: [human] },
    vViewSnap: { bpPerPx: 1, displayedRegions: [mouse] },
  })
}

// The derived list transfers every buffer the result carries, so one shared
// across calls (a module-level empty) would be moved by the first reply and
// break the next: the shape of the hg002_haplotypes incident
test('consecutive replies, empty ones included, each transfer only their own buffers', async () => {
  post(await fetchDotplot([]))
  post(await fetchDotplot([]))
  const full = await fetchDotplot([alignment('a')])
  expect(full.value.p11).toHaveLength(1)
  expect(full.transferables).toContain(full.value.cigarData.buffer)
  post(full)
  post(await fetchDotplot([]))
})
