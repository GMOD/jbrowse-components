import PluginManager from '@jbrowse/core/PluginManager'

import VariantsPlugin from '../index.ts'
import { executeVariantCellData } from './executeVariantCellData.ts'

import type { Region } from '@jbrowse/core/util'

const pluginManager = new PluginManager([new VariantsPlugin()])
pluginManager.createPluggableElements()
pluginManager.configure()

// volvox.filtered.vcf.gz holds 45 records on ctgA, 277..49,288, and none
// before 277. One session for every call, so the adapter and whatever it
// caches are shared between them, as they are in a worker.
async function fetchCells(regions: Region[]) {
  const result = await executeVariantCellData({
    pluginManager,
    args: {
      sessionId: 'cellDataTransferables',
      adapterConfig: {
        type: 'VcfTabixAdapter',
        vcfGzLocation: {
          localPath:
            require.resolve('../VcfTabixAdapter/test_data/volvox.filtered.vcf.gz'),
          locationType: 'LocalPathLocation',
        },
        index: {
          location: {
            localPath:
              require.resolve('../VcfTabixAdapter/test_data/volvox.filtered.vcf.gz.tbi'),
            locationType: 'LocalPathLocation',
          },
        },
      },
      regions,
      displayedRegionIndices: regions.map((_r, i) => i),
      sampleFilter: [],
      siteFilter: [],
      rowsField: 'sample',
      layout: 'genomic',
    },
  })
  if (!('transferables' in result)) {
    throw new Error('refused')
  }
  return result
}

// What postMessage does to a reply's transfer list. A buffer an earlier reply
// already moved throws here as it does there.
function post({ transferables }: { transferables: Transferable[] }) {
  for (const buffer of transferables) {
    ;(buffer as ArrayBuffer).transfer()
  }
}

const empty = [{ assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 200 }]
// two regions, so a record across the cut ships one genotypeCodes in both
const full = [
  { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 25_000 },
  { assemblyName: 'volvox', refName: 'ctgA', start: 25_000, end: 50_000 },
]

// The shape of the hg002_haplotypes incident: a buffer shared across calls (a
// module-level empty, or one the adapter caches) is moved by the first reply
// and breaks the next
test('consecutive replies, empty ones included, each transfer only their own buffers', async () => {
  post(await fetchCells(empty))
  post(await fetchCells(empty))

  const first = await fetchCells(full)
  const data = first.value.perRegionCellData[0]!
  expect(data.featureInfo.length).toBeGreaterThan(0)
  expect(first.transferables).toContain(data.featureIndexData)
  expect(first.transferables).toContain(
    data.featureInfo[0]!.genotypeCodes.buffer,
  )
  post(first)
  post(await fetchCells(full))
  post(await fetchCells(empty))
})
