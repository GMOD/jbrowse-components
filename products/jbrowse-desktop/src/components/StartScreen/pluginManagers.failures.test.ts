import Plugin from '@jbrowse/core/Plugin'

import { invokeIpc } from '../../ipc.ts'
import { createStartScreenPluginManager } from './pluginManagers.tsx'

jest.mock('../../makeWorkerInstance.ts', () => ({
  __esModule: true,
  default: () => {},
}))
jest.mock('../../ipc.ts', () => ({ invokeIpc: jest.fn() }))

const mockDefinition = {
  name: 'BrokenConfigure',
  umdUrl: 'https://example.com/broken.js',
}

class MockBrokenConfigurePlugin extends Plugin {
  name = 'BrokenConfigurePlugin'
  configure() {
    throw new Error('configure read a v4 export')
  }
}

jest.mock('@jbrowse/core/PluginLoader', () => ({
  __esModule: true,
  default: class {
    installGlobalReExports() {
      return this
    }
    loadSettled() {
      return Promise.resolve({
        records: [
          { plugin: MockBrokenConfigurePlugin, definition: mockDefinition },
        ],
        failures: [],
      })
    }
  },
}))

test('the start screen reports a global plugin whose configure() throws', async () => {
  jest.mocked(invokeIpc).mockResolvedValue([mockDefinition])
  const { failures } = await createStartScreenPluginManager()
  expect(failures).toEqual([
    {
      definition: mockDefinition,
      error: expect.objectContaining({
        message: expect.stringMatching(
          /BrokenConfigurePlugin failed while configuring/,
        ),
      }),
    },
  ])
})
