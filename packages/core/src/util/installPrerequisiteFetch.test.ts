import { types } from '@jbrowse/mobx-state-tree'

import {
  installPrerequisiteFetch,
  readFor,
} from './installPrerequisiteFetch.ts'

import type { AdapterRead } from './installPrerequisiteFetch.ts'

const FIRST = { type: 'BigWigAdapter', uri: 'first.bw' }
const SECOND = { type: 'BigWigAdapter', uri: 'second.bw' }

interface Deferred {
  resolve: (v: string) => void
  reject: (e: unknown) => void
}

function makeHost() {
  return types
    .model('PrerequisiteHost', {})
    .volatile(() => ({
      isMinimized: false,
      reloadCounter: 0,
      fetchGeneration: 0,
      fetchInert: false,
      adapterConfig: FIRST as Record<string, unknown>,
      read: undefined as AdapterRead<string> | undefined,
      error: undefined as unknown,
      runs: [] as Deferred[],
    }))
    .actions(self => ({
      setAdapterConfig(config: Record<string, unknown>) {
        self.adapterConfig = config
      },
      // what a pan does to a display showing an error
      lapse() {
        self.error = undefined
        self.fetchGeneration++
      },
      reload() {
        self.error = undefined
        self.reloadCounter++
      },
      setRead(read: AdapterRead<string>) {
        self.read = read
      },
      setError(error?: unknown) {
        self.error = error
      },
    }))
    .actions(self => ({
      afterCreate() {
        installPrerequisiteFetch(self, {
          name: 'TestPrerequisite',
          delay: 0,
          report: { setStatusMessage: () => {} },
          run: () =>
            new Promise<string>((resolve, reject) => {
              self.runs.push({ resolve, reject })
            }),
          commit: read => {
            self.setRead(read)
          },
          setError: error => {
            self.setError(error)
          },
        })
      },
    }))
    .create()
}

async function flush() {
  await new Promise(resolve => setTimeout(resolve, 10))
}

test('an answer is read only while the host holds the adapter config it answers', async () => {
  const host = makeHost()
  await flush()
  host.runs[0]!.resolve('first listing')
  await flush()
  expect(host.read?.adapterConfig).toBe(FIRST)
  expect(readFor(host, host.read)).toBe('first listing')

  host.setAdapterConfig(SECOND)
  expect(readFor(host, host.read)).toBeUndefined()

  await flush()
  const logged = jest.spyOn(console, 'error').mockImplementation(() => {})
  host.runs[1]!.reject(new Error('unreadable'))
  await flush()
  expect(logged).toHaveBeenCalled()
  logged.mockRestore()
  expect(host.error).toBeInstanceOf(Error)
  expect(readFor(host, host.read)).toBeUndefined()

  host.setAdapterConfig(FIRST)
  expect(readFor(host, host.read)).toBe('first listing')
})

test.each(['answers', 'fails'] as const)(
  'a read of a config the display left, which then %s, lands nothing',
  async outcome => {
    const host = makeHost()
    await flush()
    host.runs[0]!.resolve('first listing')
    await flush()

    host.setAdapterConfig(SECOND)
    await flush()
    host.setAdapterConfig({ ...FIRST })
    await flush()
    if (outcome === 'answers') {
      host.runs[1]!.resolve('second listing')
    } else {
      host.runs[1]!.reject(new Error('unreadable'))
    }
    await flush()

    expect(readFor(host, host.read)).toBe('first listing')
    expect(host.error).toBeUndefined()
    expect(host.runs).toHaveLength(2)
  },
)

test('an equal adapter config, as an undo rebuilds one, keeps the answer and reads nothing', async () => {
  const host = makeHost()
  await flush()
  host.runs[0]!.resolve('first listing')
  await flush()

  host.setAdapterConfig({ ...FIRST })
  await flush()
  expect(readFor(host, host.read)).toBe('first listing')
  expect(host.runs).toHaveLength(1)
})

test('a failed read runs again once per lapse of its error, however long the server fails', async () => {
  const logged = jest.spyOn(console, 'error').mockImplementation(() => {})
  const host = makeHost()
  await flush()
  for (const reads of [1, 2, 3]) {
    host.runs.at(-1)!.reject(new Error('HTTP 503'))
    await flush()
    await flush()
    expect(host.runs).toHaveLength(reads)
    expect(host.error).toBeInstanceOf(Error)
    host.lapse()
    await flush()
  }
  logged.mockRestore()
  host.runs.at(-1)!.resolve('listing')
  await flush()
  expect(readFor(host, host.read)).toBe('listing')

  host.lapse()
  await flush()
  expect(host.runs).toHaveLength(4)
})

test('a read in flight is not restarted as the display fetches around it', async () => {
  const host = makeHost()
  await flush()
  host.lapse()
  await flush()
  expect(host.runs).toHaveLength(1)
  host.runs[0]!.resolve('listing')
  await flush()
  expect(readFor(host, host.read)).toBe('listing')
})

test('Retry restarts a read in flight, once', async () => {
  const host = makeHost()
  await flush()
  host.reload()
  await flush()
  expect(host.runs).toHaveLength(2)
  host.runs[0]!.resolve('hung')
  await flush()
  expect(host.read).toBeUndefined()
  host.runs[1]!.resolve('listing')
  await flush()
  host.lapse()
  await flush()
  expect(readFor(host, host.read)).toBe('listing')
  expect(host.runs).toHaveLength(2)
})
