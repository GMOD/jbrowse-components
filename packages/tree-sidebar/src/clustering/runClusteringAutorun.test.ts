import { checkAbortSignal, makeAbortError } from '@jbrowse/core/util/aborting'
import { destroy, types } from '@jbrowse/mobx-state-tree'

import { setupRunClusteringAutorun } from './runClusteringAutorun.ts'

const mockNotifyError = jest.fn()

jest.mock('@jbrowse/core/util', () => ({
  getContainingView: () => ({
    initialized: true,
    assemblyNames: ['volvox'],
    dynamicBlocks: { contentBlocks: [] },
  }),
  getNotificationSink: () => ({ notifyError: mockNotifyError }),
  getRpcHost: () => ({ rpcManager: {} }),
  getSession: () => ({
    assemblyManager: { requireAssembly: async () => ({}) },
  }),
  locStringsToRegions: () => [],
}))

jest.mock('@jbrowse/core/util/tracks', () => ({
  getRpcSessionId: () => 'sessionId',
}))

// the stand-in display sits under no track
jest.mock('@jbrowse/display-kit/foundationView', () => ({
  onTrackAssembly: () => () => true,
}))

// the stand-in display sits in no session, which amendStep writes nothing for
jest.mock('@jbrowse/core/util/TimeTraveller', () => ({
  amendStep: (_node: unknown, write: () => void) => {
    write()
  },
}))

const Display = types
  .model('TestClusteringDisplay', {
    runClustering: types.maybe(types.boolean),
    clusterRegion: types.maybe(types.string),
  })
  .views(() => ({
    get autoClusterReady() {
      return true
    },
  }))
  .actions(self => ({
    setRunClustering(arg?: boolean) {
      self.runClustering = arg
    },
    setClusterRegion(arg?: string) {
      self.clusterRegion = arg
    },
    openStatusStream() {
      return {
        statusCallback: () => {},
        clear: () => {},
      }
    },
  }))

// A run the test opens by hand, so a teardown can land while it is still in
// flight.
function gate() {
  const holder = { open: () => {} }
  const opened = new Promise<void>(resolve => {
    holder.open = resolve
  })
  return {
    opened,
    open: () => {
      holder.open()
    },
  }
}

// The autorun carries `{delay: 500}`, so even its first pass is scheduled.
const settle = (ms = 600) =>
  new Promise<void>(resolve => {
    setTimeout(resolve, ms)
  })

function setup(
  run: Parameters<typeof setupRunClusteringAutorun>[1]['run'],
  snapshot: Parameters<typeof Display.create>[0] = { runClustering: true },
) {
  const model = Display.create(snapshot)
  setupRunClusteringAutorun(model, { name: 'Test', run })
  return model
}

beforeEach(() => {
  mockNotifyError.mockClear()
})

test('clears the trigger once the run finishes', async () => {
  const model = setup(() => Promise.resolve())

  await settle()

  expect(model.runClustering).toBeUndefined()
  expect(model.clusterRegion).toBeUndefined()
})

test('a region alone starts the run', async () => {
  const ran: (string | undefined)[] = []
  const model = setup(
    async () => {
      ran.push(model.clusterRegion)
    },
    { clusterRegion: 'ctgA:1-100' },
  )

  await settle()

  expect(ran).toEqual(['ctgA:1-100'])
  expect(model.clusterRegion).toBeUndefined()
})

test('a region beside runClustering: false starts nothing', async () => {
  const run = jest.fn(() => Promise.resolve())
  setup(run, { runClustering: false, clusterRegion: 'ctgA:1-100' })

  await settle()

  expect(run).not.toHaveBeenCalled()
})

test('aborts the in-flight signal when the display is destroyed mid-run', async () => {
  const g = gate()
  const seen: AbortSignal[] = []
  const wrote: string[] = []
  const model = setup(async ({ signal }) => {
    seen.push(signal)
    await g.opened
    checkAbortSignal(signal)
    wrote.push('setRowOrder')
  })

  await settle()
  expect(seen).toHaveLength(1)

  destroy(model)
  expect(() => {
    checkAbortSignal(seen[0])
  }).toThrow(/aborted/)

  g.open()
  await settle(0)
  expect(wrote).toEqual([])
  expect(mockNotifyError).not.toHaveBeenCalled()
})

test('a request naming another region mid-run is the next run, not cleared by this one', async () => {
  const g = gate()
  const ran: (string | undefined)[] = []
  const model = setup(async () => {
    ran.push(model.clusterRegion)
    await g.opened
  })

  await settle()
  model.setClusterRegion('ctgA:1-100')
  model.setRunClustering(true)
  await settle()
  expect(ran).toEqual([undefined])

  g.open()
  await settle()
  expect(ran).toEqual([undefined, 'ctgA:1-100'])
  expect(model.runClustering).toBeUndefined()
  expect(model.clusterRegion).toBeUndefined()
})

test('a run that drops its result leaves the request for the next run', async () => {
  let runs = 0
  const model = setup(async () => {
    runs++
    if (runs === 1) {
      model.setRunClustering(true)
      throw makeAbortError()
    }
  })
  await settle(1300)
  expect(runs).toBe(2)
  expect(model.runClustering).toBeUndefined()
})

test('a run that always drops its result runs twice, not forever', async () => {
  let runs = 0
  const model = setup(async () => {
    runs++
    throw makeAbortError()
  })
  await settle(2500)
  expect(runs).toBe(2)
  expect(model.runClustering).toBeUndefined()
  expect(mockNotifyError).not.toHaveBeenCalled()
})
