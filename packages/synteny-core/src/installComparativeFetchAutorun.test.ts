// Direct tests for the `installComparativeFetchAutorun` skeleton shared by
// DotplotDisplay and LinearSyntenyDisplay.
//
// The invariant under test is latest-wins: a fetch superseded mid-flight must
// not commit its result, must not clear the loading flags the newer fetch just
// set, and must not raise its error. Both displays used to carry that
// discipline as a hand-written `isCurrent()` in three places (before the
// commit, in the catch, in the finally) plus a paragraph explaining why —
// which is exactly the kind of thing that stays right in one copy and rots in
// the other. Now it lives here, so it is tested here.
//
// The three-phase split is what makes it enforceable: `prepare` is synchronous
// (so its reads are the dependency set), `run` owns every await, and `commit`
// is synchronous and unreachable unless the fetch is still current.

import { types } from '@jbrowse/mobx-state-tree'
import { reactionDependencies } from '@jbrowse/render-core/namedReactions'
import { autorun } from 'mobx'

import { ComparativeFetchMixin } from './ComparativeFetchMixin.ts'
import { comparativeDisplayPhase } from './comparativeReadiness.ts'
import { installComparativeFetchAutorun } from './installComparativeFetchAutorun.ts'

import type { ComparativeFetchContext } from './installComparativeFetchAutorun.ts'
import type { RpcHandles } from '@jbrowse/core/rpc/RpcRegistry'
import type { Instance } from '@jbrowse/mobx-state-tree'

const DELAY = 10

const DEPENDENCIES = [
  'TestDisplay.adapterType',
  'TestDisplay.fetchCanceled',
  'TestDisplay.gated',
  // the freshness gate's stamp
  'TestDisplay.loadedFetchKey',
  'TestDisplay.reloadCounter',
  // the settings axis of `currentFetchKey` probing for the hook
  'TestDisplay.rpcProps?',
  'TestDisplay.viewKey',
  // the skeleton's `isAlive` check
  'alive',
  // a failed run for another key, read by the run that declines
  'failuresElsewhere',
]

const PAINTED = {
  painted: true,
  initPending: false,
  pendingAutoDiagonalize: false,
  renderError: undefined,
  hostMounted: true,
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

// This test's stand-ins for the fetch inputs; the status members and the
// fetch state are the mixin's own.
const TestDisplayBase = types
  .model('TestDisplayBase', { id: types.optional(types.identifier, 'd1') })
  .volatile(() => ({
    // the view input behind `viewSignature` below. Observable, so changing
    // it refires the autorun the way a zoom does.
    viewKey: 'k1',
    // read by prepare below, which the installer runs untracked, so it must
    // NOT refire anything
    geometry: 0,
    gated: false,
    adapterType: 'TestAdapter',
  }))
  .actions(self => ({
    setViewKey(key: string) {
      self.viewKey = key
    },
    setGeometry(n: number) {
      self.geometry = n
    },
    setGated(flag: boolean) {
      self.gated = flag
    },
    setAdapterType(type: string) {
      self.adapterType = type
    },
  }))

// The real `ComparativeFetchMixin`, composed the way both displays compose it,
// rather than hand-rolled volatiles. `isLoading`, `reloadCounter`,
// `fetchCanceled`, `reload()` and `cancelFetchByUser()` are `FetchMixin`'s, so
// the retry and cancel tests below drive the same two actions the overlay's
// buttons do, against the gate the skeleton actually installs — and the
// rotation the cancel stops is the one the skeleton was lent.
const TestDisplay = types
  .compose('TestDisplay', TestDisplayBase, ComparativeFetchMixin())
  .views(self => ({
    get adapterConfig() {
      return { type: self.adapterType }
    },
    // the display's half of the freshness key; `currentFetchKey` pairs it with
    // the settings axis, which carries the adapter, so the installer tracks it.
    // It THROWS while gated, the way both real displays' signatures throw on
    // view geometry before the view is initialized: the installer has to read
    // the key only once `gate` is open, or the first autorun run of every
    // dotplot dies in a reaction error.
    get viewSignature() {
      if (self.gated) {
        throw new Error('width not initialized')
      }
      return self.viewKey
    },
    // overrides the mixin's default-false hook, which the retry check the
    // skeleton installs reads. `gated` is a state this display deliberately
    // does not fetch in, which is exactly what the hook names — so a decline
    // there is not the dead Retry the check hunts for.
    get fetchInert() {
      return self.gated
    },
  }))

// the whole key the installer gates on and stamps, for a given view input:
// `KeyedFetchMixin.currentFetchKey`, whose settings axis carries no `rpcProps`
// because this display declares none
function keyFor(viewKey: string, adapterType = 'TestAdapter') {
  return {
    view: viewKey,
    settings: { rpcProps: undefined, adapterConfig: { type: adapterType } },
  }
}

// isSessionModel duck-types on rpcManager + configuration; that plus
// assemblyManager is the whole session surface the skeleton touches.
// The session sits under a root wrapper because that is the real tree shape.
// It used to be load-bearing for a different reason — getRpcSessionId walked up
// for an `rpcSessionId` but stopped *before* the root, so a session that WAS
// the root threw — which is fixed; the wrapper stays only for realism.
const TestSession = types
  .model('TestSession', {
    display: types.late(() => TestDisplay),
  })
  .volatile(() => ({
    rpcManager: {},
    configuration: {},
    assemblyManager: {},
    rpcSessionId: 'test-session',
  }))

const TestRoot = types.model('TestRoot', {
  session: TestSession,
})

type TestDisplayModel = Instance<typeof TestDisplay>

interface Args {
  geometry: number
}

// Async because the leading edge is a microtask: every test starts from "the
// first run has happened", so a mutation made after it supersedes a fetch in
// flight rather than being coalesced into the first one.
async function setup({
  run,
  prepare,
}: {
  run: (args: Args, ctx: ComparativeFetchContext) => Promise<string>
  prepare?: (display: TestDisplayModel) => Args | undefined
}) {
  const root = TestRoot.create({ session: { display: {} } })
  const { display } = root.session
  // the args of every run that reached a fetch. Not every `prepare` call: the
  // installer's commit stamps `loadedFetchKey`, which the key gate reads, so
  // each commit wakes one body run that declines
  const prepared: Args[] = []
  const committed: { result: string; args: Args }[] = []
  installComparativeFetchAutorun(display, {
    name: 'TestComparativeFetch',
    delay: DELAY,
    gate: () => !display.gated,
    prepare: () =>
      prepare ? prepare(display) : { geometry: display.geometry },
    run: (args, ctx) => {
      prepared.push(args)
      return run(args, ctx)
    },
    commit: (result, args) => {
      committed.push({ result, args })
    },
  })
  await Promise.resolve()
  return { display, prepared, committed }
}

// the first run is leading-edge; every later one waits out `delay`
async function settle() {
  await new Promise(resolve => setTimeout(resolve, DELAY * 6))
}

describe('installComparativeFetchAutorun', () => {
  it('runs the first fetch on the leading edge, without waiting out the debounce', async () => {
    // no timer advanced: `setup` awaits only the microtask the leading edge
    // yields for — see leadingEdgeAutorun
    const { prepared, display } = await setup({
      run: () => new Promise(() => {}),
    })
    expect(prepared).toHaveLength(1)
    expect(display.isLoading).toBe(true)
  })

  it('commits the result and clears the loading flags', async () => {
    const { display, committed } = await setup({
      run: () => Promise.resolve('r1'),
    })
    await settle()
    expect(committed).toEqual([{ result: 'r1', args: { geometry: 0 } }])
    expect(display.isLoading).toBe(false)
    expect(display.statusMessage).toBeUndefined()
  })

  it('skips the fetch entirely when prepare declines', async () => {
    const { display, prepared } = await setup({
      run: () => Promise.resolve('r1'),
      prepare: d => (d.gated ? { geometry: 0 } : undefined),
    })
    expect(prepared).toHaveLength(0)
    // no flags touched, so a declined run can't strand the overlay
    expect(display.isLoading).toBe(false)
  })

  it('re-runs when the key moves, and not on a read prepare made', async () => {
    const { display, prepared } = await setup({
      run: () => Promise.resolve('r1'),
    })
    await settle()
    expect(prepared).toHaveLength(1)

    display.setGeometry(1)
    await settle()
    expect(prepared).toHaveLength(1)

    display.setViewKey('k2')
    await settle()
    expect(prepared).toHaveLength(2)
    expect(prepared[1]).toEqual({ geometry: 1 })
    expect(display.loadedFetchKey).toEqual(keyFor('k2'))
  })

  // The whole trigger list: the skeleton's two user-gesture reads, the
  // display's gate, and the key with its adapter axis. `geometry`, which the
  // default `prepare` reads, is absent.
  it('tracks the counter, the cancel, the gate and the key, and nothing prepare reads', async () => {
    const { display } = await setup({ run: () => Promise.resolve('r1') })
    await settle()
    expect(reactionDependencies(display, 'TestComparativeFetch')).toEqual(
      DEPENDENCIES,
    )
  })

  // `FetchPhases.run` promises nothing it reads is tracked, and `run` being
  // async is not what buys that: it is CALLED synchronously, so its own prefix
  // down to its first `await` runs wherever the caller was — here, inside the
  // autorun's derivation, since the lifecycle is started unawaited. On the LGV
  // side an MST flow hides it; this family has no action to hide behind, so it
  // starts the lifecycle inside `untracked`. Without that, this refetches with
  // identical args on a read `prepare` deliberately never made.
  it('does not track what run reads before its first await', async () => {
    let display: TestDisplayModel | undefined
    const seen: number[] = []
    const { prepared } = await setup({
      // captured here because `run`'s closure needs the display and `setup`
      // fires the first run before it returns one
      prepare: d => {
        display = d
        return { geometry: 0 }
      },
      run: async () => {
        seen.push(display!.geometry)
        await Promise.resolve()
        return 'r1'
      },
    })
    await settle()
    expect(prepared).toHaveLength(1)
    expect(seen).toEqual([0])

    display!.setGeometry(1)
    await settle()

    expect(prepared).toHaveLength(1)
  })

  it('commits against the args its own prepare captured, not the live state', async () => {
    const gate = deferred<string>()
    let n = 0
    const { display, committed } = await setup({
      // the first run lands; the refetch the view move issues stays out, so
      // the stamp below is the first commit's and not the refetch's
      run: () => (n++ === 0 ? gate.promise : new Promise(() => {})),
    })

    // the view moves while the RPC is in flight; the commit must still be
    // stamped with the key the data was fetched for, not the live one
    display.setViewKey('k2')
    gate.resolve('r1')
    await settle()

    expect(committed[0]).toEqual({
      result: 'r1',
      args: { geometry: 0 },
    })
    expect(display.loadedFetchKey).toEqual(keyFor('k1'))
  })

  describe('latest-wins', () => {
    it.each<[string, (gate: ReturnType<typeof deferred<string>>) => void]>([
      [
        'answer',
        gate => {
          gate.resolve('elsewhere')
        },
      ],
      [
        'failure',
        gate => {
          gate.reject(new Error('elsewhere'))
        },
      ],
    ])(
      'drops the %s of a fetch the view came back from',
      async (_name, end) => {
        const elsewhere = deferred<string>()
        let n = 0
        const { display, committed } = await setup({
          run: () => (n++ === 0 ? Promise.resolve('home') : elsewhere.promise),
        })
        await settle()
        display.setViewKey('k2')
        await settle()
        expect(n).toBe(2)

        display.setViewKey('k1')
        end(elsewhere)
        await settle()
        expect(committed.map(c => c.result)).toEqual(['home'])
        expect(display.error).toBeUndefined()
        expect(display.isLoading).toBe(false)
        expect(display.dataCurrent).toBe(true)
        expect(n).toBe(2)
      },
    )

    it('stops a fetch the moment the view is back, and asks again if it leaves', async () => {
      const signals: AbortSignal[] = []
      const { display, prepared } = await setup({
        run: (_args, { signal }) => {
          signals.push(signal)
          return signals.length === 1
            ? Promise.resolve('home')
            : new Promise(() => {})
        },
      })
      await settle()
      const phase = () => comparativeDisplayPhase(display, PAINTED)
      display.setViewKey('k2')
      await settle()
      expect(signals).toHaveLength(2)
      expect(phase()).toBe('loading')

      display.setViewKey('k1')
      expect(signals[1]!.aborted).toBe(true)
      expect(display.isLoading).toBe(false)
      expect(phase()).toBe('ready')

      // away again inside the debounce
      display.setViewKey('k2')
      expect(phase()).toBe('loading')
      await settle()
      expect(prepared).toHaveLength(3)
      expect(signals[2]!.aborted).toBe(false)
      expect(display.isLoading).toBe(true)
    })

    it('does not commit a superseded fetch', async () => {
      const gates = [deferred<string>(), deferred<string>()]
      let n = 0
      const { display, committed } = await setup({
        run: () => gates[n++]!.promise,
      })
      display.setViewKey('k2')
      await settle()
      expect(n).toBe(2)

      // the FIRST fetch resolves last — the ordering the guard exists for
      gates[1]!.resolve('second')
      gates[0]!.resolve('first')
      await settle()

      expect(committed.map(c => c.result)).toEqual(['second'])
    })

    it('does not let a superseded fetch clear the flags the newer one set', async () => {
      const gates = [deferred<string>(), deferred<string>()]
      let n = 0
      const { display } = await setup({ run: () => gates[n++]!.promise })
      display.setViewKey('k2')
      await settle()

      // fetch B is still in flight; A resolving late must leave fetching true
      gates[0]!.resolve('first')
      await settle()
      expect(display.isLoading).toBe(true)

      gates[1]!.resolve('second')
      await settle()
      expect(display.isLoading).toBe(false)
    })

    it('does not let a superseded fetch raise its error', async () => {
      const spy = jest.spyOn(console, 'error').mockImplementation(() => {})
      const gates = [deferred<string>(), deferred<string>()]
      let n = 0
      const { display } = await setup({ run: () => gates[n++]!.promise })
      display.setViewKey('k2')
      await settle()

      gates[0]!.reject(new Error('stale failure'))
      await settle()
      expect(display.error).toBeUndefined()
      expect(spy).not.toHaveBeenCalled()
      spy.mockRestore()
    })
  })

  it('sets the error and clears fetching when the current fetch fails', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {})
    const { display } = await setup({
      run: () => Promise.reject(new Error('boom')),
    })
    await settle()
    expect(display.error).toEqual(new Error('boom'))
    expect(display.isLoading).toBe(false)
    spy.mockRestore()
  })

  it('swallows an abort but still clears fetching', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {})
    const { display } = await setup({
      run: () => Promise.reject(new Error('aborted')),
    })
    await settle()
    // an abort is the one exit neither the commit nor the error path covers;
    // without the finally it strands `isLoading` true forever
    expect(display.error).toBeUndefined()
    expect(display.isLoading).toBe(false)
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })

  it('clears a prior error when the next fetch begins', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {})
    let fail = true
    const { display } = await setup({
      run: () =>
        fail ? Promise.reject(new Error('boom')) : Promise.resolve('r'),
    })
    await settle()
    expect(display.error).toBeDefined()

    fail = false
    display.setViewKey('k2')
    await settle()
    expect(display.error).toBeUndefined()
    spy.mockRestore()
  })
})

// The key gate. `fetchInert` flips on minimize→expand, and every input the
// fetch depends on is unchanged across it, so re-running
// `SyntenyGetFeaturesAndPositions` there is a redundant round trip on the most
// expensive fetch in the product — with the corner spinner over data that is
// already right. The compare is against the mixin's `loadedFetchKey`, the stamp
// `dataCurrent` reads, so the two gates cannot disagree.
test('a gate flip over unchanged inputs re-runs nothing', async () => {
  const { display, prepared, committed } = await setup({
    run: () => Promise.resolve('r1'),
  })
  await settle()
  expect(committed).toHaveLength(1)

  display.setGated(true)
  await settle()
  display.setGated(false)
  await settle()
  expect(prepared).toHaveLength(1)
  expect(committed).toHaveLength(1)
})

// Neither display's `viewSignature` carries an adapter term, so
// `currentFetchKey` adds one. Gate on the display's half alone and an adapter
// edited in the config editor wakes the autorun straight into a decline: the
// editor silently stops refetching. And the stamp carries the same axis, so
// `dataCurrent` cannot call the plot fetched against the old adapter current.
test('an adapter edit refetches over an unchanged display key', async () => {
  const { display, committed } = await setup({
    run: () => Promise.resolve('r1'),
  })
  await settle()
  expect(committed).toHaveLength(1)
  expect(display.loadedFetchKey).toEqual(keyFor('k1'))

  display.setAdapterType('EditedAdapter')
  expect(display.loadedFetchKey).not.toEqual(keyFor('k1', 'EditedAdapter'))
  await settle()
  expect(committed).toHaveLength(2)
  expect(display.loadedFetchKey).toEqual(keyFor('k1', 'EditedAdapter'))
})

// The retry contract for the comparative displays. After an error every fetch
// input is unchanged, so `prepare` recomputes the same key and nothing refires
// the autorun — which is why clearing the error alone would leave the banner's
// Retry a button that does nothing, and why the counter is read unconditionally
// rather than inside any display's `prepare`.
test('reload() refires the fetch with no input change', async () => {
  const spy = jest.spyOn(console, 'error').mockImplementation(() => {})
  let attempt = 0
  const { display, prepared } = await setup({
    run: () => {
      attempt += 1
      return attempt === 1
        ? Promise.reject(new Error('PAF 404'))
        : Promise.resolve('ok')
    },
  })
  await settle()
  expect(`${display.error}`).toContain('PAF 404')
  expect(prepared).toHaveLength(1)

  display.reload()
  await settle()

  expect(prepared).toHaveLength(2)
  expect(display.error).toBeUndefined()
  spy.mockRestore()
})

test('reload() refires even while the gate is closed, so the wake chain holds', async () => {
  // A shut `gate` still records its reads as dependencies; the counter is read
  // BEFORE that bail-out, so a reload during a gated state is not swallowed.
  const { display, prepared } = await setup({
    run: () => Promise.resolve('ok'),
  })
  await settle()
  expect(prepared).toHaveLength(1)

  display.setGated(true)
  await settle()
  expect(prepared).toHaveLength(1)

  display.reload()
  await settle()
  expect(prepared).toHaveLength(1) // still gated: reload does not bypass the gate
  // the display's gate is the skeleton's `gated` outcome, not a dead Retry
  expect(takeContractReports()).toEqual([])

  display.setGated(false)
  await settle()
  expect(prepared).toHaveLength(2)
})

// The retry check the skeleton installs, which this family shipped a Retry
// button without. Its `reloadCounter` read guarantees the autorun re-RUNS, never
// that the run reaches a fetch — and after a failure every fetch input is
// unchanged, which is precisely when the button is dead.
test('a reload the gate does not clear is reported as a dead button', async () => {
  const { display, prepared } = await setup({
    run: () => Promise.resolve('ok'),
    // declines on something `reload()` does not touch, and does NOT say
    // `fetchInert` — the shape the check exists for
    prepare: d => (d.geometry > 0 ? undefined : { geometry: 0 }),
  })
  await settle()
  expect(prepared).toHaveLength(1)
  expect(takeContractReports()).toEqual([])

  display.setGeometry(1)
  display.reload()
  await settle()

  expect(prepared).toHaveLength(1)
  expect(takeContractReports().join('\n')).toMatch(/Retry is a dead button/)
})

// The cancel half, which these two displays were the only ones without. Every
// assertion here is about one of the three things a cancel has to be: it stops
// the work, it survives the next input change, and it is not a one-way door.
describe('the user cancel', () => {
  it('stops the in-flight RPC and drops its result', async () => {
    let signal: AbortSignal | undefined
    const gate = deferred<string>()
    const { display, committed } = await setup({
      run: (_args, ctx) => {
        signal = ctx.signal
        return gate.promise
      },
    })
    expect(display.isLoading).toBe(true)

    display.cancelFetchByUser()

    // the worker's half: the signal the RPC is holding is signalled, which is
    // the only thing that stops the reads still in flight
    expect(signal!.aborted).toBe(true)
    expect(display.fetchCanceled).toBe(true)
    // the run's `finally` writes `isLoading` only while its own guard is
    // open, and the cancel closed it — so nothing but the cancel itself ever
    // will
    expect(display.isLoading).toBe(false)

    // and the display's half: a fetch the user stopped watching must not
    // commit when it lands. Without the stop above it still would — nothing
    // else rotates the signal, so `isCurrent()` would stay true and the plot
    // would appear over a cancelled load.
    gate.resolve('late')
    await settle()
    expect(committed).toEqual([])
    expect(display.isLoading).toBe(false)
  })

  it('is durable: an input change does not restart the load', async () => {
    const { display, prepared } = await setup({
      run: () => Promise.resolve('r1'),
    })
    await settle()
    expect(prepared).toHaveLength(1)

    display.cancelFetchByUser()
    await settle()

    // the zoom/pan that would refetch on any other run
    display.setViewKey('k2')
    await settle()
    expect(prepared).toHaveLength(1)

    // …and it does not lapse on its own either, however long the debounce runs
    await settle()
    expect(prepared).toHaveLength(1)
    expect(display.fetchCanceled).toBe(true)
  })

  it('reload() reopens the gate — the read order that keeps Retry alive', async () => {
    // The trap: the gate closes, so a body that returned before reading
    // `reloadCounter` would drop the one observable that can reopen it, and
    // Cancel would leave a Retry button that does nothing for the rest of the
    // session. Both reads are above the gate for that reason.
    const gates = [deferred<string>(), deferred<string>()]
    let n = 0
    const { display, prepared, committed } = await setup({
      run: () => gates[n++]!.promise,
    })
    display.cancelFetchByUser()
    await settle()
    expect(prepared).toHaveLength(1)

    display.reload()
    await settle()

    expect(display.fetchCanceled).toBe(false)
    expect(prepared).toHaveLength(2)
    gates[1]!.resolve('after retry')
    await settle()
    expect(committed.map(c => c.result)).toEqual(['after retry'])
  })

  // The phase a readiness reader sees over the same sequence: `canceled` until
  // Retry however the view moves, then through `loading` to `ready`.
  it('reads canceled until Retry, then loading, then ready', async () => {
    const gates = [deferred<string>(), deferred<string>()]
    let n = 0
    const { display } = await setup({ run: () => gates[n++]!.promise })
    const seen: string[] = []
    const dispose = autorun(() => {
      const phase = comparativeDisplayPhase(display, PAINTED)
      if (seen.at(-1) !== phase) {
        seen.push(phase)
      }
    })
    await settle()
    expect(display.isLoading).toBe(true)

    display.cancelFetchByUser()
    display.setViewKey('k2')
    await settle()
    await settle()
    expect(comparativeDisplayPhase(display, PAINTED)).toBe('canceled')

    display.reload()
    await settle()
    expect(comparativeDisplayPhase(display, PAINTED)).toBe('loading')
    gates[1]!.resolve('after retry')
    await settle()
    expect(seen).toEqual(['loading', 'canceled', 'loading', 'ready'])
    dispose()
  })

  // The skip is a foundation gate, not the display's own decline, so it
  // consumes an outstanding `reloadCounter` bump without reporting one — the
  // gate the contract check would otherwise call a dead Retry. `gated` is the
  // outcome that says so; the run-wide gate in config/jest/contractGate.js is
  // what fails this test if it ever says `declined` instead.
  it('a run the cancel skipped is not reported as a dead Retry', async () => {
    const { display, prepared } = await setup({
      run: () => new Promise(() => {}),
    })
    await settle()
    expect(prepared).toHaveLength(1)

    // Retry and then Cancel again inside one debounce window, which is the one
    // sequence that puts an outstanding reload bump and a skipped run on the
    // same autorun pass — a user clicking both, or clicking Retry on a load
    // they immediately think better of.
    display.reload()
    display.cancelFetchByUser()
    await settle()

    expect(prepared).toHaveLength(1)
    // redundant with the run-wide gate, which fails this test on any report;
    // here to say which report is the one being ruled out
    expect(takeContractReports()).toEqual([])
  })
})

test('going back to the committed key after a failure refetches it', async () => {
  const spy = jest.spyOn(console, 'error').mockImplementation(() => {})
  let fail = false
  const { display, prepared } = await setup({
    run: () =>
      fail ? Promise.reject(new Error('PAF 503')) : Promise.resolve('ok'),
  })
  await settle()

  fail = true
  display.setViewKey('k2')
  await settle()
  expect(`${display.error}`).toContain('PAF 503')
  expect(prepared).toHaveLength(2)

  fail = false
  display.setViewKey('k1')
  await settle()
  expect(prepared).toHaveLength(3)
  expect(display.error).toBeUndefined()
  expect(display.dataCurrent).toBe(true)
  spy.mockRestore()
})

// the rename ahead of the first request downloads a plain PAF whole
test('Cancel stops the refName load the rename waits on', async () => {
  let loadSignal: AbortSignal | undefined
  const { display } = await setup({
    run: async (_args, ctx) => {
      Object.assign(ctx.assemblyManager, {
        requireAssembly: async () => ({
          getRefNamesForAdapter: (_conf: unknown, opts: RpcHandles) => {
            loadSignal = opts.signal
            return new Promise(() => {})
          },
        }),
      })
      await ctx.rename([
        { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 100 },
      ])
      return 'r1'
    },
  })
  await settle()
  expect(loadSignal?.aborted).toBe(false)
  display.cancelFetchByUser()
  expect(loadSignal?.aborted).toBe(true)
})
