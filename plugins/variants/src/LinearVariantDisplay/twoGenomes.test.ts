import { setConf } from '@jbrowse/core/configuration'
import { getContainingTrack } from '@jbrowse/core/util'
import { waitFor } from '@testing-library/react'

import { cellDataOf } from '../shared/cellData.fixture.ts'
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

function setup(
  displayConfig: Record<string, unknown>,
  displayedRegions = regions,
) {
  const env = createTestEnvironment({
    displayConfig,
    extraAssemblyNames: ['other'],
  })
  env.mockRpcCall.mockImplementation(() => new Promise(() => {}))
  const created = env.createDisplay({ displayedRegions })
  created.view.showAllRegions()
  return { ...created, mockRpcCall: env.mockRpcCall }
}

test('a column is tied to its variant on its own genome', () => {
  const { display, view } = setup({ variantLayout: 'columns' })
  display.setCellData(
    cellDataOf({
      simplifiedFeatures: [
        {
          id: 'v1',
          data: { start: 1000, end: 1001, refName: 'ctgA', name: 'v1' },
        },
      ],
    }),
  )
  const own = view.dynamicBlocks.contentBlocks.find(
    (b: { assemblyName: string }) => b.assemblyName === 'volvox',
  )!
  expect(display.connectorCoordsByColumn[0]!.gx).toBeGreaterThan(
    own.offsetPx - view.offsetPx,
  )
})

test('a column of a track naming both genomes is tied to whichever shows its contig', () => {
  const [other, volvox] = regions
  const { display } = setup({ variantLayout: 'columns' }, [
    other!,
    { ...volvox!, refName: 'ctgB' },
  ])
  setConf(getContainingTrack(display).configuration, 'assemblyNames', [
    'other',
    'volvox',
  ])
  display.setCellData(
    cellDataOf({
      simplifiedFeatures: [
        {
          id: 'v1',
          data: { start: 1000, end: 1001, refName: 'ctgB', name: 'v1' },
        },
      ],
    }),
  )
  expect(display.connectorCoordsByColumn[0]).toBeDefined()
})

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
