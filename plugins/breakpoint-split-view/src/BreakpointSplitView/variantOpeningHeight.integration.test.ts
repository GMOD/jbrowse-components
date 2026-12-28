import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'

import type { BreakpointViewModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

interface VariantDisplay {
  adapterSamples: unknown
  drawsGenotypeRows: boolean
  height: number
  samplesUnread: boolean
  colorScales: unknown[]
  setShowGenotypes: (show: boolean) => void
  resizeHeight: (distance: number) => number
  setSources: (sources: { name: string }[], adapterConfig: unknown) => void
  setError: (error?: unknown) => void
  adapterConfig: unknown
}

async function openedIn(viewType: 'BreakpointSplitView' | 'LinearGenomeView') {
  const session = createTestSession()
  session.addAssemblyConf(sequenceAssembly('volvox', { ctgA: 10_000 }))
  session.addTrackConf({
    trackId: 'calls',
    type: 'VariantTrack',
    name: 'calls',
    assemblyNames: ['volvox'],
    adapter: {
      type: 'VcfAdapter',
      vcfLocation: {
        localPath: '/nonexistent.vcf',
        locationType: 'LocalPathLocation',
      },
    },
  })
  const row = { assembly: 'volvox', loc: 'ctgA:1-1000' }
  const lgv =
    viewType === 'LinearGenomeView'
      ? await session.launchView('LinearGenomeView', row)
      : (
          (await session.launchView('BreakpointSplitView', {
            views: [row, row],
          })) as BreakpointViewModel
        ).views[0]!
  await lgv.launchTrack('calls')
  return lgv.tracks[0]!.displays[0] as unknown as VariantDisplay
}

// Before the VCF's samples are listed nothing says whether it has genotype
// rows. A guess taller than the records moves every panel below it.
test('a variant track opens at its least height in a split view until its samples are listed', async () => {
  const display = await openedIn('BreakpointSplitView')
  expect(display.adapterSamples).toBeUndefined()
  expect(display.drawsGenotypeRows).toBe(false)
  expect(display.height).toBe(50)
  display.setShowGenotypes(true)
  expect(display.drawsGenotypeRows).toBe(true)
})

test('a linear genome view holds the height genotype rows open at', async () => {
  const display = await openedIn('LinearGenomeView')
  expect(display.adapterSamples).toBeUndefined()
  expect(display.drawsGenotypeRows).toBe(true)
  expect(display.height).toBeGreaterThan(200)
  // the room is held, and nothing in it claims to be genotypes
  expect(display.samplesUnread).toBe(true)
  expect(display.colorScales).toEqual([])
  // a one-sample callset shrinks once, when its records land
  const { height } = display
  display.setSources([{ name: 'S1' }], display.adapterConfig)
  expect(display.drawsGenotypeRows).toBe(false)
  expect(display.height).toBe(height)
})

test('a cohort in a split view shows its rows once listed, and keeps them through a reread', async () => {
  const display = await openedIn('BreakpointSplitView')
  display.setSources([{ name: 'S1' }, { name: 'S2' }], display.adapterConfig)
  const { height } = display
  expect(display.drawsGenotypeRows).toBe(true)
  expect(height).toBeGreaterThan(200)
  // a listing read off another adapter config is stale until the next lands
  display.setSources([{ name: 'S1' }, { name: 'S2' }], { type: 'Other' })
  expect(display.adapterSamples).toBeUndefined()
  expect(display.drawsGenotypeRows).toBe(true)
  expect(display.height).toBe(height)
})

test('a failed read in a split view leaves its banner the default height', async () => {
  const display = await openedIn('BreakpointSplitView')
  display.setError(new Error('no such file'))
  expect(display.height).toBe(200)
})

test('a cohort dragged with its rows hidden in a split view adds each drag to the last', async () => {
  const display = await openedIn('BreakpointSplitView')
  display.setSources([{ name: 'S1' }, { name: 'S2' }], display.adapterConfig)
  display.setShowGenotypes(false)
  display.resizeHeight(80)
  display.setShowGenotypes(true)
  const { height } = display
  display.setShowGenotypes(false)
  display.resizeHeight(30)
  display.setShowGenotypes(true)
  expect(display.height).toBe(height + 30)
})
