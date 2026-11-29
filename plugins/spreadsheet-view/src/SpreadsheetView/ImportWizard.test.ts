import { types } from '@jbrowse/mobx-state-tree'

import stateModelFactory from './ImportWizard.ts'

const mockFetch = jest.fn((_handle: unknown) =>
  Promise.resolve(new Uint8Array(0)),
)

jest.mock('@jbrowse/core/util/io', () => ({
  openLocation: () => ({
    stat: () => Promise.resolve({ size: 200_000_000 }),
  }),
}))

jest.mock('@jbrowse/core/util', () => ({
  ...jest.requireActual('@jbrowse/core/util'),
  fetchAndMaybeUnzip: (handle: unknown) => mockFetch(handle),
}))

test('a file its size puts over the limit is refused before it downloads', async () => {
  const wizard = types
    .model({ wizard: stateModelFactory() })
    .create({ wizard: {} }, { pluginManager: {} }).wizard
  wizard.setFileSource({ uri: 'huge.vcf', locationType: 'UriLocation' })

  expect(await wizard.import('hg38')).toBeUndefined()
  expect(mockFetch).not.toHaveBeenCalled()
  expect(`${wizard.error}`).toContain('File is too big')
})
