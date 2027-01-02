import path from 'node:path'

import SnackbarModel from '@jbrowse/core/ui/SnackbarModel'
import { checkAbortSignal } from '@jbrowse/core/util/aborting'
import { destroy, types } from '@jbrowse/mobx-state-tree'
import { when } from 'mobx'

import jobsModelFactory from './indexJobsModel.ts'

import type { TextJobsEntry } from './indexJobsModel.ts'
import type { Instance } from '@jbrowse/mobx-state-tree'
import type { Track } from '@jbrowse/text-indexing-core'

interface RpcArgs {
  signal: AbortSignal
  indexRoot: string
}

const OUT_DIR = '/userData/nameIndices/trix-0123456789abcdef'

// invokeIpc reaches the main process for the userData directory; the RPC that
// would write under it is stubbed too, so a run touches no disk.
jest.mock('./ipc.ts', () => ({
  invokeIpc: jest.fn().mockResolvedValue('/userData'),
}))

const JobsManager = jobsModelFactory()

// the real snackbar, so the toasts a user would see are what these read
function makeSession(
  tracks: Track[],
  edits: Record<string, Partial<Track>> = {},
) {
  return types
    .compose(SnackbarModel(), types.model({}))
    .views(() => ({
      get trackBasesById() {
        return new Map(tracks.map(t => [t.trackId, t]))
      },
      getTrackById(trackId: string) {
        const base = tracks.find(t => t.trackId === trackId)
        return base && { ...base, ...edits[trackId] }
      },
    }))
    .create()
}

type Session = Instance<ReturnType<typeof makeSession>>

const sessions: Session[] = []

// the error paths console.error on purpose; the spies that silence them are
// per-test, so they must not leak into the tests that follow. Destroying the
// session clears a success toast's dismiss timer.
afterEach(() => {
  jest.restoreAllMocks()
  for (const session of sessions.splice(0)) {
    destroy(session)
  }
})

function makeTrack(trackId: string, adapterType: string): Track {
  return {
    trackId,
    name: trackId,
    assemblyNames: ['volvox'],
    adapter: { type: adapterType },
  }
}

function makeEntry(overrides: Partial<TextJobsEntry> = {}): TextJobsEntry {
  return {
    trackId: 't1',
    attributes: ['Name', 'ID'],
    exclude: ['CDS', 'exon'],
    assemblies: ['volvox'],
    ...overrides,
  }
}

function setup({
  tracks = [makeTrack('t1', 'Gff3TabixAdapter')],
  edits = {},
  call = jest.fn().mockResolvedValue(OUT_DIR),
}: {
  tracks?: Track[]
  edits?: Record<string, Partial<Track>>
  call?: jest.Mock
} = {}) {
  const session = makeSession(tracks, edits)
  sessions.push(session)

  // replace-by-index, not a mutation of the found entry, so this fake
  // exercises the identity change the hydration cache (ADR-031) needs to see
  const updateTrackBase = (trackConf: { trackId: string }) => {
    const idx = tracks.findLastIndex(t => t.trackId === trackConf.trackId)
    if (idx !== -1) {
      tracks[idx] = trackConf
    }
  }

  const Root = types
    .model('FakeDesktopRoot', { jobsManager: types.optional(JobsManager, {}) })
    .volatile(() => ({
      jbrowse: {
        rpcManager: { call },
      },
      session,
      updateTrackBase,
    }))
    .actions(self => ({
      setSession(next: Session) {
        self.session = next
      },
    }))

  const root = Root.create({})
  const { jobsManager } = root
  return {
    root,
    jobsManager,
    session,
    call,
    progressToast: () => session.snackbarMessages.find(m => m.progress),
    messages: () => session.snackbarMessages.map(m => m.message),
    drained: () => when(() => jobsManager.jobsQueue.length === 0),
  }
}

// lets a run reach the RPC call it parks on
function flush() {
  return new Promise(resolve => setTimeout(resolve, 0))
}

// an RPC that runs until the test lets it finish
function heldCall() {
  const finishers: (() => void)[] = []
  const call = jest.fn(
    () =>
      new Promise<string>(resolve => {
        finishers.push(() => {
          resolve(OUT_DIR)
        })
      }),
  )
  return {
    call,
    finish: () => {
      finishers.shift()?.()
    },
  }
}

test('the toast turns the worker’s byte counts into a human status', async () => {
  const { call, finish } = heldCall()
  const { jobsManager, progressToast, drained } = setup({ call })
  jobsManager.queueJob(makeEntry())
  await flush()

  jobsManager.reportStatus({
    message: 'Indexing files',
    current: 5000,
    total: 20000,
  })
  expect(progressToast()!.progress).toEqual({
    fraction: 0.25,
    detail: 'Indexing files: 5.0 kB / 20.0 kB',
  })

  // no total yet: report what has been read rather than a bogus denominator,
  // and leave the bar indeterminate
  jobsManager.reportStatus({
    message: 'Indexing files',
    current: 5000,
    total: 0,
  })
  expect(progressToast()!.progress).toEqual({
    fraction: undefined,
    detail: 'Indexing files: 5.0 kB',
  })

  // a plain string is already the message, and carries no fraction
  jobsManager.reportStatus('Sorting and writing index')
  expect(progressToast()!.progress).toEqual({
    fraction: undefined,
    detail: 'Sorting and writing index',
  })

  finish()
  await drained()
})

test('the worker is given the index root and the track, and its directory lands on the conf', async () => {
  const track = {
    ...makeTrack('t1', 'Gff3TabixAdapter'),
    textSearch: { includeTypes: ['gene', 'mRNA'] },
  }
  const tracks = [track]
  const { jobsManager, call, drained } = setup({ tracks })
  jobsManager.queueJob(makeEntry())
  await drained()

  expect(call.mock.calls[0]![2]).toMatchObject({
    indexRoot: path.join('/userData', 'nameIndices'),
    track: { trackId: 't1' },
    policy: { attributes: ['Name', 'ID'], exclude: ['CDS', 'exon'] },
  })
  // re-indexing keeps the track's own indexing policy
  expect(tracks[0]!.textSearch).toMatchObject({
    includeTypes: ['gene', 'mRNA'],
    adapter: {
      ixLocation: { localPath: path.join(OUT_DIR, 'trix', 't1-index.ix') },
    },
  })
})

test('jobs run one at a time, in order, and a finished one’s notice shows over the next one’s progress', async () => {
  const { call, finish } = heldCall()
  const { jobsManager, session, progressToast, messages, drained } = setup({
    tracks: [
      makeTrack('t1', 'Gff3TabixAdapter'),
      makeTrack('t2', 'Gff3TabixAdapter'),
    ],
    call,
  })
  jobsManager.queueJob(makeEntry({ label: 'Volvox genes' }))
  jobsManager.queueJob(makeEntry({ trackId: 't2' }))

  expect(progressToast()).toMatchObject({
    message: 'Indexing Volvox genes',
    progress: { detail: '1 more queued' },
  })

  await flush()
  finish()
  await flush()
  expect(progressToast()!.message).toBe('Indexing t2')
  expect(session.snackbarMessages.at(-1)!.message).toBe(
    'Indexed track Volvox genes',
  )

  finish()
  await drained()
  expect(call).toHaveBeenCalledTimes(2)
  expect(progressToast()).toBeUndefined()
  expect(messages()).toEqual(['Indexed track Volvox genes', 'Indexed track t2'])
})

test('queueing a track that is already running files it once and leaves it running', async () => {
  const { call, finish } = heldCall()
  const { jobsManager, session, drained } = setup({ call })
  jobsManager.queueJob(makeEntry({ label: 'Volvox genes' }))
  jobsManager.queueJob(makeEntry({ label: 'Volvox genes' }))

  expect(jobsManager.jobsQueue).toHaveLength(1)
  expect(session.snackbarMessages).toHaveLength(1)

  await flush()
  finish()
  await drained()
  expect(call).toHaveBeenCalledTimes(1)
})

test('a running track edited since is filed once more, and indexed as edited', async () => {
  const { call, finish } = heldCall()
  const edits: Record<string, Partial<Track>> = {}
  const { jobsManager, drained } = setup({ call, edits })
  jobsManager.queueJob(makeEntry())
  await flush()
  edits.t1 = { adapter: { type: 'Gff3Adapter' } }
  jobsManager.queueJob(makeEntry())
  jobsManager.queueJob(makeEntry())
  expect(jobsManager.jobsQueue).toHaveLength(2)

  finish()
  await flush()
  finish()
  await drained()
  expect(call).toHaveBeenCalledTimes(2)
  expect(call).toHaveBeenLastCalledWith(
    'indexTracksSessionId',
    'TextIndexRpcMethod',
    expect.objectContaining({
      track: expect.objectContaining({ adapter: { type: 'Gff3Adapter' } }),
    }),
  )
})

test('a first index leaves attributes only an edit names to that edit', async () => {
  const tracks = [makeTrack('t1', 'Gff3TabixAdapter')]
  const { jobsManager, drained } = setup({
    tracks,
    edits: { t1: { textSearch: { attributes: ['product'] } } },
  })
  jobsManager.queueJob(makeEntry({ attributes: ['product'] }))
  await drained()
  expect(tracks[0]!.textSearch).toMatchObject({
    adapter: { type: 'TrixTextSearchAdapter' },
  })
  expect(tracks[0]!.textSearch).not.toHaveProperty('attributes')
})

test('a finished job leaves the attributes the track names as they are', async () => {
  const tracks: Track[] = [
    {
      ...makeTrack('t1', 'Gff3TabixAdapter'),
      textSearch: { attributes: ['Name'], excludeTypes: ['gene'] },
    },
  ]
  const { jobsManager, drained } = setup({ tracks })
  jobsManager.queueJob(makeEntry({ attributes: ['product'] }))
  await drained()
  expect(tracks[0]!.textSearch).toMatchObject({
    attributes: ['Name'],
    excludeTypes: ['gene'],
    adapter: { type: 'TrixTextSearchAdapter' },
  })
})

test('a successful run writes the index and says so', async () => {
  const tracks = [makeTrack('t1', 'Gff3TabixAdapter')]
  const originalT1 = tracks[0]
  const { jobsManager, messages, drained } = setup({ tracks })
  jobsManager.queueJob(makeEntry({ label: 'Volvox genes' }))
  await drained()

  expect(messages()).toEqual(['Indexed track Volvox genes'])
  expect(tracks[0]!.textSearch).toBeDefined()
  // replaced, not mutated (ADR-031's hydration cache keys on object identity)
  expect(tracks[0]).not.toBe(originalT1)
  expect(jobsManager.controller).toBeUndefined()
})

test('a track whose adapter cannot be indexed gets no index and says why', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const tracks = [makeTrack('t1', 'BamAdapter')]
  const { jobsManager, session, call, messages, drained } = setup({ tracks })
  jobsManager.queueJob(makeEntry())
  await drained()

  expect(call).not.toHaveBeenCalled()
  expect(tracks[0]!.textSearch).toBeUndefined()
  expect(messages()).toEqual([
    expect.stringContaining('cannot be text-indexed'),
  ])
  expect(session.snackbarMessages[0]!.level).toBe('error')
})

// The run takes minutes, and the track it was indexing can be deleted inside
// them: there is then nothing to write the adapter onto, so saying it
// was indexed named a track that is gone and an .ix nothing points at.
test('a track deleted while the run was going gets no notice', async () => {
  const tracks = [makeTrack('t1', 'Gff3TabixAdapter')]
  const { jobsManager, session, drained } = setup({
    tracks,
    call: jest.fn().mockImplementation(() => {
      tracks.length = 0
      return Promise.resolve(OUT_DIR)
    }),
  })
  jobsManager.queueJob(makeEntry())
  await drained()

  expect(session.snackbarMessages).toHaveLength(0)
})

test('a job naming a since-deleted track is dequeued, not left stuck', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const { jobsManager, session, call, progressToast, drained } = setup({
    tracks: [],
  })
  jobsManager.queueJob(makeEntry())
  await drained()

  // findTrackConfigToIndex throws before the RPC, inside the try, so the job
  // is reported and dequeued rather than holding the head of the queue
  expect(call).not.toHaveBeenCalled()
  expect(progressToast()).toBeUndefined()
  expect(session.snackbarMessages.map(m => m.level)).toEqual(['error'])
})

// "Return to start screen", a session swap and quitting all destroy the root a
// task after detaching it, and detach kills the RPC workers — so a job still
// running lands in its own catch against a tree that is gone. Every line there
// reaches for the session, and the getParent hop behind it throws rather than
// warning, which reached the renderer as an unhandled rejection.
test.each([
  [
    'resolves',
    (resolve: (dir: string) => void) => {
      resolve(OUT_DIR)
    },
  ],
  [
    'rejects',
    (_resolve: (dir: string) => void, reject: (e: unknown) => void) => {
      reject(new Error('worker terminated'))
    },
  ],
])(
  'a run whose tree is destroyed mid-RPC stops rather than throwing (%s)',
  async (_name, release) => {
    let settle: (() => void) | undefined
    const { jobsManager, root, messages } = setup({
      call: jest.fn().mockImplementation(
        () =>
          new Promise<string>((resolve, reject) => {
            settle = () => {
              release(resolve, reject)
            }
          }),
      ),
    })
    const running = jobsManager.runIndexingJob(makeEntry())
    // let runIndexingJob reach the RPC call it is now parked on
    await flush()

    destroy(root)
    settle!()

    await expect(running).resolves.toBeUndefined()
    expect(messages()).toEqual(['Indexing t1'])
  },
)

test('the error notification offers a Retry that runs the job again', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const tracks: Track[] = []
  const { jobsManager, session, call, messages, drained } = setup({ tracks })
  jobsManager.queueJob(makeEntry({ label: 'Volvox genes' }))
  await drained()

  const retry = session.snackbarMessages[0]!.actions!.find(
    a => a.name === 'Retry',
  )!
  session.removeSnackbarEntry(session.snackbarMessages[0])

  tracks.push(makeTrack('t1', 'Gff3TabixAdapter'))
  retry.onClick()
  await drained()

  expect(call).toHaveBeenCalledTimes(1)
  expect(messages()).toEqual(['Indexed track Volvox genes'])
})

test('Cancel on the toast aborts the RPC and reports a cancellation', async () => {
  // the real RPC method checks the signal before it does anything, so the fake
  // has to as well or a cancel looks like a success here and nowhere else
  let pressCancel = () => {}
  const call = jest.fn((_sessionId: string, _method: string, args: RpcArgs) => {
    pressCancel()
    checkAbortSignal(args.signal)
    return Promise.resolve(OUT_DIR)
  })
  const { jobsManager, session, progressToast, drained } = setup({ call })
  pressCancel = () => {
    progressToast()!
      .actions!.find(a => a.name === 'Cancel')!
      .onClick()
  }

  jobsManager.queueJob(makeEntry())
  await drained()

  expect(session.snackbarMessages.map(m => [m.message, m.level])).toEqual([
    ['Cancelled indexing t1', 'info'],
  ])
  expect(jobsManager.controller).toBeUndefined()
})

test('a session swapped in mid-run gets the progress toast, and the old one loses it', async () => {
  const { call, finish } = heldCall()
  const tracks = [makeTrack('t1', 'Gff3TabixAdapter')]
  const { jobsManager, root, session, drained } = setup({ tracks, call })
  jobsManager.queueJob(makeEntry())
  await flush()

  const next = makeSession(tracks)
  sessions.push(next)
  root.setSession(next)
  jobsManager.reportStatus({ message: 'Indexing files', current: 1, total: 2 })

  expect(session.snackbarMessages).toHaveLength(0)
  expect(next.snackbarMessages[0]).toMatchObject({
    message: 'Indexing t1',
    progress: { fraction: 0.5 },
  })

  finish()
  await drained()
  expect(next.snackbarMessages.map(m => m.message)).toEqual([
    'Indexed track t1',
  ])
})

test('a Cancel the worker saw too late is still reported as a cancellation', async () => {
  const tracks = [makeTrack('t1', 'Gff3TabixAdapter')]
  let pressCancel = () => {}
  const call = jest.fn(() => {
    pressCancel()
    return Promise.resolve(OUT_DIR)
  })
  const { jobsManager, session, progressToast, drained } = setup({
    tracks,
    call,
  })
  pressCancel = () => {
    progressToast()!
      .actions!.find(a => a.name === 'Cancel')!
      .onClick()
  }
  jobsManager.queueJob(makeEntry())
  await drained()

  expect(session.snackbarMessages.map(m => m.message)).toEqual([
    'Cancelled indexing t1',
  ])
  expect(tracks[0]!.textSearch).toBeUndefined()
})

test('indexes the track as edited, and writes the index to its base', async () => {
  const textSearch = { attributes: ['Name', 'product'] }
  const { jobsManager, call, session, drained } = setup({
    edits: { t1: { textSearch } },
  })
  jobsManager.queueJob(makeEntry(textSearch))
  await drained()
  expect(call.mock.calls[0][2].track.textSearch).toEqual(textSearch)
  expect(session.trackBasesById.get('t1')).toMatchObject({
    textSearch: { adapter: { type: 'TrixTextSearchAdapter' } },
  })
})
