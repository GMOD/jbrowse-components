import { isAlive, types } from '@jbrowse/mobx-state-tree'

import { makeAbortError } from './aborting.ts'
import { installFetch } from './installFetch.ts'
import { createStatusWindow, statusMessageText } from './progress.ts'

import type { FetchContext } from './fetchContext.ts'
import type { RpcStatus } from './progress.ts'

// Direct tests for the one fetch skeleton every fetch in the tree runs on,
// driven here in the shape a *secondary* fetch uses it — HiC's header read and
// the multi-sample sources scan. Each site used to hand-roll these rules and
// each copy was missing a different one, so what is pinned here is the rules —
// latest-wins, the currency-guarded error, the clear at the start, the
// unconditional reload read, the leading edge, the retired status slot —
// rather than any one display's use of them.

const DELAY = 40

// enough for the status window's 100ms throttle to deliver its trailing write
const THROTTLE_SETTLE_MS = 150

interface Deferred {
  promise: Promise<string | undefined>
  resolve: (v: string | undefined) => void
  reject: (e: unknown) => void
}

function deferred(): Deferred {
  let resolve!: (v: string | undefined) => void
  let reject!: (e: unknown) => void
  const promise = new Promise<string | undefined>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

// `setStatusMessage` is an action three steps down the chain, so it is not on
// `self` yet inside the volatile initializer — the same deferral `FetchMixin`
// makes for the same reason.
function writeStatus(self: unknown) {
  return (status: RpcStatus | undefined) => {
    const model = self as {
      setStatusMessage: (s?: RpcStatus) => void
    } & Parameters<typeof isAlive>[0]
    if (isAlive(model)) {
      model.setStatusMessage(status)
    }
  }
}

/**
 * A host carrying exactly the members `FetchSkeletonHost` declares, plus the
 * knobs a test drives it with. Deliberately not a real display: the skeleton
 * takes a duck-typed node, and booting one would put two plugins between each
 * rule and its assertion.
 */
function makeHost(opts?: {
  enabled?: boolean
  keyed?: boolean
  /** the predicate form of the freshness gate: held once its key was committed */
  held?: boolean
}) {
  const Host = types
    .model('PrerequisiteHost', {})
    .volatile(self => ({
      isMinimized: false,
      reloadCounter: 0,
      fetchInert: false,
      enabled: opts?.enabled ?? true,
      /** `keyed` mode: what `prepare` asks for */
      key: 'a',
      error: undefined as unknown,
      statusMessage: undefined as string | undefined,
      statusWindow: createStatusWindow(writeStatus(self)),
      /** every value `commit` has been handed, in order */
      committed: [] as string[],
      /** the pending promise of each `run` call, in order */
      runs: [] as Deferred[],
      contexts: [] as FetchContext[],
      /**
       * How many times the autorun body has reached the `enabled` gate — i.e.
       * how many times it re-ran, whether or not it went on to fetch. The
       * trigger-list rule is about the body re-running, so a decline has to be
       * observable on its own.
       *
       * Inside an object, like the two arrays above: the autorun body is not an
       * action, so a bare `self.bodyRuns += 1` is the write MST protects
       * against, while mutating what a volatile holds is not.
       */
      probe: { bodyRuns: 0, reading: false },
      outgrown: false,
    }))
    .actions(self => ({
      setError(e?: unknown) {
        self.error = e
      },
      setStatusMessage(status?: RpcStatus) {
        self.statusMessage = statusMessageText(status)
      },
      setMinimized(v: boolean) {
        self.isMinimized = v
      },
      setEnabled(v: boolean) {
        self.enabled = v
      },
      setKey(v: string) {
        self.key = v
      },
      outgrow() {
        self.outgrown = true
      },
      reload() {
        self.reloadCounter += 1
      },
    }))
    // its own block: the skeleton's host type names `setError` and
    // `setStatusMessage`, and inside the block that declares them `self` does
    // not carry them yet — the same staging the real mixins use
    .actions(self => ({
      // `afterCreate`, not `afterAttach`: MST fires the latter on attachment to
      // a parent and this host is a root, which a display never is.
      afterCreate() {
        installFetch(self, {
          report: { statusWindow: self.statusWindow },
          gate: () => {
            self.probe.bodyRuns += 1
            return !self.isMinimized && self.enabled
          },
          // this fetch's inputs are the host's alone, so its args are empty —
          // `undefined` is reserved for the decline
          prepare: () => (opts?.keyed || opts?.held ? { key: self.key } : {}),
          // declared only in `keyed` mode, which is the same flag that makes
          // `prepare` return a key — so every other test drives the skeleton
          // with no freshness gate at all, and here the key is always set
          fetchKey: opts?.keyed ? ({ key }) => key! : undefined,
          heldAnswers: opts?.held
            ? ({ key }) =>
                (!self.outgrown || self.probe.reading) &&
                self.committed.includes(key!)
            : undefined,
          run: (_args, ctx) => {
            const d = deferred()
            self.runs.push(d)
            self.contexts.push(ctx)
            return d.promise
          },
          commit: value => {
            self.committed.push(value)
          },
          setError: e => {
            self.setError(e)
          },
          onBegin: () => {
            self.probe.reading = true
          },
          onEnd: () => {
            self.probe.reading = false
          },
          delay: DELAY,
          name: 'TestSecondaryFetch',
        })
      },
    }))
  return Host.create()
}

/** let the leading-edge microtask, and any settled promise, land */
async function flush() {
  for (let i = 0; i < 4; i++) {
    await Promise.resolve()
  }
}

/**
 * let the debounce fire, for the reruns that are no longer on the leading
 * edge — polls the predicate rather than sleeping a fixed multiple of
 * `DELAY`, because a loaded CI runner can push the `setTimeout` well past a
 * small fixed margin
 */
async function settleDebounce(predicate: () => boolean) {
  const deadline = Date.now() + 5000
  while (!predicate()) {
    if (Date.now() > deadline) {
      break
    }
    await new Promise(r => {
      setTimeout(r, DELAY)
    })
  }
}

function silenceErrorLog() {
  return jest.spyOn(console, 'error').mockImplementation(() => {})
}

test('the first run is on the leading edge, not after the debounce', async () => {
  const host = makeHost()
  expect(host.runs).toHaveLength(0)
  await flush()
  expect(host.runs).toHaveLength(1)
})

test('a resolved run commits its value', async () => {
  const host = makeHost()
  await flush()
  host.runs[0]!.resolve('header')
  await flush()
  expect(host.committed).toEqual(['header'])
  expect(host.error).toBeUndefined()
})

test('an undefined result commits nothing, and is not a failure', async () => {
  const host = makeHost()
  await flush()
  host.runs[0]!.resolve(undefined)
  await flush()
  expect(host.committed).toEqual([])
  expect(host.error).toBeUndefined()
})

// HiC's header read had no rotation at all, so two reload-overlapped reads
// committed in whatever order they happened to resolve.
test('a superseded run cannot commit behind the one that replaced it', async () => {
  const host = makeHost()
  await flush()
  host.reload()
  await settleDebounce(() => host.runs.length >= 2)
  expect(host.runs).toHaveLength(2)

  host.runs[1]!.resolve('fresh')
  await flush()
  host.runs[0]!.resolve('stale')
  await flush()

  expect(host.committed).toEqual(['fresh'])
})

// The sources fetch guarded its error publish on liveness but not currency, so
// a superseded run's teardown could overwrite the slot its successor owns.
test("a superseded run's failure does not publish over its successor", async () => {
  const spy = silenceErrorLog()
  const host = makeHost()
  await flush()
  host.reload()
  await settleDebounce(() => host.runs.length >= 2)

  host.runs[0]!.reject(new Error('superseded'))
  await flush()
  expect(host.error).toBeUndefined()

  host.runs[1]!.resolve('fresh')
  await flush()
  expect(host.committed).toEqual(['fresh'])
  expect(host.error).toBeUndefined()
  spy.mockRestore()
})

test('a current run publishes its failure', async () => {
  const spy = silenceErrorLog()
  const host = makeHost()
  await flush()
  host.runs[0]!.reject(new Error('boom'))
  await flush()
  expect(host.error).toEqual(new Error('boom'))
  spy.mockRestore()
})

test('an abort is the ordinary end of a run, not an error', async () => {
  const host = makeHost()
  await flush()
  host.runs[0]!.reject(makeAbortError())
  await flush()
  expect(host.error).toBeUndefined()
})

// The trigger list: `reloadCounter` is read above every gate, so Retry re-runs
// the body from a state where nothing else has moved — which after a failure is
// every state.
test('a reload re-runs the body when nothing else has moved', async () => {
  const spy = silenceErrorLog()
  const host = makeHost()
  await flush()
  host.runs[0]!.reject(new Error('boom'))
  await flush()
  expect(host.error).toBeDefined()

  host.reload()
  await settleDebounce(() => host.runs.length >= 2)
  expect(host.runs).toHaveLength(2)
  spy.mockRestore()
})

// The same rule from the state that actually breaks without it: a run that
// DECLINES rebuilds the autorun's dependency set from the reads it made before
// bailing out, so a `reloadCounter` read below the gate falls out of that set
// and can never wake the body again. Reading it unconditionally, above every
// gate, is what keeps Retry alive on a display that is declining.
test('a reload re-runs a body that declined', async () => {
  const host = makeHost({ enabled: false })
  await flush()
  expect(host.probe.bodyRuns).toBe(1)
  expect(host.runs).toHaveLength(0)

  host.reload()
  await settleDebounce(() => host.probe.bodyRuns >= 2)
  expect(host.probe.bodyRuns).toBe(2)
})

test('the `enabled` gate declines, and flipping it wakes the run', async () => {
  const host = makeHost({ enabled: false })
  await flush()
  expect(host.runs).toHaveLength(0)

  host.setEnabled(true)
  await flush()
  expect(host.runs).toHaveLength(1)
})

test('a minimized host does not run, and expanding wakes it', async () => {
  const host = makeHost()
  host.setMinimized(true)
  await flush()
  expect(host.runs).toHaveLength(0)

  host.setMinimized(false)
  await flush()
  expect(host.runs).toHaveLength(1)
})

// The clear-at-start rule: this runner re-fires on tracked reads that never
// pass through `reload()`'s own clear (un-minimize, an adapter-config edit), so
// a successful re-run must not leave the previous failure's banner standing
// over the result it just committed.
test('a retriggered run clears the previous failure at its start', async () => {
  const spy = silenceErrorLog()
  const host = makeHost()
  await flush()
  host.runs[0]!.reject(new Error('boom'))
  await flush()
  expect(host.error).toBeDefined()

  host.setMinimized(true)
  await flush()
  host.setMinimized(false)
  await settleDebounce(() => host.runs.length >= 2)
  expect(host.runs).toHaveLength(2)
  expect(host.error).toBeUndefined()

  host.runs[1]!.resolve('header')
  await flush()
  expect(host.committed).toEqual(['header'])
  expect(host.error).toBeUndefined()
  spy.mockRestore()
})

// `end()` in the run's `finally`, which the sources fetch had never had:
// `getSources` scans every feature in every region and reports for as long as
// that takes, so a failure partway left its last status standing and the
// background-progress chip rendering off it for good.
test('a failed run retires its status slot', async () => {
  const spy = silenceErrorLog()
  const host = makeHost()
  await flush()
  host.contexts[0]!.statusCallback('scanning')
  expect(host.statusMessage).toBe('scanning')

  host.runs[0]!.reject(new Error('boom'))
  await flush()
  await new Promise(r => {
    setTimeout(r, THROTTLE_SETTLE_MS)
  })
  expect(host.statusMessage).toBeUndefined()
  spy.mockRestore()
})

// The freshness gate, and the reload that has to override it. This is
// FETCH_KEYS.md's law — "a gate on a freshness signal must also be invalidated
// by `reload()`" — held by the skeleton rather than by each host, because every
// layer that left it to the host shipped the dead Retry eventually: arc for the
// global family, and the multi-way synteny display's two dependent fetches,
// whose `prepare` compared a committed key with no `reload()` override to match.

test('a fetch declines args its own commit has already answered', async () => {
  const host = makeHost({ keyed: true })
  await flush()
  host.runs[0]!.resolve('first')
  await settleDebounce(() => host.committed.length > 0)
  expect(host.committed).toEqual(['first'])

  // Force a body re-run through something the gate does NOT read, and assert it
  // reached the gate and stopped. Waiting on the commit's own re-run would not
  // do: `dataCurrent` is what reads the committed key, so a skeleton that never
  // consulted the gate would never track it either, and the body would simply
  // not re-run — a decline and a dead autorun are indistinguishable from the
  // outside unless the trigger is independent of the gate.
  const before = host.probe.bodyRuns
  host.setEnabled(false)
  host.setEnabled(true)
  // one run, not two: the pair of sets lands in a single reaction, and that
  // run sees `enabled` back to true, so it reaches the freshness gate
  await settleDebounce(() => host.probe.bodyRuns > before)
  expect(host.probe.bodyRuns).toBeGreaterThan(before)
  expect(host.runs).toHaveLength(1)
})

test('a change in the args reopens the freshness gate', async () => {
  const host = makeHost({ keyed: true })
  await flush()
  host.runs[0]!.resolve('first')
  await settleDebounce(() => host.committed.length > 0)

  host.setKey('b')
  await settleDebounce(() => host.runs.length > 1)
  expect(host.runs).toHaveLength(2)
})

// The regression, and the whole reason the gate is declared to the skeleton
// instead of written into `prepare`: after a reload the held data is still
// current by every measure the host can see, so a gate the host owns declines,
// and Retry clears the error while nothing refetches.
test('a reload refetches through a freshness gate that is still satisfied', async () => {
  const host = makeHost({ keyed: true })
  await flush()
  host.runs[0]!.resolve('first')
  await settleDebounce(() => host.committed.length > 0)
  expect(host.runs).toHaveLength(1)

  host.reload()
  await settleDebounce(() => host.runs.length > 1)
  expect(host.runs).toHaveLength(2)

  // and the override is spent once: the reload does not leave the gate open
  host.runs[1]!.resolve('second')
  await settleDebounce(() => host.committed.length > 1)
  const before = host.probe.bodyRuns
  host.setEnabled(false)
  host.setEnabled(true)
  await settleDebounce(() => host.probe.bodyRuns > before)
  expect(host.runs).toHaveLength(2)
})

// The stamp is observable, and this is the race that needs it. Zoom A→B issues
// a fetch for B; zoom back to A before B lands, and that re-run rightly declines
// — the data on screen is A's. B then commits over it, and the only thing that
// can wake the autorun to fetch A again is the stamp's own write. A closure
// variable leaves data B under viewport A until the next input moves.
test('a commit that lands after the args moved back wakes the refetch', async () => {
  const host = makeHost({ keyed: true })
  await flush()
  host.runs[0]!.resolve('a-data')
  await settleDebounce(() => host.committed.length > 0)

  host.setKey('b')
  await settleDebounce(() => host.runs.length > 1)
  expect(host.runs).toHaveLength(2)

  host.setKey('a')
  await settleDebounce(() => host.probe.bodyRuns > 2)
  expect(host.runs).toHaveLength(2)

  host.runs[1]!.resolve('b-data')
  await settleDebounce(() => host.runs.length > 2)
  expect(host.committed).toEqual(['a-data', 'b-data'])
  expect(host.runs).toHaveLength(3)
})

// A retry is not spent on a fetch that failed: nothing was committed, so the
// gate is open on its own merits and the next trigger fetches without a second
// reload.
test('a failed fetch leaves the freshness gate open', async () => {
  const spy = silenceErrorLog()
  const host = makeHost({ keyed: true })
  await flush()
  host.runs[0]!.reject(new Error('nope'))
  await settleDebounce(() => host.error !== undefined)
  expect(host.committed).toEqual([])

  host.setKey('b')
  await settleDebounce(() => host.runs.length > 1)
  expect(host.runs).toHaveLength(2)
  spy.mockRestore()
})

// The predicate form is the same gate: a decline on it is a decline, and the
// reload epoch overrides it. What it buys is a "held" that string equality
// cannot spell — here "this key was committed once", for `CoarseTierMixin` "the
// held read contains the viewport".
test('a predicate freshness gate declines, and a reload overrides it', async () => {
  const host = makeHost({ held: true })
  await flush()
  host.runs[0]!.resolve('a')
  await settleDebounce(() => host.committed.length > 0)

  const before = host.probe.bodyRuns
  host.setEnabled(false)
  host.setEnabled(true)
  await settleDebounce(() => host.probe.bodyRuns > before)
  expect(host.runs).toHaveLength(1)

  host.reload()
  await settleDebounce(() => host.runs.length > 1)
  expect(host.runs).toHaveLength(2)

  host.setKey('b')
  await settleDebounce(() => host.runs.length > 2)
  expect(host.runs).toHaveLength(3)
})

// Leaving a committed answer for inputs whose fetch brings nothing back, then
// returning to it. The gate still answers, so without the refetch the failed
// run's banner, or the blank its `onBegin` left, stands with nothing in flight.
describe.each([{ keyed: true }, { held: true }])(
  'going back to the committed inputs (%o)',
  mode => {
    async function committedAThenAskedB() {
      const host = makeHost(mode)
      await flush()
      host.runs[0]!.resolve('a')
      await settleDebounce(() => host.committed.length > 0)
      host.setKey('b')
      await settleDebounce(() => host.runs.length > 1)
      expect(host.runs).toHaveLength(2)
      return host
    }

    async function rewake(host: ReturnType<typeof makeHost>) {
      const before = host.probe.bodyRuns
      host.setEnabled(false)
      host.setEnabled(true)
      await settleDebounce(() => host.probe.bodyRuns > before)
    }

    async function quiet() {
      await new Promise(r => {
        setTimeout(r, DELAY * 5)
      })
    }

    let spy: jest.SpyInstance
    beforeEach(() => {
      spy = silenceErrorLog()
    })
    afterEach(() => {
      spy.mockRestore()
    })

    test('after a failure refetches once and clears the error', async () => {
      const host = await committedAThenAskedB()
      host.runs[1]!.reject(new Error('503'))
      await flush()
      expect(host.error).toBeDefined()

      host.setKey('a')
      await settleDebounce(() => host.runs.length > 2)
      expect(host.runs).toHaveLength(3)
      expect(host.error).toBeUndefined()

      await rewake(host)
      expect(host.runs).toHaveLength(3)

      host.runs[2]!.resolve('a')
      await flush()
      await rewake(host)
      expect(host.runs).toHaveLength(3)
      expect(host.committed).toEqual(['a', 'a'])
    })

    test('after a run that answered undefined refetches', async () => {
      const host = await committedAThenAskedB()
      host.runs[1]!.resolve(undefined)
      await flush()

      host.setKey('a')
      await settleDebounce(() => host.runs.length > 2)
      expect(host.runs).toHaveLength(3)
    })

    test('before the failure lands refetches when it does', async () => {
      const host = await committedAThenAskedB()
      const before = host.probe.bodyRuns
      host.setKey('a')
      await settleDebounce(() => host.probe.bodyRuns > before)
      expect(host.runs).toHaveLength(2)

      host.runs[1]!.reject(new Error('503'))
      await settleDebounce(() => host.runs.length > 2)
      expect(host.runs).toHaveLength(3)
      expect(host.error).toBeUndefined()
    })

    test('failing wherever it is asked waits for Retry', async () => {
      const host = await committedAThenAskedB()
      host.runs[1]!.reject(new Error('503'))
      await quiet()
      expect(host.runs).toHaveLength(2)

      host.setKey('a')
      await settleDebounce(() => host.runs.length > 2)
      host.runs[2]!.reject(new Error('503'))
      await quiet()
      expect(host.runs).toHaveLength(3)
      expect(host.error).toBeDefined()

      host.reload()
      await settleDebounce(() => host.runs.length > 3)
      host.runs[3]!.reject(new Error('503'))
      await quiet()
      expect(host.runs).toHaveLength(4)
    })

    test('after an aborted run fetches nothing', async () => {
      const host = await committedAThenAskedB()
      host.runs[1]!.reject(makeAbortError())
      await flush()

      const before = host.probe.bodyRuns
      host.setKey('a')
      await settleDebounce(() => host.probe.bodyRuns > before)
      await quiet()
      expect(host.runs).toHaveLength(2)
    })

    test("a superseded run's failure leaves the commit after it standing", async () => {
      const host = await committedAThenAskedB()
      host.setKey('c')
      await settleDebounce(() => host.runs.length > 2)
      host.runs[1]!.reject(new Error('superseded'))
      host.runs[2]!.resolve('c')
      await settleDebounce(() => host.committed.length > 1)
      await rewake(host)
      await quiet()
      expect(host.runs).toHaveLength(3)
    })
  },
)

// A gate that waits for its own read declines while it is in flight, so the
// failure wakes it. `CoarseTierMixin` with a pan during the read.
test('a read that keeps failing slowly is not fetched for ever', async () => {
  const spy = silenceErrorLog()
  const host = makeHost({ held: true })
  await flush()
  host.runs[0]!.resolve('a')
  await settleDebounce(() => host.committed.length > 0)
  host.outgrow()
  await settleDebounce(() => host.runs.length > 1)
  expect(host.runs).toHaveLength(2)

  const before = host.probe.bodyRuns
  host.setEnabled(false)
  host.setEnabled(true)
  await settleDebounce(() => host.probe.bodyRuns > before)

  const slowly = () =>
    new Promise(r => {
      setTimeout(r, DELAY * 5)
    })
  for (let i = 1; i < 6; i++) {
    host.runs[i]?.reject(new Error('503'))
    await slowly()
  }
  expect(host.runs).toHaveLength(3)
  spy.mockRestore()
})
