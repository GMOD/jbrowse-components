import { types } from '@jbrowse/mobx-state-tree'

import stateModelFactory from './ImportWizard.ts'

const mockStat = jest.fn(() => Promise.resolve({ size: 14 }))

jest.mock('@jbrowse/core/util/io', () => ({
  openLocation: () => ({ stat: mockStat }),
}))

jest.mock('@jbrowse/core/util', () => ({
  ...jest.requireActual('@jbrowse/core/util'),
  getSession: () => ({
    assemblyManager: { getCanonicalAssemblyName: (name: string) => name },
  }),
  fetchAndMaybeUnzip: () =>
    Promise.resolve(new TextEncoder().encode('chr1\t10\t20\tfeat\n')),
}))

test('an import reads the file whole without asking its size first', async () => {
  const wizard = types
    .model({ wizard: stateModelFactory() })
    .create({ wizard: {} }, { pluginManager: {} }).wizard
  wizard.setFileSource({ uri: 'small.bed', locationType: 'UriLocation' })
  wizard.setFileType('BED')

  expect(await wizard.import('hg38')).toBeDefined()
  expect(mockStat).not.toHaveBeenCalled()
})
