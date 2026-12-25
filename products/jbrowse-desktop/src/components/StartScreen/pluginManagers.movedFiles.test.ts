import { createPluginManager } from './pluginManagers.tsx'

jest.mock('../../makeWorkerInstance.ts', () => ({
  __esModule: true,
  default: () => {},
}))
jest.mock('../../ipc.ts', () => ({
  invokeIpc: (channel: string) =>
    Promise.resolve(channel === 'getGlobalPlugins' ? [] : true),
}))

const session = (host: string) => ({
  assemblies: [
    {
      name: 'hg38',
      sequence: {
        type: 'ReferenceSequenceTrack',
        trackId: 'hg38-ref',
        adapter: { type: 'TwoBitAdapter', uri: `${host}hg38.2bit` },
      },
    },
  ],
  tracks: [
    {
      type: 'QuantitativeTrack',
      trackId: 'signal',
      name: 'Signal',
      assemblyNames: ['hg38'],
      adapter: { type: 'BigWigAdapter', uri: `${host}signal.bw` },
    },
  ],
})

test('a saved session opens on the new address of a host that closed', async () => {
  fetchMock.mockResponse(
    JSON.stringify({
      moved: [{ from: 'https://closed.org/', to: 'https://open.org/' }],
    }),
  )
  const { rootModel } = await createPluginManager(
    session('https://closed.org/'),
  )
  const saved = JSON.stringify(rootModel!.jbrowse)
  expect(saved).toContain('https://open.org/hg38.2bit')
  expect(saved).toContain('https://open.org/signal.bw')
  expect(saved).not.toContain('closed.org')
})
