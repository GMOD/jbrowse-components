import { loadPluginManager } from './pluginManagers.tsx'

import type { DesktopRootModel } from '../../rootModel/rootModel.ts'

jest.mock('../../makeWorkerInstance.ts', () => ({
  __esModule: true,
  default: () => {},
}))

const mockLoadSession = jest.fn()
jest.mock('../../ipc.ts', () => ({
  invokeIpc: async (channel: string) =>
    channel === 'getGlobalPlugins'
      ? []
      : channel === 'loadSession'
        ? mockLoadSession()
        : channel === 'newAutosavePath'
          ? '/autosaves/new.json'
          : true,
}))

const file = '/home/me/work.jbrowse'

const track = (trackId: string) => ({
  type: 'FeatureTrack',
  configuration: trackId,
  displays: [{ type: 'LinearBasicDisplay' }],
})

async function open(openTracks: string[], id?: string, sessionPath = file) {
  mockLoadSession.mockResolvedValue({
    sessionPath,
    snap: {
      assemblies: [
        {
          name: 'volvox',
          sequence: {
            type: 'ReferenceSequenceTrack',
            trackId: 'volvox_refseq',
            adapter: { type: 'FromConfigSequenceAdapter', features: [] },
          },
        },
      ],
      tracks: [
        {
          type: 'FeatureTrack',
          trackId: 'genes',
          name: 'genes',
          assemblyNames: ['volvox'],
        },
      ],
      defaultSession: {
        ...(id ? { id } : {}),
        name: 'work',
        views: [
          { type: 'LinearGenomeView', tracks: openTracks.map(t => track(t)) },
        ],
      },
    },
  })
  const pm = await loadPluginManager(file)
  const rootModel = pm.rootModel as DesktopRootModel
  const { session, sessionPath: savesTo } = rootModel
  return { rootModel, session: session!, savesTo }
}

beforeEach(() => {
  fetchMock.mockResponse(JSON.stringify({ moved: [] }))
  jest.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  jest.restoreAllMocks()
})

test('a session file that opens whole saves to itself', async () => {
  const { session, savesTo } = await open(['genes'], 'saved')
  expect(session.id).toBe('saved')
  expect(session.name).toBe('work')
  expect(savesTo).toBe(file)
})

test.each(['saved', undefined])(
  'a session file with the id %p that loses a track opens as a copy saved elsewhere',
  async id => {
    const { session, savesTo } = await open(['genes', 'gone'], id)
    expect(session.name).toBe('work (copy)')
    expect(savesTo).toBe('/autosaves/new.json')
    expect(session.snackbarMessages.map(m => m.message)).toEqual([
      'Removed 1 track that could not be loaded: gone. The original is kept, and this is a copy of it',
    ])
  },
)

test('a config whose default session loses a track opens it under its own name', async () => {
  const { session, savesTo } = await open(
    ['genes', 'gone'],
    'pasted',
    '/autosaves/fresh.json',
  )
  expect(session.name).toBe('work')
  expect(savesTo).toBe('/autosaves/fresh.json')
  expect(session.snackbarMessages.map(m => m.message)).toEqual([
    'Removed 1 track that could not be loaded: gone',
  ])
})

test('a session set while another is open says nothing of an original', async () => {
  const { rootModel } = await open(['genes'], 'saved')
  const saved = {
    id: 'saved',
    name: 'work',
    views: [{ type: 'LinearGenomeView', tracks: [track('gone')] }],
  }
  rootModel.setSession(saved)
  expect(rootModel.session!.name).toBe('work')
  expect(rootModel.sessionPath).toBe(file)
  expect(rootModel.session!.snackbarMessages.map(m => m.message)).toEqual([
    'Removed 1 track that could not be loaded: gone',
  ])
})
