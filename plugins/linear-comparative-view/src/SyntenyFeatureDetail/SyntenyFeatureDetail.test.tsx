import { stateModelFactory } from '@jbrowse/core/BaseFeatureWidget'
import PluginManager from '@jbrowse/core/PluginManager'
import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { types } from '@jbrowse/mobx-state-tree'
import { render } from '@testing-library/react'

import SyntenyFeatureDetail from './SyntenyFeatureDetail.tsx'

import type { SyntenyFeatureDetailModel } from './types.ts'

jest.mock('./LinkToSyntenyView.tsx', () => () => null)

test('prints an identity as the hover does and leaves the assembly to Position', async () => {
  const pluginManager = new PluginManager([])
  const session = types
    .model({
      rpcManager: types.optional(types.frozen(), {}),
      configuration: ConfigurationSchema('test', {}),
      widget: stateModelFactory(pluginManager),
    })
    .create({ widget: { type: 'BaseFeatureWidget' } }, { pluginManager })
  session.widget.setFeatureData({
    uniqueId: 'f1',
    refName: 'chr',
    start: 10,
    end: 40,
    strand: 1,
    assemblyName: 'Sakai',
    identity: 0.9714000225067139,
    mappingQual: 60,
    score: 1234.5,
    mate: { refName: 'chr', start: 5, end: 35, assemblyName: 'CFT073' },
  })
  const { container, findByText } = render(
    <SyntenyFeatureDetail
      model={session.widget as unknown as SyntenyFeatureDetailModel}
    />,
  )
  expect(await findByText('97.1%')).toBeTruthy()
  expect(await findByText('1234.5')).toBeTruthy()
  expect(await findByText('{CFT073}chr:6..35')).toBeTruthy()
  expect(container.textContent).not.toContain('assemblyName')
})
