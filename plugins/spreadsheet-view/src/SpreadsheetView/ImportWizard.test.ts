import { types } from '@jbrowse/mobx-state-tree'

import stateModelFactory from './ImportWizard.ts'

const mockFetch = jest.fn((_handle: unknown) =>
  Promise.resolve(new TextEncoder().encode('chr1\t10\t20\tfeat\n')),
)
const mockStat = jest.fn(() => Promise.resolve({ size: 200_000_000 }))

jest.mock('@jbrowse/core/util/io', () => ({
  openLocation: () => ({
    stat: () => mockStat(),
  }),
}))

jest.mock('@jbrowse/core/util', () => ({
  ...jest.requireActual('@jbrowse/core/util'),
  fetchAndMaybeUnzip: (handle: unknown) => mockFetch(handle),
}))

function makeWizard(uri: string) {
  const wizard = types
    .model({ wizard: stateModelFactory() })
    .create({ wizard: {} }, { pluginManager: {} }).wizard
  wizard.setFileSource({ uri, locationType: 'UriLocation' })
  return wizard
}

beforeEach(() => {
  mockFetch.mockClear()
})

test('a file its size puts over the limit is refused before it downloads', async () => {
  const wizard = makeWizard('huge.vcf')

  expect(await wizard.import('hg38')).toBeUndefined()
  expect(mockFetch).not.toHaveBeenCalled()
  expect(`${wizard.error}`).toContain('File is too big')
})

test('a file whose size the server will not say is downloaded and loaded', async () => {
  mockStat.mockRejectedValueOnce(new Error('HEAD not allowed'))
  const wizard = makeWizard('small.bed')
  wizard.setFileType('BED')

  expect(await wizard.import('hg38')).toBeDefined()
  expect(mockFetch).toHaveBeenCalled()
  expect(wizard.error).toBeUndefined()
})
