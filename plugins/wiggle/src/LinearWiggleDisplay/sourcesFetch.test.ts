import { waitFor } from '@testing-library/react'
import { autorun } from 'mobx'

import { processFeaturesFromArrays } from '../util.ts'
import { createTestEnvironment } from './testEnv.ts'

import type { WiggleDataResult } from '@jbrowse/wiggle-core'

// The RenderMultiWiggleData RPC result for a region the adapter has no features
// in: fetchSourceRaws groups zero features into zero source arrays and
// getSources(regions) finds no `source` values, so the executor returns an
// empty sources list. This is exactly what a bedMethyl file returns for a
// chromosome it doesn't cover. The RPC is batched (one call, all regions), so
// the result is an array — one entry per requested region.
function makeEmptyWiggleData(): WiggleDataResult[] {
  return [{ sources: [] }]
}

// A RenderMultiWiggleData RPC result naming the given sources (feature arrays
// are irrelevant to source-list accumulation, so they stay empty).
function makeMultiWiggleData(names: string[]): WiggleDataResult {
  const empty = processFeaturesFromArrays({
    starts: new Uint32Array(0),
    ends: new Uint32Array(0),
    scores: new Float32Array(0),
    count: 0,
  })
  return { sources: names.map(name => ({ name, ...empty })) }
}

// A second staged region: these tests union sources across regions, so index 1
// names a contig the one-region test view does not display.
const ctgB = {
  refName: 'ctgB',
  start: 0,
  end: 10_000,
  assemblyName: 'volvox',
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.useRealTimers()
})

describe('MultiLinearWiggleDisplay zero-feature loading', () => {
  // Regression: a MultiQuantitativeTrack fed a plain feature adapter (the
  // modkit bedMethyl use-case) over a region the file doesn't cover returns
  // zero sources / zero features. renderState must still resolve (to the
  // EMPTY_PLOT_DOMAIN stub) so renderBlocks runs, clears the canvas, and flips
  // canvasDrawn — otherwise the display spins on the loading overlay forever.
  // "Still loading" is now the render callback's `rpcDataMap.size === 0`
  // first-paint gate, not a nullable renderState: the state is a stub both
  // before and after the fetch; what changes is that a (zero-feature) region
  // entry has loaded, so the size gate passes and the stub paints.
  it('renderState stays a stub through a zero-feature fetch', async () => {
    const { createDisplay, mockRpcCall } = createTestEnvironment()
    mockRpcCall.mockResolvedValue(makeEmptyWiggleData())
    const { display } = createDisplay()

    // before the fetch: nothing loaded (the first-paint gate holds), stub state
    expect(display.rpcDataMap.size).toBe(0)
    expect(display.renderState).toBeDefined()

    jest.advanceTimersByTime(700)
    await waitFor(() => {
      expect(display.loadedRegions.size).toBe(1)
    })

    // after the zero-feature fetch: an (empty) region entry exists, so the size
    // gate passes and the stub paints; the score domain stays undefined.
    expect(display.rpcDataMap.size).toBeGreaterThan(0)
    expect(display.drawnRows).toHaveLength(0)
    expect(display.domain).toBeUndefined()
    expect(display.renderState).toBeDefined()
  })
})

describe('MultiLinearWiggleDisplay source accumulation across regions', () => {
  // #3 regression: a plain feature adapter (the bedMethyl use-case) discovers
  // sources per region rather than from a static getSources. A source with zero
  // features in the first fetched region must still appear once a later region
  // reveals it — `discoveredRows` unions every loaded region rather than
  // reading the first one, otherwise the source stays invisible forever.
  it('merges sources first seen in a later region', () => {
    const { createDisplay } = createTestEnvironment()
    const { display, view } = createDisplay()

    display.setRpcData(
      0,
      makeMultiWiggleData(['a', 'b']),
      view.displayedRegions[0],
    )
    expect(display.discoveredRows.map(s => s.name)).toEqual(['a', 'b'])

    display.setRpcData(1, makeMultiWiggleData(['a', 'b', 'c']), ctgB)
    expect(display.discoveredRows.map(s => s.name)).toEqual(['a', 'b', 'c'])
    expect(display.drawnRows).toHaveLength(3)
  })

  // The list reaches `gpuProps()`, whose identity re-encodes every loaded
  // region — so a refetch that reports the same rows has to hand back the same
  // array. That is the structural comparer on the computed behind this getter,
  // and it only holds while something observes it, which the upload autorun
  // does.
  it('hands back one array while the rows are unchanged', () => {
    const { createDisplay } = createTestEnvironment()
    const { display, view } = createDisplay()

    const seen: unknown[] = []
    const stop = autorun(() => {
      seen.push(display.discoveredRows)
    })
    display.setRpcData(
      0,
      makeMultiWiggleData(['a', 'b']),
      view.displayedRegions[0],
    )
    display.setRpcData(1, makeMultiWiggleData(['a', 'b']), ctgB)
    stop()

    expect(new Set(seen).size).toBe(2)
  })

  it('preserves existing order and appends only genuinely-new sources', () => {
    const { createDisplay } = createTestEnvironment()
    const { display, view } = createDisplay()

    display.setRpcData(
      0,
      makeMultiWiggleData(['b', 'a']),
      view.displayedRegions[0],
    )
    display.setRpcData(1, makeMultiWiggleData(['a', 'c', 'b']), ctgB)
    expect(display.discoveredRows.map(s => s.name)).toEqual(['b', 'a', 'c'])
  })
})

describe('MultiLinearWiggleDisplay reorder', () => {
  // The wiggle statement of the invariant the other two multi-row displays each
  // pin for themselves — variants' `rowPlacement.test.ts` ("a reorder does not
  // invalidate the fetch") and MAF's `singleFetchPerRegion.test.ts` ("re-places
  // cached rows on a reorder, without refetching"). The row list is in
  // `gpuProps()` and deliberately not in `rpcProps()`, so dragging a row
  // re-uploads bytes already in hand rather than re-downloading the window;
  // `fetchNeeded` says the same thing in a comment. Eleven behavioral tests
  // enforce this across the tree and none of them was wiggle's.
  it('a reorder re-places rows without refetching', async () => {
    const { createDisplay, mockRpcCall } = createTestEnvironment()
    mockRpcCall.mockResolvedValue([makeMultiWiggleData(['a', 'b', 'c'])])
    const { display } = createDisplay()

    jest.advanceTimersByTime(700)
    await waitFor(() => {
      expect(display.loadedRegions.size).toBe(1)
    })
    expect(display.drawnRows.map(s => s.name)).toEqual(['a', 'b', 'c'])
    const fetches = mockRpcCall.mock.calls.length
    const fetchKey = JSON.stringify(display.rpcProps())

    display.setRowOrder([{ name: 'c' }, { name: 'a' }, { name: 'b' }])
    jest.advanceTimersByTime(700)

    // The reorder reached the rows that get uploaded — without this the
    // unchanged-key assertion below would also pass if setRowOrder did nothing.
    expect(display.drawnRows.map(s => s.name)).toEqual(['c', 'a', 'b'])
    expect(display.gpuProps().sources.map(s => s.name)).toEqual(['c', 'a', 'b'])

    // ...and did not reach what the fetch is keyed on, so no region reloaded
    // and the payload already in hand is still there to re-place.
    expect(JSON.stringify(display.rpcProps())).toBe(fetchKey)
    expect(mockRpcCall.mock.calls.length).toBe(fetches)
    expect(display.loadedRegions.size).toBe(1)
  })
})

test('a warning about the subtracks an edit replaced does not outlive it', () => {
  const { display, view } = createTestEnvironment().createDisplay()
  const warning = '1 subtrack is not in the samples table'
  const data = { ...makeMultiWiggleData(['a']), warnings: [warning] }
  display.setRpcData(0, data, view.displayedRegions[0])
  expect(display.liveNotices).toContain(warning)

  display.setLoadedRegion(0, view.displayedRegions[0], data, {
    settings: { adapterConfig: { type: 'MultiWiggleAdapter', before: 'edit' } },
    zoom: undefined,
  })
  expect(display.liveNotices).not.toContain(warning)
})
