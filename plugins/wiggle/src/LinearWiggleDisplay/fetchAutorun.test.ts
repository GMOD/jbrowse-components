import { getConf } from '@jbrowse/core/configuration'
import { abgrBlue, abgrGreen, abgrRed } from '@jbrowse/core/util/colorBits'
import { getMembers } from '@jbrowse/mobx-state-tree'
import { waitFor } from '@testing-library/react'

import { buildSourceRenderData } from '../shared/buildSourceRenderData.ts'
import { processFeaturesFromArrays } from '../util.ts'
import { createTestEnvironment } from './testEnv.ts'

import type { ZoomRange } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { WiggleDataResult } from '@jbrowse/wiggle-core'

function makeEmptyWiggleData(zoomRange?: ZoomRange): WiggleDataResult {
  return {
    zoomRange,
    sources: [
      {
        name: 'default',
        featurePositions: new Uint32Array(0),
        featureScores: new Float32Array(0),
        featureMinScores: new Float32Array(0),
        featureMaxScores: new Float32Array(0),
        numFeatures: 0,
        hasSummaryScores: false,
      },
    ],
  }
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.useRealTimers()
})

// Architecture under test:
//   rpcProps changes → SettingsInvalidate supersedes the fetch → fetch re-runs
//   gpuProps changes → per-region encode autoruns re-fire, re-uploading
//                      the GPU buffer (no RPC roundtrip)
//   renderState-only changes → render autorun re-runs (no upload, no fetch)
// The method-shaped reactive hooks must stay in `.views()`: as actions MobX runs
// them untracked and callers keep a stale answer.
test('the reactive method hooks are views, not actions', () => {
  const { display } = createTestEnvironment().createDisplay()
  const { actions } = getMembers(display)
  expect(actions).not.toContain('isCacheValid')
  expect(actions).not.toContain('rpcProps')
})

describe('LinearWiggleDisplay SettingsInvalidate autorun', () => {
  // The pivot is an encoder input alone: the payload is the same score arrays
  // whichever side of it a bin falls on, so moving it re-encodes and refetches
  // nothing.
  it('does not refetch when origin changes', async () => {
    const { createDisplay, mockRpcCall } = createTestEnvironment()
    mockRpcCall.mockResolvedValue([makeEmptyWiggleData()])
    const { display } = createDisplay()

    jest.advanceTimersByTime(400)
    await waitFor(() => {
      expect(display.loadedRegions.size).toBe(1)
    })

    const callsBefore = mockRpcCall.mock.calls.length
    display.configuration.setSlot('origin', 5)
    jest.advanceTimersByTime(400)
    await jest.runAllTimersAsync()

    expect(mockRpcCall.mock.calls.length).toBe(callsBefore)
  })

  it('refetches when resolution changes (rpcProps field)', async () => {
    const { createDisplay, mockRpcCall } = createTestEnvironment()
    mockRpcCall.mockResolvedValue([makeEmptyWiggleData()])
    const { display } = createDisplay()

    jest.advanceTimersByTime(400)
    await waitFor(() => {
      expect(display.loadedRegions.size).toBe(1)
    })

    const callsBefore = mockRpcCall.mock.calls.length
    display.setResolution(5)
    expect(getConf(display, ['data', 'resolution'])).toBe(5)
    jest.advanceTimersByTime(400)
    await jest.runAllTimersAsync()

    await waitFor(() => {
      expect(mockRpcCall.mock.calls.length).toBeGreaterThan(callsBefore)
    })
  })

  // The adapter declares the bp/px range its answer serves, and the payload
  // carries it: a zoom inside the range holds the same tier and refetches
  // nothing, a zoom past it refetches. `viewportWithinLoadedData` is asserted
  // first so coverage cannot explain the refetch.
  it('refetches after a zoom that leaves the payload zoom range, and not one inside it', async () => {
    const { createDisplay, mockRpcCall } = createTestEnvironment()
    mockRpcCall.mockImplementation(
      async (_method: string, _sid: string, args: { bpPerPx: number }) => [
        makeEmptyWiggleData({
          minBpPerPx: args.bpPerPx / 2,
          maxBpPerPx: args.bpPerPx * 2,
        }),
      ],
    )
    const { display, view } = createDisplay()

    jest.advanceTimersByTime(400)
    await waitFor(() => {
      expect(display.loadedRegions.size).toBe(1)
    })
    const fetched = view.bpPerPx
    expect(mockRpcCall.mock.calls[0]![2]).toMatchObject({ bpPerPx: fetched })

    const callsBefore = mockRpcCall.mock.calls.length
    view.zoomTo(fetched / 1.5)
    expect(display.viewportWithinLoadedData).toBe(true)
    expect(display.isCacheValid(0)).toBe(true)
    jest.advanceTimersByTime(800)
    await jest.runAllTimersAsync()
    expect(mockRpcCall.mock.calls.length).toBe(callsBefore)

    view.zoomTo(fetched / 4)
    expect(display.viewportWithinLoadedData).toBe(true)
    expect(display.isCacheValid(0)).toBe(false)
    jest.advanceTimersByTime(800)
    await jest.runAllTimersAsync()
    await waitFor(() => {
      expect(mockRpcCall.mock.calls.length).toBeGreaterThan(callsBefore)
    })
    expect(mockRpcCall.mock.calls.at(-1)![2]).toMatchObject({
      bpPerPx: fetched / 4,
    })
  })

  it('never refetches for a zoom when the payload carries no zoom range', async () => {
    const { createDisplay, mockRpcCall } = createTestEnvironment()
    mockRpcCall.mockResolvedValue([makeEmptyWiggleData()])
    const { display, view } = createDisplay()

    jest.advanceTimersByTime(400)
    await waitFor(() => {
      expect(display.loadedRegions.size).toBe(1)
    })

    const callsBefore = mockRpcCall.mock.calls.length
    view.zoomTo(view.bpPerPx / 4)
    expect(display.viewportWithinLoadedData).toBe(true)
    jest.advanceTimersByTime(800)
    await jest.runAllTimersAsync()
    expect(mockRpcCall.mock.calls.length).toBe(callsBefore)
  })

  // One fetch ships mean, min and max together, and the extent picks among
  // them on the main thread. `y` is a fetch key as written, so a summary pick
  // refetches. See the model's `rpcProps`.
  it('does NOT refetch when the extent changes', async () => {
    const { createDisplay, mockRpcCall } = createTestEnvironment()
    mockRpcCall.mockResolvedValue([makeEmptyWiggleData()])
    const { display } = createDisplay()

    jest.advanceTimersByTime(400)
    await waitFor(() => {
      expect(display.loadedRegions.size).toBe(1)
    })

    const callsBefore = mockRpcCall.mock.calls.length
    display.setExtent('none')
    jest.advanceTimersByTime(800)
    await jest.runAllTimersAsync()

    expect(mockRpcCall.mock.calls.length).toBe(callsBefore)
  })

  it('refetches when y picks another stored summary', async () => {
    const { createDisplay, mockRpcCall } = createTestEnvironment()
    mockRpcCall.mockResolvedValue([makeEmptyWiggleData()])
    const { display } = createDisplay()

    jest.advanceTimersByTime(400)
    await waitFor(() => {
      expect(display.loadedRegions.size).toBe(1)
    })

    const callsBefore = mockRpcCall.mock.calls.length
    display.setY('maxScore')
    jest.advanceTimersByTime(800)
    await jest.runAllTimersAsync()

    expect(mockRpcCall.mock.calls.length).toBeGreaterThan(callsBefore)
    expect(display.summaryField).toBe('maxScore')
  })

  // posColor is a pure gpuProps field (only used in the per-instance buffer).
  // We use it instead of color because color indirectly feeds effectiveBicolorPivot
  // (an rpcProps field), so changing color *can* legitimately refetch.
  it('does NOT refetch when posColor changes (gpuProps re-uploads)', async () => {
    const { createDisplay, mockRpcCall } = createTestEnvironment()
    mockRpcCall.mockResolvedValue([makeEmptyWiggleData()])
    const { display } = createDisplay()

    jest.advanceTimersByTime(400)
    await waitFor(() => {
      expect(display.loadedRegions.size).toBe(1)
    })

    const callsBefore = mockRpcCall.mock.calls.length
    display.applyPlot({ encoding: { color: { value: '#abcdef' } } })
    jest.advanceTimersByTime(800)
    await jest.runAllTimersAsync()

    expect(mockRpcCall.mock.calls.length).toBe(callsBefore)
  })

  it('does not refetch when an unrelated property is touched', async () => {
    const { createDisplay, mockRpcCall } = createTestEnvironment()
    mockRpcCall.mockResolvedValue([makeEmptyWiggleData()])
    const { display } = createDisplay()

    jest.advanceTimersByTime(400)
    await waitFor(() => {
      expect(display.loadedRegions.size).toBe(1)
    })

    const callsBefore = mockRpcCall.mock.calls.length
    display.setGrid(true) // pure UI toggle — no GPU buffer impact
    jest.advanceTimersByTime(800)
    await jest.runAllTimersAsync()

    expect(mockRpcCall.mock.calls.length).toBe(callsBefore)
  })

  // Settings consumed only at draw time (renderState, e.g. scaleType) flow
  // through the GPU render autorun as a uniform — they don't need a refetch
  // and don't need a re-upload either.
  it('does NOT refetch when scaleType changes (handled by render autorun)', async () => {
    const { createDisplay, mockRpcCall } = createTestEnvironment()
    mockRpcCall.mockResolvedValue([makeEmptyWiggleData()])
    const { display } = createDisplay()

    jest.advanceTimersByTime(400)
    await waitFor(() => {
      expect(display.loadedRegions.size).toBe(1)
    })

    const callsBefore = mockRpcCall.mock.calls.length
    display.setScaleType('log')
    jest.advanceTimersByTime(800)
    await jest.runAllTimersAsync()

    expect(mockRpcCall.mock.calls.length).toBe(callsBefore)
  })

  // Guard against the foot-gun in feedback_rpcprops_no_fetch_results: if any
  // rpcProps field is derived from rpcDataMap (or any other fetch result),
  // populating it during fetch will change rpcProps, which SettingsInvalidate
  // watches → invalidateSettings → infinite loop. A direct shape comparison
  // before/after fetch catches that the moment a new field is added wrong.
  it('rpcProps shape is unchanged after a fetch populates rpcDataMap', async () => {
    const { createDisplay, mockRpcCall } = createTestEnvironment()
    mockRpcCall.mockResolvedValue([makeEmptyWiggleData()])
    const { display } = createDisplay()

    const before = JSON.stringify(display.rpcProps())

    jest.advanceTimersByTime(400)
    await waitFor(() => {
      expect(display.loadedRegions.size).toBe(1)
    })

    expect(JSON.stringify(display.rpcProps())).toBe(before)
  })

  // Regression: a region containing zero features (e.g. GWAS at a window with
  // no SNPs) must not strand the loading overlay forever. renderState always
  // resolves (to the EMPTY_PLOT_DOMAIN stub) so renderBlocks runs, clears the
  // canvas, and canvasDrawn can flip once data loads; "still loading" is the
  // render callback's `rpcDataMap.size === 0` first-paint gate, not a nullable
  // renderState. So the state is a stub before and after the fetch — what
  // changes is that a (zero-feature) region entry has loaded.
  it('renderState stays a stub through a zero-feature fetch', async () => {
    const { createDisplay, mockRpcCall } = createTestEnvironment()
    mockRpcCall.mockResolvedValue([makeEmptyWiggleData()])
    const { display } = createDisplay()

    // before the fetch: nothing loaded (the first-paint gate holds), stub state
    expect(display.rpcDataMap.size).toBe(0)
    expect(display.renderState).toBeDefined()

    jest.advanceTimersByTime(400)
    await waitFor(() => {
      expect(display.loadedRegions.size).toBe(1)
    })

    // after the zero-feature fetch: a region entry exists so the size gate
    // passes and the stub paints; the score domain stays undefined.
    expect(display.rpcDataMap.size).toBeGreaterThan(0)
    expect(display.domain).toBeUndefined()
    expect(display.renderState).toBeDefined()
  })
})

// Signed data with real summary bands, so a min-max extent produces its full
// layer set.
function makeSignedWiggleData(): WiggleDataResult {
  return {
    sources: [
      {
        name: 'default',
        ...processFeaturesFromArrays({
          starts: new Uint32Array([0, 10]),
          ends: new Uint32Array([10, 20]),
          scores: new Float32Array([5, -5]),
          summary: {
            minScores: new Float32Array([2, -8]),
            maxScores: new Float32Array([9, -1]),
          },
          count: 2,
        }),
      },
    ],
  }
}

// The row list `gpuProps` encodes through is the display's own, discovered
// from the loaded regions, so the payload has to be staged before the colors
// can be read off it.
function loadedWithSignedData() {
  const { createDisplay } = createTestEnvironment()
  const { display, view } = createDisplay()
  display.setRpcData(0, makeSignedWiggleData(), view.displayedRegions[0])
  return display
}

// Regression: a solid green track came back green above the pivot and the
// negColor slot's red below it, because `useBicolor: false` only reached the
// path that drew one color.
describe('LinearWiggleDisplay solid color', () => {
  // Bands are still tinted by magnitude (lighten/darken), so the assertion is
  // on hue: a green-family color has equal red and blue channels, red does not.
  const isGreenHue = (c: readonly [number, number, number]) =>
    c[0] === c[2] && c[1] > c[0]

  test.each([
    ['score', 'min-max'],
    ['score', 'none'],
    ['minScore', 'none'],
    ['maxScore', 'none'],
  ] as const)(
    'every layer keeps the single hue under %s with extent %s',
    (summaryField, extent) => {
      const display = loadedWithSignedData()
      display.applyPlot({ encoding: { color: { value: 'green' } } })
      display.setY(summaryField)
      display.setExtent(extent)

      const layers = buildSourceRenderData(
        makeSignedWiggleData(),
        display.gpuProps(),
      )

      expect(layers.length).toBeGreaterThan(0)
      for (const layer of layers) {
        expect(isGreenHue(layer.color)).toBe(true)
        for (const packed of layer.colorsAbgr ?? []) {
          expect(abgrRed(packed)).toBe(abgrBlue(packed))
          expect(abgrGreen(packed)).toBeGreaterThan(abgrRed(packed))
        }
      }
    },
  )

  // Density is the case the hue assertion above cannot make: both sides fade
  // from white towards the one color, so the claim here is only that one
  // color comes out, not which. The split around the origin is where a second
  // color got in.
  test.each(['score', 'minScore', 'maxScore'] as const)(
    'density under a constant color stays one color in %s mode',
    mode => {
      const display = loadedWithSignedData()
      display.applyPlot({ encoding: { color: { value: 'green' } } })
      display.setMark('rect')
      display.setY(mode)

      const layers = buildSourceRenderData(
        makeSignedWiggleData(),
        display.gpuProps(),
      )

      expect(layers.length).toBeGreaterThan(0)
      const colors = new Set(layers.map(l => JSON.stringify(l.color)))
      expect(colors.size).toBe(1)
    },
  )

  test('bicolor still splits the min-max bands by sign', () => {
    const display = loadedWithSignedData()
    display.setExtent('min-max')

    const layers = buildSourceRenderData(
      makeSignedWiggleData(),
      display.gpuProps(),
    )
    const colors = new Set(layers.map(l => JSON.stringify(l.color)))
    expect(colors.size).toBeGreaterThan(1)
  })
})
