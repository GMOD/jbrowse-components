import { waitFor } from '@testing-library/react'

import { createTestEnvironment, makeMultiWiggleData } from './testEnv.ts'

import type { RpcStatus } from '@jbrowse/core/util'

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.useRealTimers()
})

describe('MultiLinearWiggleDisplay declarative runClustering', () => {
  it('runs the real clustering RPC once sources are loaded, then clears the flag', async () => {
    const { createDisplay, mockRpcCall } = createTestEnvironment()
    mockRpcCall.mockImplementation((_sid: string, method: string) => {
      if (method === 'MultiWiggleClusterScoreMatrix') {
        return Promise.resolve({ order: [1, 0], tree: '(b,a);' })
      }
      return Promise.resolve(makeMultiWiggleData('a', 'b'))
    })

    const { display } = createDisplay({ runClustering: true })

    // fetch autorun loads discoveredRows
    jest.advanceTimersByTime(700)
    await waitFor(() => {
      expect(display.discoveredRows.length).toBe(2)
    })
    expect(display.awaitingDependentData).toBe(true)
    expect(display.svgReady).toBe(false)

    // cluster autorun (500ms mobx delay) then fires against the now-loaded sources
    jest.advanceTimersByTime(700)
    await jest.runAllTimersAsync()

    await waitFor(() => {
      expect(display.rowTree).toBe('(b,a);')
    })
    expect(display.rowSort).toEqual(['b', 'a'])

    // one-shot: the flag clears itself so a saved session never re-triggers it
    expect(display.runClustering).toBeUndefined()
    expect(display.awaitingDependentData).toBe(false)
    expect(display.svgReady).toBe(true)

    expect(
      mockRpcCall.mock.calls.filter(
        ([, method]) => method === 'MultiWiggleClusterScoreMatrix',
      ),
    ).toHaveLength(1)
  })

  it('on a log axis with no scores loaded runs without waiting on a domain', async () => {
    const { createDisplay, mockRpcCall } = createTestEnvironment({
      displayConfig: { encoding: { y: { scale: { type: 'log' } } } },
    })
    mockRpcCall.mockImplementation((_sid: string, method: string) =>
      Promise.resolve(
        method === 'MultiWiggleClusterScoreMatrix'
          ? { order: [1, 0], tree: '(b,a);' }
          : makeMultiWiggleData('a', 'b'),
      ),
    )
    const { display } = createDisplay({ runClustering: true })
    jest.advanceTimersByTime(700)
    await waitFor(() => {
      expect(display.discoveredRows.length).toBe(2)
    })
    expect(display.domain).toBeUndefined()
    jest.advanceTimersByTime(700)
    await jest.runAllTimersAsync()
    await waitFor(() => {
      expect(display.rowTree).toBe('(b,a);')
    })
  })

  it('on a log axis waits for the domain while scores are loaded', () => {
    const { createDisplay } = createTestEnvironment({
      displayConfig: { encoding: { y: { scale: { type: 'log' } } } },
    })
    const { display } = createDisplay()
    const scored = makeMultiWiggleData('a', 'b')[0]!
    scored.sources[0]!.numFeatures = 1
    display.setRpcData(0, scored, {
      refName: 'ctgA',
      start: 0,
      end: 1000,
      assemblyName: 'volvox',
    })
    expect(display.shownRows.length).toBe(2)
    expect(display.domain).toBeUndefined()
    expect(display.autoClusterReady).toBe(false)
  })

  it('on a log axis does not wait on scores under a hidden row', () => {
    const { createDisplay } = createTestEnvironment({
      displayConfig: {
        encoding: { y: { scale: { type: 'log' } } },
        rows: { hidden: ['c'] },
      },
    })
    const { display } = createDisplay()
    const payload = makeMultiWiggleData('a', 'b', 'c')[0]!
    payload.sources[2]!.numFeatures = 1
    display.setRpcData(0, payload, {
      refName: 'ctgA',
      start: 0,
      end: 1000,
      assemblyName: 'volvox',
    })
    expect(display.shownRows.length).toBe(2)
    expect(display.domain).toBeUndefined()
    expect(display.autoClusterReady).toBe(true)
  })

  it('on a log axis does not wait on scores off screen', () => {
    const { createDisplay } = createTestEnvironment({
      displayConfig: { encoding: { y: { scale: { type: 'log' } } } },
      regions: twoRegions,
    })
    const { display } = createDisplay()
    const offScreen = makeMultiWiggleData('a', 'b')[0]!
    offScreen.sources[0]!.numFeatures = 1
    display.setRpcData(0, makeMultiWiggleData('a', 'b')[0]!, twoRegions[0]!)
    display.setRpcData(1, offScreen, twoRegions[1]!)
    expect(display.drawnScoresLoaded).toBe(false)
    expect(display.domain).toBeUndefined()
    expect(display.autoClusterReady).toBe(true)
  })

  it('on a log axis waits for every region in view before finding no scores', () => {
    const regions = twoRegions
    const { createDisplay } = createTestEnvironment({
      displayConfig: { encoding: { y: { scale: { type: 'log' } } } },
      regions,
    })
    const { display, view } = createDisplay()
    view.showAllRegions()
    const ready = regions.map((region, i) => {
      display.setRpcData(i, makeMultiWiggleData('a', 'b')[0]!, region)
      return display.autoClusterReady
    })
    expect(ready).toEqual([false, true])
  })

  const twoRegions = ['ctgA', 'ctgB'].map(refName => ({
    refName,
    start: 0,
    end: 1000,
    assemblyName: 'volvox',
  }))

  // `matrixScaleSettled` short-circuits on a linear axis, and it held the only
  // data wait this gate had, so a declared run fired against whatever had
  // landed — the fault the mark display's gate was fixed for twice.
  it('waits for the regions on a linear axis, where the scale needs no domain', () => {
    const { createDisplay } = createTestEnvironment({ regions: twoRegions })
    const { display, view } = createDisplay()
    view.showAllRegions()
    display.setRpcData(0, makeMultiWiggleData('a', 'b')[0]!, twoRegions[0]!)
    expect(display.autoClusterReady).toBe(false)

    display.setRpcData(1, makeMultiWiggleData('a', 'b')[0]!, twoRegions[1]!)
    expect(display.autoClusterReady).toBe(true)
  })

  // A refused region is kept out of `loadedRegions` on purpose and an errored
  // one never arrives, so the coverage this gate read before never came: the
  // run never fired and never cleared its own flag, with no notice saying so.
  // On a log axis that was the whole wait, since the domain never resolves
  // either.
  it('does not hold a declared run shut on a region that will never land', () => {
    const { createDisplay } = createTestEnvironment({
      displayConfig: { encoding: { y: { scale: { type: 'log' } } } },
      regions: twoRegions,
    })
    const { display, view } = createDisplay()
    view.showAllRegions()
    display.setRpcData(0, makeMultiWiggleData('a', 'b')[0]!, twoRegions[0]!)
    expect(display.domain).toBeUndefined()
    expect(display.autoClusterReady).toBe(false)

    display.setError(new Error('ctgB would not load'))
    expect(display.autoClusterReady).toBe(true)
  })

  // The declarative path has no dialog to report into, so the RPC's status
  // lands on the display, where DisplayChrome shows it as a corner chip.
  it('reports clustering progress on the display, then clears it', async () => {
    const { createDisplay, mockRpcCall } = createTestEnvironment()
    const duringRun: (string | undefined)[] = []
    mockRpcCall.mockImplementation(
      (
        _sid: string,
        method: string,
        args: { statusCallback?: (status: RpcStatus) => void },
      ) => {
        if (method === 'MultiWiggleClusterScoreMatrix') {
          args.statusCallback?.({
            message: 'Clustering rows',
            current: 1,
            total: 4,
          })
          duringRun.push(display.statusMessage, `${display.statusProgress}`)
          return Promise.resolve({ order: [1, 0], tree: '(b,a);' })
        }
        return Promise.resolve(makeMultiWiggleData('a', 'b'))
      },
    )

    const { display } = createDisplay({ runClustering: true })

    jest.advanceTimersByTime(700)
    await waitFor(() => {
      expect(display.discoveredRows.length).toBe(2)
    })
    jest.advanceTimersByTime(700)
    await jest.runAllTimersAsync()

    await waitFor(() => {
      expect(display.rowTree).toBe('(b,a);')
    })
    expect(duringRun).toEqual(['Clustering rows', '0.25'])
    // a status left set outlives the run and would pin the chip up
    expect(display.statusMessage).toBeUndefined()
  })

  // The status channel is out-of-band from the call's return value, so a
  // progress message can be delivered after the RPC has already resolved. With
  // nothing running and the phase back to `ready`, such a write would set a
  // status no run will ever clear, pinning the chip up for good.
  it('ignores a status delivered after the run finished', async () => {
    const { createDisplay, mockRpcCall } = createTestEnvironment()
    let late: ((status: RpcStatus) => void) | undefined
    mockRpcCall.mockImplementation(
      (
        _sid: string,
        method: string,
        args: { statusCallback?: (status: RpcStatus) => void },
      ) => {
        if (method === 'MultiWiggleClusterScoreMatrix') {
          late = args.statusCallback
          return Promise.resolve({ order: [1, 0], tree: '(b,a);' })
        }
        return Promise.resolve(makeMultiWiggleData('a', 'b'))
      },
    )

    const { display } = createDisplay({ runClustering: true })

    jest.advanceTimersByTime(700)
    await waitFor(() => {
      expect(display.discoveredRows.length).toBe(2)
    })
    jest.advanceTimersByTime(700)
    await jest.runAllTimersAsync()

    await waitFor(() => {
      expect(display.rowTree).toBe('(b,a);')
    })

    late?.({ message: 'Clustering rows', current: 3, total: 4 })
    expect(display.statusMessage).toBeUndefined()
  })

  it('does not call the clustering RPC when runClustering is unset', async () => {
    const { createDisplay, mockRpcCall } = createTestEnvironment()
    mockRpcCall.mockResolvedValue(makeMultiWiggleData('a', 'b'))

    createDisplay({ runClustering: false })

    jest.advanceTimersByTime(700)
    await jest.runAllTimersAsync()
    jest.advanceTimersByTime(700)
    await jest.runAllTimersAsync()

    expect(
      mockRpcCall.mock.calls.some(
        ([, method]) => method === 'MultiWiggleClusterScoreMatrix',
      ),
    ).toBe(false)
  })
})
