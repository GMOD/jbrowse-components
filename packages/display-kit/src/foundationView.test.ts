import { scanFetchedRegions } from './foundationView.ts'

import type { Region } from '@jbrowse/core/util'

const region = (assemblyName: string, refName: string): Region => ({
  assemblyName,
  refName,
  start: 0,
  end: 10,
})
const mockRegions = [
  region('hg19', 'chr1'),
  region('hg38', 'chr1'),
  region('mm39', 'chr1'),
  region('hg19', 'chr2'),
]

jest.mock('@jbrowse/core/util/mstUtils', () => ({
  getContainingTrack: () => ({ configuration: {} }),
  getContainingView: () => ({
    bufferedVisibleRegions: mockRegions.map((region, displayedRegionIndex) => ({
      region,
      displayedRegionIndex,
    })),
  }),
  getSession: () => ({ assemblyManager: undefined }),
}))
jest.mock('@jbrowse/core/util/tracks', () => ({
  getConfAssemblyNamesOrNone: () => ['hg19', 'hg38'],
  onAssemblies: (names: string[]) => (name: string) => names.includes(name),
}))

const names = async (regions: Region[]) =>
  regions.map(r => `${r.assemblyName}:${r.refName}`)
const join = (answers: string[][]) => answers.map(a => a.join(' ')).join(' | ')

test("a scan reads the fetched regions, a call for each of the track's genomes", async () => {
  expect(await scanFetchedRegions({}, names, join)).toBe(
    'hg19:chr1 hg19:chr2 | hg38:chr1',
  )
})

test("one genome's refusal is the scan's", async () => {
  const refused = { regionTooLarge: true, bytes: 5 } as const
  expect(
    await scanFetchedRegions(
      {},
      async regions =>
        regions[0]!.assemblyName === 'hg38' ? refused : names(regions),
      join,
    ),
  ).toBe(refused)
})
