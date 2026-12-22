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
  scanFetchedRegions: async (
    _self: unknown,
    scan: (regions: unknown[]) => unknown,
    merge: (answers: unknown[]) => unknown,
  ) =>
    merge(
      await Promise.all(
        ['hg19', 'hg38'].map(assemblyName => scan([{ assemblyName }])),
      ),
    ),
}))

const self = {
  adapterConfig: { type: 'BamAdapter' },
  readPredicates: [],
  resolvedByteLimit: () => undefined,
}

test("the genomes' values are one list", async () => {
  mockCall.mockImplementation((_sessionId, _name, { regions }) =>
    Promise.resolve(
      regions[0].assemblyName === 'hg19' ? ['1', ''] : ['2', '1'],
    ),
  )
  expect(await getUniqueTags({ self, tag: 'HP' })).toEqual(['1', '', '2'])
})
