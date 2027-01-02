import { stageByteEstimate } from '@jbrowse/display-test-utils'
import { applySnapshot, getSnapshot } from '@jbrowse/mobx-state-tree'
import { reactionDependencies } from '@jbrowse/render-core/namedReactions'
import { waitFor } from '@testing-library/react'

import { createPerRegionTestEnvironment } from './testEnv.ts'

import type { LinearGenomeViewModel } from '../LinearGenomeView/model.ts'
import type { PerRegionTestDisplay } from './testEnv.ts'

// The half `planRegionFetch` cannot express: which reads MobX tracks.
//
// `planRegionFetch.test.ts` pins the decision — given these inputs, fetch this
// region set. These pin the wiring: that the autorun re-runs when it should,
// stays asleep when it should, and that the four autoruns clear what they say
// they clear. The distinction matters because a wrong dependency set is
// invisible to any test of the decision: the body stays correct and simply
// never runs again.
//
// A real display in a real view, not a mock, for the reason the shared harness
// exists — `afterAttach` runs, so these test the installer that shipped rather
// than a transcription of it. The display is the smallest one that composes the
// foundation (`testEnv.ts`), so nothing here is a plugin's behavior.

jest.setTimeout(30_000)

// ON A FAKE CLOCK, because what every case here waits for is a debounce and
// nothing else. `leadingEdgeAutorun` arms `setTimeout(run, 600)` and the
// harness's own fetch delay is another one, so advancing the clock runs exactly
// what elapsing would have run — 50.4s of a suite that spent all of it idle,
// against 2.3s. The counts are unchanged and so is what a sabotage catches:
// dropping the `fetchGeneration` read fails the same three cases either way.
beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.useRealTimers()
})

const POLL_MS = 200
// 4 quiet polls span 800ms, comfortably past the 600ms FetchVisibleRegions
// debounce, so "no further fetch" is a settled answer rather than a race the
// debounce happened to win.
const QUIET_POLLS = 4

// FetchMixin logs a failed fetch through console.error, which the jest console
// shim otherwise prints. The two tests that fail a fetch on purpose expect it.
function expectFetchErrorLogged() {
  const spy = jest.spyOn(console, 'error').mockImplementation(() => {})
  return () => {
    expect(spy).toHaveBeenCalled()
    spy.mockRestore()
  }
}

function setup(opts?: Parameters<typeof createPerRegionTestEnvironment>[0]) {
  const env = createPerRegionTestEnvironment(opts)
  const created = env.createDisplay() as {
    display: PerRegionTestDisplay
    view: LinearGenomeViewModel
    track: {
      setMinimized: (flag: boolean) => void
      configuration: {
        adapter: { setSlot: (name: string, value: unknown) => void }
      }
    }
  }
  return { ...env, ...created }
}

/**
 * Wait until the display stops fetching and stays stopped, then answer how many
 * fetches it has issued in total. Polling for quiet rather than sleeping a fixed
 * span: a sleep long enough to pass is also long enough to hide a late fetch
 * cycle satisfying the assertion by accident.
 *
 * The poll advances the fake clock, so `Date.now()` moves with it and the
 * deadline below is 100 polls rather than 20 seconds of anybody's afternoon.
 */
async function quiet(display: PerRegionTestDisplay) {
  const deadline = Date.now() + 20_000
  let last = -1
  let stable = 0
  while (stable < QUIET_POLLS) {
    await jest.advanceTimersByTimeAsync(POLL_MS)
    const n = display.fetchLog.length
    stable = n === last && !display.isLoading ? stable + 1 : 0
    last = n
    if (Date.now() > deadline) {
      throw new Error(`display never settled; ${n} fetches and still going`)
    }
  }
  return last
}

describe('FetchVisibleRegions fires on the viewport', () => {
  it('fetches once the view is initialized', async () => {
    const { display } = setup()
    expect(await quiet(display)).toBe(1)
    expect(display.fetchLog[0]).toHaveLength(1)
  })

  it('fetches the buffered region, wider than what is on screen', async () => {
    const { display, view } = setup()
    await quiet(display)
    const fetched = display.fetchLog[0]![0]!
    const visible = view.visibleBlocks[0]!
    // half a screen each side, clamped to the displayed region
    expect(fetched.region.end - fetched.region.start).toBeGreaterThan(
      visible.end - visible.start,
    )
  })

  it('refetches after a pan leaves the loaded window', async () => {
    const { display, view } = setup()
    await quiet(display)
    view.scrollTo(view.offsetPx + view.width * 4)
    expect(await quiet(display)).toBe(2)
  })

  it('does not refetch a pan that stays inside the buffer', async () => {
    const { display, view } = setup()
    await quiet(display)
    view.scrollTo(view.offsetPx + 5)
    expect(await quiet(display)).toBe(1)
  })

  // A jump after the view has sat idle has nothing to coalesce with, so it
  // fetches on the leading edge rather than 600 ms later
  it('fetches a pan after the view sat idle without waiting out the debounce', async () => {
    const { display, view } = setup()
    await quiet(display)
    view.scrollTo(view.offsetPx + view.width * 4)
    await jest.advanceTimersByTimeAsync(50)
    expect(display.fetchLog).toHaveLength(2)
  })

  // `scrollTo` 4 screens away on an idle view, so the next move is inside the
  // debounce that fetch arms
  async function justFetched(opts?: Parameters<typeof setup>[0]) {
    const env = setup(opts)
    const { display, view } = env
    await quiet(display)
    view.scrollTo(view.offsetPx + view.width * 4)
    await jest.advanceTimersByTimeAsync(50)
    expect(display.fetchLog).toHaveLength(2)
    return env
  }

  it('fetches a pan past landed data inside the debounce at once', async () => {
    const { display, view } = await justFetched()
    view.scrollTo(view.offsetPx + view.width * 4)
    await jest.advanceTimersByTimeAsync(50)
    expect(display.fetchLog).toHaveLength(3)
    expect(await quiet(display)).toBe(3)
  })

  it('does not wait out a slow fetch for a place the view has left', async () => {
    const { display, view, control } = await justFetched()
    control.fetchDelayMs = 3000
    view.scrollTo(view.offsetPx + view.width * 4)
    await jest.advanceTimersByTimeAsync(100)
    expect(display.fetchLog).toHaveLength(3)
    view.scrollTo(view.offsetPx + view.width * 4)
    await jest.advanceTimersByTimeAsync(700)
    expect(display.fetchLog).toHaveLength(4)
    await jest.advanceTimersByTimeAsync(3000)
    expect(display.viewportWithinLoadedData).toBe(true)
    expect(await quiet(display)).toBe(4)
  })

  it('waits for a slow fetch that still overlaps the screen', async () => {
    const { display, view, control } = await justFetched()
    control.fetchDelayMs = 3000
    view.scrollTo(view.offsetPx + view.width * 4)
    await jest.advanceTimersByTimeAsync(100)
    view.scrollTo(view.offsetPx + view.width)
    await jest.advanceTimersByTimeAsync(2000)
    expect(display.fetchLog).toHaveLength(3)
  })

  it('replaces a fetch the view keeps leaving no faster than the debounce', async () => {
    const { display, view, control } = await justFetched()
    control.fetchDelayMs = 3000
    for (let i = 0; i < 20; i++) {
      view.scrollTo(view.offsetPx + view.width * (i % 2 ? -4 : 4))
      await jest.advanceTimersByTimeAsync(100)
    }
    // 2 s of jumps
    expect(display.fetchLog.length - 2).toBeLessThanOrEqual(5)
  })

  it('still coalesces a zoom out that follows a fetch within the debounce', async () => {
    const { display, view } = await justFetched()
    view.zoomTo(view.bpPerPx * 4)
    await jest.advanceTimersByTimeAsync(50)
    view.zoomTo(view.bpPerPx * 4)
    await jest.advanceTimersByTimeAsync(50)
    expect(display.fetchLog).toHaveLength(2)
    expect(await quiet(display)).toBe(3)
  })

  it('retries a failing fetch no faster than the debounce while the view moves', async () => {
    const { display, view, control } = await justFetched()
    const assertLogged = expectFetchErrorLogged()
    for (let i = 0; i < 100; i++) {
      control.failNextFetch = true
      view.horizontalScroll(view.width / 10)
      await jest.advanceTimersByTimeAsync(16)
    }
    // 1.6 s of frames
    expect(display.fetchLog.length - 2).toBeLessThanOrEqual(4)
    assertLogged()
  })

  it('refetches no faster than the debounce while a setting is dragged', async () => {
    const { display, track } = setup({
      adapter: {
        name: 'PerRegionTestAdapter',
        slots: { flavor: { type: 'string', defaultValue: 'a' } },
      },
    })
    const before = await quiet(display)
    for (let i = 0; i < 30; i++) {
      track.configuration.adapter.setSlot('flavor', `v${i}`)
      await jest.advanceTimersByTimeAsync(64)
    }
    // 1.9 s of drag
    expect(display.fetchLog.length - before).toBeLessThanOrEqual(5)
  })

  it('holds an export and the ready marker after a zoom in from the banner until the new view is measured', async () => {
    const { display, view, track, control } = setup({
      measuresBytes: true,
      estimateBytes: 1e12,
    })
    view.zoomTo(50)
    await quiet(display)
    expect(display.regionTooLarge).toBe(true)
    expect(display.svgReady).toBe(true)
    expect(display.gateRemeasurePending).toBe(false)

    control.estimateBytes = 100
    control.fetchDelayMs = 1000
    view.zoomTo(30)
    expect(display.displayPhase).toBe('tooLarge')
    expect(display.svgReady).toBe(false)
    expect(display.gateRemeasurePending).toBe(true)
    track.setMinimized(true)
    expect(display.gateRemeasurePending).toBe(false)
    track.setMinimized(false)
    display.cancelFetchByUser()
    expect(display.gateRemeasurePending).toBe(false)
    display.reload()
    await quiet(display)
    expect(display.regionTooLarge).toBe(false)
    expect(display.svgReady).toBe(true)
    expect(display.gateRemeasurePending).toBe(false)
  })

  it('re-measures no faster than the debounce while a banner covers held data', async () => {
    const { display, view, control } = setup({
      measuresBytes: true,
      estimateBytes: 900_000,
      assemblyEnd: 60_000,
    })
    view.zoomTo(50)
    view.scrollTo(0)
    await quiet(display)
    expect(display.viewportWithinLoadedData).toBe(true)
    display.configuration.setSlot('fetchSizeLimit', 1000)
    await quiet(display)
    expect(display.regionTooLarge).toBe(true)

    control.fetchDelayMs = 5
    const measured = control.estimateCalls
    for (let i = 0; i < 100; i++) {
      view.horizontalScroll(i % 50 < 25 ? 2 : -2)
      await jest.advanceTimersByTimeAsync(16)
    }
    expect(control.estimateCalls - measured).toBeLessThanOrEqual(4)
  })
})

describe('regions that end partway through a base', () => {
  const halves = [
    { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 10590.2 },
    { assemblyName: 'volvox', refName: 'ctgA', start: 16278.8, end: 24120.2 },
  ]
  const whole = [
    { region: expect.objectContaining({ start: 0, end: 10591 }) },
    { region: expect.objectContaining({ start: 16278, end: 24121 }) },
  ].map(r => expect.objectContaining(r))

  it('load once when a caller sets them', async () => {
    const { display, view } = setup()
    await quiet(display)
    view.showRegions(halves)
    expect(await quiet(display)).toBe(2)
    expect(display.fetchLog.at(-1)).toEqual(whole)
    expect(display.viewportWithinLoadedData).toBe(true)
  })

  it('load once from a saved session that holds them', async () => {
    const { display, view } = setup()
    await quiet(display)
    applySnapshot(view, {
      ...getSnapshot(view),
      displayedRegions: halves,
      windowStartBp: 0,
      windowWidthBp: 18431.6,
    })
    expect(await quiet(display)).toBe(2)
    expect(display.fetchLog.at(-1)).toEqual(whole)
    expect(display.viewportWithinLoadedData).toBe(true)
  })
})

describe('the trigger list', () => {
  // `fetchGeneration` is this family's pure signal — bumped at every fetch end,
  // consulted by no gate. Read below the plan instead of above it and a display
  // whose fetch declines never wakes again. The global family's `reloadCounter`
  // and the comparative family's carry the same law.
  it('re-runs after a fetch ends, off fetchGeneration', async () => {
    const { display } = setup()
    await quiet(display)
    // clear the loaded regions without touching the viewport: the autorun reads
    // `loadedRegions` untracked, so only a fetchGeneration bump can drive the
    // second fetch
    display.clearAllRpcData()
    expect(await quiet(display)).toBe(2)
  })

  it('wakes on un-minimize, having tracked `minimized` while asleep', async () => {
    const { display, track } = setup()
    await quiet(display)
    track.setMinimized(true)
    display.clearAllRpcData()
    expect(await quiet(display)).toBe(1)

    track.setMinimized(false)
    expect(await quiet(display)).toBe(2)
  })

  // The adapter is an axis of the fetch, beside the settings: a track
  // re-pointed in the config editor is a different fetch, and until 2026-09
  // this family kept the old file's data until something else moved. The
  // display declares no `rpcProps`, so the settings half of the trigger is
  // constant and only the adapter key can fire this.
  it('refetches an adapter edited in the config editor, off SettingsInvalidate', async () => {
    const { display, track } = setup({
      adapter: {
        name: 'PerRegionTestAdapter',
        slots: { flavor: { type: 'string', defaultValue: 'a' } },
      },
    })
    await quiet(display)
    track.configuration.adapter.setSlot('flavor', 'b')
    expect(await quiet(display)).toBe(2)
  })

  // The `&&` short-circuit in the plan: an uncovered block never reaches
  // `isCacheValid`, so its observables register no dependency on that run. Safe
  // only because an uncovered block always reaches `fetchNeeded`.
  it('does not consult isCacheValid until a block is covered', async () => {
    const { display, control } = setup()
    const before = control.cacheValidCalls
    await quiet(display)
    expect(before).toBe(0)
    // and it does consult it once the fetch has landed and the block is covered
    expect(control.cacheValidCalls).toBeGreaterThan(0)
  })

  it('refetches a covered block whose cache went stale', async () => {
    const { display, view, control } = setup()
    await quiet(display)
    // one false answer, not a permanent one: a cache that is invalid forever
    // refetches forever, which is correct and unfalsifiable
    control.staleAnswers = 1
    // isCacheValid is only reconsidered when the autorun re-runs, and a pan
    // inside the buffer is the cheapest trigger that changes nothing else —
    // notably not `reload()`, which clears the data the block is covered by
    view.scrollTo(view.offsetPx + 5)
    expect(await quiet(display)).toBe(2)
  })
})

// What `SettingsInvalidate` does beside the refetch the key already owes. It
// used to run `clearAllRpcData`, and the emptied coverage map was the scrim:
// every display but canvas blanked for the debounce plus the RPC. The reset is
// `invalidateSettings` now — supersede, unblock, drop settings-baked data — and
// the scrim is `staleSettingsDrawn`, which compares the settings half of the
// stamp alone, so it stays down on a zoom.
describe('SettingsInvalidate keeps the held data drawn', () => {
  // an adapter slot to edit: the display declares no `rpcProps`, so the adapter
  // axis is the settings trigger this harness can fire
  const withAdapterSlot = () =>
    setup({
      adapter: {
        name: 'PerRegionTestAdapter',
        slots: { flavor: { type: 'string', defaultValue: 'a' } },
      },
    })

  it('keeps loadedRegions and scrims through the refetch, then clears', async () => {
    const { display, track } = withAdapterSlot()
    await quiet(display)
    display.markCanvasDrawn()
    expect(display.displayPhase).toBe('ready')

    track.configuration.adapter.setSlot('flavor', 'b')
    expect(display.loadedRegions.size).toBe(1)
    expect(display.staleSettingsDrawn).toBe(true)
    expect(display.viewportWithinLoadedData).toBe(true)
    expect(display.displayPhase).toBe('loading')
    // the canvas is still marked drawn, and `data-display-drawn` must not say
    // so: a capture waiting on it wants the refetch, not these pixels
    expect(display.canvasDrawn).toBe(true)
    expect(display.painted).toBe(false)

    expect(await quiet(display)).toBe(2)
    expect(display.staleSettingsDrawn).toBe(false)
    expect(display.displayPhase).toBe('ready')
    expect(display.painted).toBe(true)
  })

  it('raises no scrim on a zoom-key move', async () => {
    const { display } = setup()
    await quiet(display)
    display.markCanvasDrawn()

    display.setFetchKey('b')
    expect(display.isCacheValid(0)).toBe(false)
    expect(display.staleSettingsDrawn).toBe(false)
    expect(display.displayPhase).toBe('ready')
  })

  it('supersedes a fetch in flight rather than waiting it out', async () => {
    const { display, track, control } = withAdapterSlot()
    await quiet(display)
    control.fetchDelayMs = 5_000
    display.setFetchKey('b')
    await jest.advanceTimersByTimeAsync(700)
    expect(display.isLoading).toBe(true)

    track.configuration.adapter.setSlot('flavor', 'b')
    // the cancel ends the fetch synchronously; the plan is free to reissue
    expect(display.isLoading).toBe(false)
    control.fetchDelayMs = 0
    expect(await quiet(display)).toBe(3)
    expect(display.loadedRegions.get(0)?.fetchInputs.settings).toEqual(
      display.settingsFetchInputs,
    )
  })

  it('unblocks an errored display', async () => {
    const check = expectFetchErrorLogged()
    const { display, track, control } = withAdapterSlot()
    await quiet(display)
    control.failNextFetch = true
    display.setFetchKey('b')
    await quiet(display)
    expect(display.error).toBeDefined()

    track.configuration.adapter.setSlot('flavor', 'b')
    expect(display.error).toBeUndefined()
    expect(await quiet(display)).toBe(3)
    check()
  })
})

// The third invalidation axis, and the one this mixin owns: the display says
// what a fetch issued now would produce, `fetchRegions` stamps that beside the
// region it loads, and a region whose stamp no longer matches refetches.
// `regionHasData` stays true throughout, so nothing but the key explains either
// result.
describe('the region fetch key', () => {
  it('refetches a covered block whose key moved', async () => {
    const { display } = setup()
    await quiet(display)

    // no viewport move: `zoomFetchArgs` is a view, so what it reads is in this
    // autorun's dependency set and moving the key is the whole trigger. As an
    // action MobX would run it untracked and this would never re-run.
    display.setFetchKey('zoomed')
    expect(await quiet(display)).toBe(2)
  })

  // The key is read before the RPC, not after it. `ctx.isStale()` trips on a
  // newer fetch or a cancel, never on a viewport that moved under a fetch that
  // is still current — so a key read at commit would stamp this data with the
  // zoom the user has since reached, and the region would read as fresh at a
  // resolution it was never fetched at. Read at issue, the same move leaves a
  // stale stamp and one redundant fetch, which is the failure worth having.
  it('captures the key at issue, so one that moves mid-fetch refetches', async () => {
    const { display, control } = setup()
    control.fetchDelayMs = 300
    await waitFor(
      () => {
        expect(display.isLoading).toBe(true)
      },
      { timeout: 5000, interval: 20 },
    )

    display.setFetchKey('moved')
    expect(await quiet(display)).toBe(2)
  })
})

// A failed fetch leaves the block uncovered, so nothing but the error itself
// stops the autorun retrying it — which is the state these are about. Note
// `clearAllRpcData` clears the error as part of the reset, so it cannot be used
// to set one up.
describe('blocking states', () => {
  it('does not retry after a fetch fails', async () => {
    const { display, control } = setup()
    const assertLogged = expectFetchErrorLogged()
    control.failNextFetch = true
    expect(await quiet(display)).toBe(1)
    expect(display.error).toBeInstanceOf(Error)
    // uncovered, so only the error is holding the retry off
    expect(display.loadedRegions.size).toBe(0)
    assertLogged()
  })

  // ClearBlockingStateOnViewportChange: the error is imperative, so only a
  // viewport move clears it.
  it('a viewport move clears the error and the fetch resumes', async () => {
    const { display, view, control } = setup()
    const assertLogged = expectFetchErrorLogged()
    control.failNextFetch = true
    await quiet(display)
    expect(display.error).toBeInstanceOf(Error)
    assertLogged()

    view.scrollTo(view.offsetPx + view.width * 4)
    expect(await quiet(display)).toBe(2)
    expect(display.error).toBeUndefined()
  })

  // That autorun reads `error` untracked, or setting the error would fire it
  // and wipe the flag before any viewport change.
  it('setting an error does not itself clear it', async () => {
    const { display } = setup()
    await quiet(display)
    display.setError(new Error('boom'))
    await quiet(display)
    expect(display.error).toBeInstanceOf(Error)
  })

  it('a user cancel blocks the retry the way an error does', async () => {
    const { display, control } = setup()
    await quiet(display)
    // hold the next fetch open so the cancel lands mid-flight, leaving the
    // block uncovered with `fetchCanceled` set
    control.fetchDelayMs = 2000
    display.reload()
    await waitFor(() => {
      expect(display.isLoading).toBe(true)
    })
    display.cancelFetchByUser()
    control.fetchDelayMs = 0
    expect(display.fetchCanceled).toBe(true)
    expect(await quiet(display)).toBe(2)
    expect(display.loadedRegions.size).toBe(0)
  })
})

// ClearBlockingStateOnViewportChange lapses the flag and nothing else: the
// regions that did land stay loaded and drawn, and the plan asks for the one
// that did not.
describe('a viewport move lapses a cancel or an error and keeps what landed', () => {
  async function threeRegions() {
    const env = setup()
    const { display, view } = env
    view.setDisplayedRegions(
      [0, 1, 2].map(i => ({
        assemblyName: 'volvox',
        refName: 'ctgA',
        start: i * 1000,
        end: (i + 1) * 1000,
      })),
    )
    view.showAllRegions()
    await quiet(display)
    display.markCanvasDrawn()
    return env
  }

  function lastFetched(display: PerRegionTestDisplay) {
    return display.fetchLog.at(-1)!.map(n => n.displayedRegionIndex)
  }

  // a small zoom, since every region is on screen and a pan would clamp
  async function moveAndRefetch(
    display: PerRegionTestDisplay,
    view: LinearGenomeViewModel,
  ) {
    expect(display.loadedRegions.size).toBe(2)
    view.zoomTo(view.bpPerPx * 0.9)
    await quiet(display)
    expect(lastFetched(display)).toEqual([0])
    expect(display.canvasDrawn).toBe(true)
    expect(display.loadedData.get(0)).toBe('refetched')
    expect(display.loadedData.get(1)).toBe('data')
    expect(display.loadedData.get(2)).toBe('data')
  }

  it('after an error', async () => {
    const { display, view, control } = await threeRegions()
    const assertLogged = expectFetchErrorLogged()
    display.dropLoadedRegion(0)
    control.failNextFetch = true
    await quiet(display)
    expect(display.error).toBeInstanceOf(Error)
    expect(lastFetched(display)).toEqual([0])
    assertLogged()

    control.payloadTag = 'refetched'
    await moveAndRefetch(display, view)
    expect(display.error).toBeUndefined()
  })

  it('after a user cancel', async () => {
    const { display, view, control } = await threeRegions()
    control.fetchDelayMs = 2000
    display.dropLoadedRegion(0)
    await waitFor(() => {
      expect(display.isLoading).toBe(true)
    })
    display.cancelFetchByUser()
    control.fetchDelayMs = 0
    await quiet(display)
    expect(display.fetchCanceled).toBe(true)

    control.payloadTag = 'refetched'
    await moveAndRefetch(display, view)
    expect(display.fetchCanceled).toBe(false)
  })
})

describe('DisplayedRegionsChange', () => {
  // The estimate's own clear is `RegionTooLargeMixin`'s autorun, guarded on the
  // opt-in — so the gate is on here, as it is on every display that can hold
  // an estimate.
  it('clears loaded data and the byte estimate on chromosome navigation', async () => {
    const { display, view } = setup({ measuresBytes: true })
    await quiet(display)
    stageByteEstimate(display, 1000)
    expect(display.estimatedFetchBytes).toBe(1000)

    view.setDisplayedRegions([
      { refName: 'ctgB', start: 0, end: 50_000, assemblyName: 'volvox' },
    ])
    // the estimate describes the previous chromosome's fetch, so it goes with
    // the data — displayedRegionIndex is reused across chromosomes
    expect(display.estimatedFetchBytes).toBeUndefined()
    expect(display.loadedRegions.size).toBe(0)
  })

  // clearAllRpcData deliberately leaves the estimate alone, so an ordinary
  // viewport-change clear does not flicker the banner.
  it('an ordinary clear keeps the byte estimate', async () => {
    const { display } = setup({ measuresBytes: true })
    await quiet(display)
    stageByteEstimate(display, 1000)
    display.clearAllRpcData()
    expect(display.estimatedFetchBytes).toBe(1000)
  })
})

// The rule that makes the banner release without an imperative clear: a blocked
// display keeps running its fetch, once per settled viewport, and the fetch
// stops at the measurement. Skipping unconditionally froze the estimate at the
// viewport it was captured over; running unconditionally spins, because a
// too-large region stores nothing and the fetchGeneration bump re-fires the
// autorun. Only the feature display's own suite covered this before.
describe('the too-large gate re-measures once per settled viewport', () => {
  // comfortably past the default fetchSizeLimit
  const OVER_BUDGET = 1_000_000_000

  it('raises the banner and stops before any features are fetched', async () => {
    const { display } = setup({
      measuresBytes: true,
      estimateBytes: OVER_BUDGET,
    })
    await quiet(display)
    expect(display.regionTooLarge).toBe(true)
    expect(display.loadedRegions.size).toBe(0)
  })

  it('does not re-measure while the viewport holds still', async () => {
    const { display, control } = setup({
      measuresBytes: true,
      estimateBytes: OVER_BUDGET,
    })
    await quiet(display)
    const measured = control.estimateCalls
    expect(await quiet(display)).toBe(display.fetchLog.length)
    expect(control.estimateCalls).toBe(measured)
  })

  it('re-measures once the viewport moves under it', async () => {
    const { display, view, control } = setup({
      measuresBytes: true,
      estimateBytes: OVER_BUDGET,
    })
    await quiet(display)
    const measured = control.estimateCalls

    view.scrollTo(view.offsetPx + view.width * 4)
    await quiet(display)
    expect(control.estimateCalls).toBeGreaterThan(measured)
  })

  it('releases the banner when the new measurement fits', async () => {
    const { display, view, control } = setup({
      measuresBytes: true,
      estimateBytes: OVER_BUDGET,
    })
    await quiet(display)
    expect(display.regionTooLarge).toBe(true)

    control.estimateBytes = 100
    view.scrollTo(view.offsetPx + view.width * 4)
    await quiet(display)
    expect(display.regionTooLarge).toBe(false)
    expect(display.loadedRegions.size).toBeGreaterThan(0)
  })

  // The viewport the user comes back to is one whose data this display still
  // holds, so `covered` would answer "nothing owed" — while the banner is
  // hiding that data and the fetch is the only re-measure. `heldDataAnswers`
  // gives the gate the precedence, and `gateSkipsMeasuredViewport` keeps it to
  // one fetch. The global family shipped without this and wedged
  // (`installGlobalFetchAutorun`).
  it('re-measures a viewport it still holds data for, once, and releases', async () => {
    const { display, view, control } = setup({
      measuresBytes: true,
      estimateBytes: 100,
    })
    const home = view.offsetPx
    await quiet(display)
    expect(display.loadedRegions.size).toBeGreaterThan(0)

    control.estimateBytes = OVER_BUDGET
    view.scrollTo(home + view.width * 4)
    await quiet(display)
    expect(display.regionTooLarge).toBe(true)

    control.estimateBytes = 100
    view.scrollTo(home)
    const measured = control.estimateCalls
    const fetches = await quiet(display)
    expect(control.estimateCalls).toBe(measured + 1)
    expect(display.fetchLog).toHaveLength(fetches)
    expect(display.regionTooLarge).toBe(false)
  })

  it('force-load exempts the track and the data lands', async () => {
    const { display } = setup({
      measuresBytes: true,
      estimateBytes: OVER_BUDGET,
    })
    await quiet(display)
    expect(display.regionTooLarge).toBe(true)

    display.forceLoad()
    await quiet(display)
    expect(display.regionTooLarge).toBe(false)
    expect(display.loadedRegions.size).toBeGreaterThan(0)
  })
})

describe('the dependency set is the contract', () => {
  // The list itself, stated once per state, rather than one probe per
  // observable someone thought to write. Every rule above is visible in it: the
  // two pure signals present in every state, the viewport present only while
  // the display can act on it, and the in-flight and coverage reads
  // (`activeSignal`, `loadedRegions`) tracked rather than guarded — a fetch
  // moving them re-runs the plan onto its in-flight or covered branch.
  const signals = [
    'PerRegionTestDisplay.fetchGeneration',
    'PerRegionTestDisplay.reloadCounter',
  ]
  const viewport = [
    'LinearGenomeView.displayedRegions',
    'LinearGenomeView.minimumBlockWidth',
    'LinearGenomeView.windowStartBp',
    'LinearGenomeView.windowWidthBp',
  ]
  // The two tiers of `fetchInputs`, reached through `isCacheValid` on a covered
  // block. Both hook lookups are dynamic, so a display declaring no `rpcProps`
  // still registers its existence probe; this one declares `zoomFetchArgs`, so
  // the zoom tier is its `fetchKey` read, listed below. The rest is the track's
  // adapter config read through `getConf` — its slots and the observability
  // probes `readConfObject` makes on them.
  const fetchKeyAxes = [
    'CytobandAdapterConfigurationSchema.cytobandLocation',
    'CytobandAdapterConfigurationSchema.isMobXAtom?',
    'CytobandAdapterConfigurationSchema.isMobXComputedValue?',
    'CytobandAdapterConfigurationSchema.isMobXObservableMap?',
    'CytobandAdapterConfigurationSchema.isMobXObservableSet?',
    'CytobandAdapterConfigurationSchema.isMobXReaction?',
    'CytobandAdapterConfigurationSchema.type',
    'FeatureTrack.configuration?',
    'FeatureTrackConfigurationSchema.adapter',
    'FeatureTrackConfigurationSchema.trackId',
    'FeatureTrackConfigurationSchema.trackId?',
    'PerRegionTestDisplay.rpcProps?',
  ]

  function dependencies(display: PerRegionTestDisplay) {
    return reactionDependencies(display, 'FetchVisibleRegions')
  }

  it('after a fetch: the signals, the blocking flags, the gate, the track, the viewport and the key', async () => {
    const { display } = setup()
    await quiet(display)
    expect(dependencies(display)).toEqual(
      [
        'DisplayTestSession.assemblyManager',
        // the track's config reference asks the session for a working copy
        // before resolving by id: the session guard probes the session
        // services, and a session keeping no working copies registers its probe
        'DisplayTestSession.configuration?',
        'DisplayTestSession.getEditableTrackConfig?',
        'DisplayTestSession.rpcManager?',
        'FeatureTrack.configuration',
        'FeatureTrack.minimized',
        'FeatureTrackConfigurationSchema.assemblyNames',
        ...viewport,
        ...fetchKeyAxes,
        'LinearGenomeView.launch',
        // `containingHost` asks the view for a `regionHost` before settling
        // on the view itself, and a view declaring none registers the probe
        'LinearGenomeView.regionHost?',
        'LinearGenomeView.volatileWidth',
        'PerRegionTestDisplay.byteEstimate',
        'PerRegionTestDisplay.error',
        'PerRegionTestDisplay.fetchCanceled',
        'PerRegionTestDisplay.fetchKey',
        'PerRegionTestDisplay.fetchSuspended',
        ...signals,
        'PerRegionTestDisplay.gateEnabled',
        'PerRegionTestDisplay.activeSignal',
        'PerRegionTestDisplay.loadedRegions',
        'loadedRegions.0',
        'loadedRegions.0?',
        'alive',
        'string[]',
      ].sort(),
    )
  })

  it('while minimized: the signals and the flag stay, the viewport drops', async () => {
    const { display, track } = setup()
    await quiet(display)
    track.setMinimized(true)
    await quiet(display)
    const deps = reactionDependencies(display, 'FetchVisibleRegions')
    expect(deps).toEqual(
      expect.arrayContaining([...signals, 'FeatureTrack.minimized']),
    )
    expect(deps).not.toEqual(expect.arrayContaining(viewport))
  })

  it('under an error: the signals, the flags and the gate stay, the viewport drops', async () => {
    // The gate reads sit beside `error` in the plan's argument list, so they
    // are evaluated on every run; only what is behind a thunk drops out.
    const { display } = setup()
    await quiet(display)
    display.setError(new Error('down'))
    await quiet(display)
    expect(reactionDependencies(display, 'FetchVisibleRegions')).toEqual(
      [
        'DisplayTestSession.assemblyManager',
        'LinearGenomeView.displayedRegions',
        'LinearGenomeView.launch',
        'LinearGenomeView.regionHost?',
        'LinearGenomeView.volatileWidth',
        'PerRegionTestDisplay.byteEstimate',
        'PerRegionTestDisplay.error',
        'PerRegionTestDisplay.fetchCanceled',
        'PerRegionTestDisplay.fetchSuspended',
        'PerRegionTestDisplay.gateEnabled',
        ...signals,
        'alive',
      ].sort(),
    )
  })
})
