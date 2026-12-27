import { waitFor } from '@testing-library/react'

import { createTestEnvironment } from './testEnv.ts'

import type { Region } from '@jbrowse/core/util'

// A view of two genomes, the track on the second. Both name a contig ctgA, as
// two builds of one organism do.
const regions = ['other', 'volvox'].map(assemblyName => ({
  assemblyName,
  refName: 'ctgA',
  start: 0,
  end: 10_000,
}))

function setup(displayConfig: Record<string, unknown>) {
  const env = createTestEnvironment({
    displayConfig,
    extraAssemblyNames: ['other'],
  })
  env.mockRpcCall.mockImplementation(() => new Promise(() => {}))
  const created = env.createDisplay({ displayedRegions: regions })
  created.view.showAllRegions()
  return { ...created, mockRpcCall: env.mockRpcCall }
}

test("a site's genotypes are read on the track's genome", async () => {
  const { mockRpcCall } = setup({
    rows: { sites: [{ field: 'v', locus: 'ctgA:1000', ref: 'A', alt: 'T' }] },
  })
  const read = () =>
    mockRpcCall.mock.calls.find(
      c => c[1] === 'MultiSampleVariantGetSiteGenotypes',
    )
  await waitFor(
    () => {
      expect(read()).toBeDefined()
    },
    { timeout: 5000 },
  )
  const args = read()![2] as { regions: Region[] }
  expect(args.regions.map(r => r.assemblyName)).toEqual(['volvox'])
}, 10_000)
