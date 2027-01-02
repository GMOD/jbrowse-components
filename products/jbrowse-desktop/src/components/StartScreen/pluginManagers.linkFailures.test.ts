import { invokeIpc } from '../../ipc.ts'
import { openLaunchPlan, openSpecLink } from './pluginManagers.tsx'

import type { DesktopRootModel } from '../../rootModel/rootModel.ts'
import type PluginManager from '@jbrowse/core/PluginManager'

jest.mock('../../makeWorkerInstance.ts', () => ({
  __esModule: true,
  default: () => {},
}))
jest.mock('../../ipc.ts', () => ({ invokeIpc: jest.fn() }))
jest.mock('./fetchConfig.ts', () => ({
  fetchConfig: async () => ({
    assemblies: [
      {
        name: 'volvox',
        sequence: {
          type: 'ReferenceSequenceTrack',
          trackId: 'volvox_refseq',
          adapter: {
            type: 'FromConfigSequenceAdapter',
            features: [
              { refName: 'ctgA', uniqueId: 'a', start: 0, end: 4, seq: 'acgt' },
            ],
          },
        },
      },
    ],
    plugins: [{ name: 'Broken', umdUrl: 'https://example.com/broken.js' }],
    configuration: { rpc: { defaultDriver: 'MainThreadRpcDriver' } },
  }),
}))
jest.mock('@jbrowse/core/PluginLoader', () => ({
  __esModule: true,
  default: class {
    definitions: unknown[]
    constructor(mockDefinitions: unknown[]) {
      this.definitions = mockDefinitions
    }
    installGlobalReExports() {
      return this
    }
    async loadSettled() {
      return {
        records: [],
        failures: this.definitions.map(definition => ({
          definition,
          error: new Error('404'),
        })),
      }
    }
  },
}))

const BROKEN = expect.stringMatching(/^Plugin Broken.* failed to load or start/)

function answerIpc(getGlobalPlugins: () => Promise<unknown[]>) {
  jest
    .mocked(invokeIpc)
    .mockImplementation((async (channel: string) =>
      channel === 'getGlobalPlugins'
        ? getGlobalPlugins()
        : channel === 'newAutosavePath'
          ? '/autosaves/new.json'
          : true) as typeof invokeIpc)
}

beforeEach(() => {
  fetchMock.mockResponse(JSON.stringify({ moved: [] }))
  jest.spyOn(console, 'error').mockImplementation(() => {})
  answerIpc(async () => [])
})
afterEach(() => {
  jest.restoreAllMocks()
})

function messages({ rootModel }: PluginManager) {
  return (rootModel as DesktopRootModel).session!.snackbarMessages.map(
    m => m.message,
  )
}

const config = 'https://example.com/config.json'

test.each([
  ['with a location', `&assembly=volvox&loc=ctgA:1-4`],
  ['with only a config', ''],
])('a link %s says once which plugin did not load', async (_what, query) => {
  const pluginManager = await openSpecLink(
    `https://jbrowse.org/code/jb2/main/?config=${config}${query}`,
  )
  expect(messages(pluginManager)).toEqual([BROKEN])
})

test('a link with a location says the global plugin list could not be read', async () => {
  answerIpc(async () => {
    throw new Error('EACCES')
  })
  const pluginManager = await openSpecLink(
    `https://jbrowse.org/code/jb2/main/?config=${config}&assembly=volvox&loc=ctgA:1-4`,
  )
  expect(messages(pluginManager)).toEqual([
    BROKEN,
    expect.stringContaining('global plugin list could not be read'),
  ])
})

test('a command line says which plugin did not load', async () => {
  const pluginManager = await openLaunchPlan({
    type: 'LinearGenomeView',
    config,
    assemblyName: 'volvox',
    loc: 'ctgA:1-4',
    tracks: [],
    show: [],
    view: {},
    unapplied: [],
  })
  expect(messages(pluginManager)).toEqual([BROKEN])
})
