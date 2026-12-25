import PluginManager from '@jbrowse/core/PluginManager'
import { render, waitFor } from '@testing-library/react'

import corePlugins from '../corePlugins.ts'
import rootModelFactory from '../rootModel/rootModel.ts'
import sessionModelFactory from '../sessionModel/sessionModel.ts'
import JBrowse from './JBrowse.tsx'

jest.mock('../makeWorkerInstance.ts', () => ({
  __esModule: true,
  default: () => {},
}))
jest.mock('../ipc.ts', () => ({
  invokeIpc: jest.fn(() => Promise.resolve()),
}))

test("a config's theme cannot change which elements the app renders", async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {})
  const pluginManager = new PluginManager(corePlugins.map(P => new P()))
  pluginManager.createPluggableElements()
  const root = rootModelFactory({ pluginManager, sessionModelFactory }).create(
    {
      jbrowse: {
        configuration: {
          rpc: { defaultDriver: 'MainThreadRpcDriver' },
          theme: {
            components: {
              MuiSvgIcon: { defaultProps: { component: 'iframe' } },
            },
          },
        },
      },
    },
    { pluginManager },
  )
  pluginManager.setRootModel(root)
  pluginManager.configure()
  root.setSession({ name: 'test' })

  render(<JBrowse pluginManager={pluginManager} />)

  await waitFor(() => {
    expect(document.querySelector('.MuiSvgIcon-root')).toBeTruthy()
  })
  expect(document.querySelector('iframe')).toBeNull()
}, 60000)
