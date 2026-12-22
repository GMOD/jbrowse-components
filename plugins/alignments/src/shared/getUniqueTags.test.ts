import { getUniqueTags } from './getUniqueTags.ts'

const mockCall = jest.fn()

jest.mock('@jbrowse/core/util', () => ({
  ...jest.requireActual('@jbrowse/core/util'),
  getSession: () => ({ rpcManager: { call: mockCall } }),
}))
jest.mock('@jbrowse/core/util/tracks', () => ({
  ...jest.requireActual('@jbrowse/core/util/tracks'),
  getRpcSessionId: () => 'sess',
}))
jest.mock('@jbrowse/display-kit/foundationView', () => ({
  onTrackAssembly: () => () => true,
}))
jest.mock('@jbrowse/plugin-linear-genome-view', () => ({
  containingLgv: () => ({
    bufferedVisibleRegions: [
      { assemblyName: 'hg19', refName: 'chr1', start: 0, end: 10 },
      { assemblyName: 'hg38', refName: 'chr1', start: 0, end: 10 },
      { assemblyName: 'hg19', refName: 'chr2', start: 0, end: 10 },
    ].map((region, displayedRegionIndex) => ({ region, displayedRegionIndex })),
  }),
}))

const self = {
  adapterConfig: { type: 'BamAdapter' },
  readPredicates: [],
  resolvedByteLimit: () => undefined,
}

// A call renames its regions on one genome and refuses a second, so a view
// showing the track on two genomes scans each in its own call
test('a view on two genomes scans each genome in its own call and unions the values', async () => {
  mockCall.mockImplementation((_sessionId, _name, { regions }) =>
    Promise.resolve(
      regions[0].assemblyName === 'hg19' ? ['1', ''] : ['2', '1'],
    ),
  )
  const values = await getUniqueTags({ self, tag: 'HP' })
  expect(
    mockCall.mock.calls.map(c =>
      c[2].regions.map((r: { assemblyName: string; refName: string }) =>
        [r.assemblyName, r.refName].join(':'),
      ),
    ),
  ).toEqual([['hg19:chr1', 'hg19:chr2'], ['hg38:chr1']])
  expect(values).toEqual(['1', '', '2'])
})
