import {
  ConfigurationReference,
  ConfigurationSchema,
} from '@jbrowse/core/configuration'
import { BaseDisplay } from '@jbrowse/core/pluggableElementTypes'
import CoarseTierMixin from '@jbrowse/display-kit/CoarseTierMixin'
import MultiRegionDisplayMixin from '@jbrowse/display-kit/MultiRegionDisplayMixin'
import TrackHeightMixin from '@jbrowse/display-kit/TrackHeightMixin'
import baseLinearDisplayConfigSchema from '@jbrowse/display-kit/configSchema'
import { fetchEachRegion } from '@jbrowse/display-kit/fetchEachRegion'
import { createDisplayTestEnvironment } from '@jbrowse/display-test-utils'
import { types } from '@jbrowse/mobx-state-tree'
import { waitFor } from '@testing-library/react'
import { autorun } from 'mobx'

import { stateModelFactory as linearGenomeViewStateModelFactory } from '../LinearGenomeView/index.ts'

import type { AnyConfigurationSchemaType } from '@jbrowse/core/configuration'
import type { RegionTooLargeResult } from '@jbrowse/core/rpc/byteBudget'
import type { Region } from '@jbrowse/core/util'
import type { FetchContext } from '@jbrowse/core/util/fetchContext'
import type {
  CoarseTierRead,
  CoarseTierResult,
} from '@jbrowse/display-kit/coarseTier'
import type { IndexedRegion } from '@jbrowse/display-kit/planRegionFetch'
import type { Instance } from '@jbrowse/mobx-state-tree'

// The mixin's own tests, on the smallest display that composes it: a detail
// fetch that stores a tag per region, and a coarse read that stores a tag per
// region beside it. What is pinned is the mechanism MAF's summary tier runs
// on — the swap, the suspended detail fetch, the gate measuring the coarse
// read, and the two tiers holding their own spans — not its drawing.

const DISPLAY_NAME = 'CoarseTierTestDisplay'

function makeConfigSchema() {
  return ConfigurationSchema(
    DISPLAY_NAME,
    {},
    { baseConfiguration: baseLinearDisplayConfigSchema, explicitlyTyped: true },
  )
}

interface Control {
  detailCalls: IndexedRegion[][]
  coarseCalls: CoarseTierRead[]
  coarseBytes: number | undefined
  detailBytes: number | undefined
  threshold: number
  coarseHold: Promise<void> | undefined
  detailHold: Promise<void> | undefined
  coarseError: Error | undefined
  detailError: Error | undefined
}

type CoarsePayload = { tag: string }

function makeStateModel(
  control: Control,
  configSchema: AnyConfigurationSchemaType,
) {
  return types
    .compose(
      DISPLAY_NAME,
      BaseDisplay,
      TrackHeightMixin(),
      MultiRegionDisplayMixin(),
      CoarseTierMixin<CoarsePayload>(),
      types.model({
        type: types.literal(DISPLAY_NAME),
        configuration: ConfigurationReference(configSchema),
      }),
    )
    .volatile(() => ({
      detailSetting: 0,
      sharedSetting: 0,
    }))
    .actions(self => ({
      setDetailSetting(n: number) {
        self.detailSetting = n
      },
      setSharedSetting(n: number) {
        self.sharedSetting = n
      },
    }))
    .views(self => ({
      rpcProps() {
        return { detail: self.detailSetting, shared: self.sharedSetting }
      },
      get coarseReadKey() {
        return self.sharedSetting
      },
      get gateEnabled() {
        return true
      },
      get coarseAdapterSlot() {
        return 'coarseAdapter'
      },
      get coarseTierPastThreshold() {
        const view = self.host
        return view.initialized && view.visibleBp >= control.threshold
      },
    }))
    .actions(self => ({
      fetchNeeded(needed: IndexedRegion[]) {
        control.detailCalls.push(needed)
        const byteLimit = self.resolvedByteLimit()
        return fetchEachRegion(self, needed, {
          call: async (): Promise<
            { tag: string; bytes?: number } | RegionTooLargeResult
          > => {
            const bytes = control.detailBytes
            const error = control.detailError
            await control.detailHold
            if (error) {
              throw error
            }
            return byteLimit !== undefined &&
              bytes !== undefined &&
              bytes > byteLimit
              ? { regionTooLarge: true as const, bytes }
              : { tag: 'detail', bytes }
          },
          onResult: (_idx, result) => result.tag,
        })
      },
      async fetchCoarseTier(
        read: CoarseTierRead,
        _ctx: FetchContext,
      ): Promise<CoarseTierResult<CoarsePayload>> {
        control.coarseCalls.push(read)
        const bytes = control.coarseBytes
        const byteLimit = self.resolvedByteLimit()
        const error = control.coarseError
        await control.coarseHold
        if (error) {
          throw error
        }
        return byteLimit !== undefined &&
          bytes !== undefined &&
          bytes > byteLimit
          ? { regionTooLarge: true as const, bytes }
          : {
              entries: read.regions.map(({ displayedRegionIndex }) => ({
                displayedRegionIndex,
                payload: { tag: 'coarse' },
              })),
              bytes,
            }
      },
    }))
}

type TestDisplay = Instance<ReturnType<typeof makeStateModel>>

function setup({
  withSource = true,
  threshold = 20_000,
  displayedRegions,
}: {
  withSource?: boolean
  threshold?: number
  displayedRegions?: Region[]
} = {}) {
  const control: Control = {
    detailCalls: [],
    coarseCalls: [],
    coarseBytes: undefined,
    detailBytes: undefined,
    threshold,
    coarseHold: undefined,
    detailHold: undefined,
    coarseError: undefined,
    detailError: undefined,
  }
  const env = createDisplayTestEnvironment<TestDisplay>({
    trackType: 'FeatureTrack',
    displayName: DISPLAY_NAME,
    configSchema: makeConfigSchema,
    stateModel: (_pm, schema) => makeStateModel(control, schema),
    viewModel: linearGenomeViewStateModelFactory,
    adapter: {
      name: 'CoarseTierTestAdapter',
      slots: { coarseAdapter: { type: 'maybeFrozen' } },
      config: {
        type: 'CoarseTierTestAdapter',
        coarseAdapter: withSource ? { type: 'BigWigAdapter' } : null,
      },
    },
    assemblyEnd: 10_000_000,
    extraAssemblyNames: ['volvox2'],
    displayConfig: {},
    rpcCall: () => [],
  })
  const { display, view } = env.createDisplay({ displayedRegions })
  return { display, view, control }
}

async function settle(display: TestDisplay) {
  jest.advanceTimersByTime(700)
  await waitFor(() => {
    expect(display.isLoading).toBe(false)
    expect(display.coarseTierLoading).toBe(false)
  })
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.useRealTimers()
})

describe('the swap', () => {
  it('stands in past the threshold and suspends the detail fetch', async () => {
    const { display, view, control } = setup()
    view.zoomTo(1)
    await settle(display)
    expect(display.coarseTierActive).toBe(false)
    expect(display.fetchSuspended).toBe(false)
    expect(control.detailCalls).toHaveLength(1)
    expect(control.coarseCalls).toHaveLength(0)

    view.zoomTo(100)
    await settle(display)
    expect(display.coarseTierActive).toBe(true)
    expect(display.fetchSuspended).toBe(true)
    expect(control.coarseCalls).toHaveLength(1)
    expect(control.detailCalls).toHaveLength(1)
    expect(display.coarseTier.get(0)).toEqual({ tag: 'coarse' })
  })

  it('never stands in without a source', async () => {
    const { display, view, control } = setup({ withSource: false })
    view.zoomTo(100)
    await settle(display)
    expect(display.hasCoarseSource).toBe(false)
    expect(display.coarseTierActive).toBe(false)
    expect(control.coarseCalls).toHaveLength(0)
    expect(control.detailCalls).toHaveLength(1)
  })

  it('is loading until the read lands and the export waits with it', () => {
    const { display, view } = setup()
    view.zoomTo(100)
    display.markCanvasDrawn()
    expect(display.coarseTierActive).toBe(true)
    expect(display.displayPhase).toBe('loading')
    expect(display.svgReady).toBe(false)

    display.setCoarseTier(
      [{ displayedRegionIndex: 0, payload: { tag: 't' } }],
      {
        regions: view.bufferedVisibleRegions,
        key: display.coarseTierIssueKey,
      },
    )
    expect(display.displayPhase).toBe('ready')
    expect(display.svgReady).toBe(true)
  })

  it.each<[string, (d: TestDisplay, pan: () => void) => void]>([
    [
      'pan past the read',
      (_display, pan) => {
        pan()
      },
    ],
    [
      'setting the summary reads',
      display => {
        display.setSharedSetting(1)
      },
    ],
  ])(
    'holds an export after a %s until the new read lands',
    async (_n, move) => {
      const { display, view, control } = setup()
      view.zoomTo(100)
      await settle(display)
      expect(display.svgReady).toBe(true)

      move(display, () => {
        view.scrollTo(view.offsetPx + view.width * 4)
      })
      expect(display.coarseTierLoading).toBe(false)
      expect(display.svgReady).toBe(false)
      await settle(display)
      expect(control.coarseCalls).toHaveLength(2)
      expect(display.svgReady).toBe(true)
    },
  )

  it('hands a standing cancel to the foundation, which reads canceled', () => {
    const { display, view } = setup()
    view.zoomTo(100)
    display.markCanvasDrawn()
    expect(display.coarseTierActive).toBe(true)
    const seen: string[] = []
    const dispose = autorun(() => {
      seen.push(display.displayPhase)
    })

    display.cancelFetchByUser()
    expect(display.displayPhase).toBe('canceled')
    expect(display.svgReady).toBe(true)

    display.reload()
    expect(display.displayPhase).toBe('loading')
    display.setCoarseTier(
      [{ displayedRegionIndex: 0, payload: { tag: 't' } }],
      { regions: [], key: 'k' },
    )
    display.markCanvasDrawn()
    expect(display.displayPhase).toBe('ready')
    expect(seen).toEqual(['loading', 'canceled', 'loading', 'ready'])
    dispose()
  })

  it('clears the read on chromosome navigation', () => {
    const { display, view } = setup()
    view.zoomTo(100)
    display.setCoarseTier(
      [{ displayedRegionIndex: 0, payload: { tag: 't' } }],
      {
        regions: [],
        key: 'k',
      },
    )
    view.setDisplayedRegions([
      { assemblyName: 'volvox', start: 0, end: 8_000_000, refName: 'ctgA' },
    ])
    expect(display.coarseTierRead).toBeUndefined()
    expect(display.coarseTier.size).toBe(0)
  })
})

// The two tiers hold their own spans. A detail fetch zoomed in stamps
// `loadedRegions` with its narrow buffered span; the coarse read keeps the wide
// span it was issued over. Zooming back out then re-reads nothing: the held
// read still covers the viewport, whatever the detail stamp says.
describe('each tier holds its own span', () => {
  it('reuses a coarse read across a narrow detail fetch', async () => {
    const { display, view, control } = setup()
    view.zoomTo(100)
    await settle(display)
    display.markCanvasDrawn()
    expect(control.coarseCalls).toHaveLength(1)
    const wide = display.coarseTierRead!.regions[0]!.region

    view.zoomTo(1)
    await settle(display)
    expect(control.detailCalls).toHaveLength(1)
    const narrow = display.loadedRegions.get(0)!
    expect(narrow.end - narrow.start).toBeLessThan(wide.end - wide.start)
    expect(display.coarseTierRead!.regions[0]!.region).toBe(wide)

    view.zoomTo(100)
    await settle(display)
    expect(control.coarseCalls).toHaveLength(1)
    expect(display.displayPhase).toBe('ready')
  })

  it('re-reads once the viewport leaves the held read', async () => {
    const { display, view, control } = setup()
    view.zoomTo(100)
    await settle(display)
    expect(control.coarseCalls).toHaveLength(1)

    view.zoomTo(400)
    await settle(display)
    expect(control.coarseCalls).toHaveLength(2)
    expect(control.coarseCalls[1]!.regions[0]!.region.end).toBeGreaterThan(
      control.coarseCalls[0]!.regions[0]!.region.end,
    )
  })

  it('leaves the detail stamp where the coarse read landed', async () => {
    const { display, view } = setup()
    view.zoomTo(1)
    await settle(display)
    const stamped = display.loadedRegions.get(0)!

    view.zoomTo(100)
    await settle(display)
    expect(display.loadedRegions.get(0)).toBe(stamped)
    expect(display.regionPayloads.get(0)).toBe('detail')
  })
})

// The coarse read is the gate's measurement pass while the tier is up: the
// gate measures the coarse adapter, a refusal is the banner, and the detail
// fetch has nothing to re-measure so it stands down outright.
describe('the gate under the tier', () => {
  it('measures the coarse adapter and commits its bytes', async () => {
    const { display, view, control } = setup()
    control.coarseBytes = 1000
    view.zoomTo(100)
    await settle(display)
    expect(display.byteGateAdapterPath).toEqual(['adapter', 'coarseAdapter'])
    expect(display.byteEstimate?.bytes).toBe(1000)
    expect(display.regionTooLarge).toBe(false)
    expect(display.coarseTier.size).toBe(1)
  })

  it('raises the banner on a refused read and keeps the detail fetch down', async () => {
    const { display, view, control } = setup()
    control.coarseBytes = 1e9
    view.zoomTo(100)
    await settle(display)
    expect(display.regionTooLarge).toBe(true)
    expect(display.displayPhase).toBe('tooLarge')
    expect(display.fetchSuspended).toBe(true)
    expect(display.coarseTier.size).toBe(0)
    expect(control.detailCalls).toHaveLength(0)
  })

  it('drops the banner on a return to a view the held read covers', async () => {
    const { display, view, control } = setup()
    view.zoomTo(100)
    await settle(display)
    expect(display.regionTooLarge).toBe(false)

    control.coarseBytes = 1_000_000_000
    view.zoomTo(1000)
    await settle(display)
    expect(display.regionTooLarge).toBe(true)
    const refused = control.coarseCalls.length
    await settle(display)
    expect(control.coarseCalls).toHaveLength(refused)

    control.coarseBytes = 1000
    view.zoomTo(100)
    await settle(display)
    expect(display.regionTooLarge).toBe(false)
    expect(display.coarseTier.get(0)).toEqual({ tag: 'coarse' })
  })

  it('swaps by threshold alone, so a refused detail fetch keeps the banner', async () => {
    const { display, view, control } = setup()
    control.detailBytes = 1e9
    view.zoomTo(1)
    await settle(display)
    expect(display.regionTooLarge).toBe(true)
    expect(display.coarseTierActive).toBe(false)
    expect(display.byteGateAdapterPath).toEqual(['adapter'])
    expect(display.displayPhase).toBe('tooLarge')
  })
})

// A view showing two genomes with the track on one: the read and its covered
// check both take this track's genome. A read over every slice threw, and a
// check over every slice never found the other genome covered, so each commit
// fetched again.
describe('a track on one genome of two', () => {
  it('reads its own genome and settles', async () => {
    const { display, view, control } = setup({
      displayedRegions: [
        { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 50_000 },
        { assemblyName: 'volvox2', refName: 'ctgA', start: 0, end: 50_000 },
      ],
    })
    view.zoomTo(100)
    const visible: { assemblyName: string }[] = view.visibleBlocks
    expect(new Set(visible.map(r => r.assemblyName))).toEqual(
      new Set(['volvox', 'volvox2']),
    )
    await settle(display)
    expect(control.coarseCalls).toHaveLength(1)
    const read: CoarseTierRead = display.coarseTierRead!
    expect(new Set(read.regions.map(r => r.region.assemblyName))).toEqual(
      new Set(['volvox']),
    )

    await settle(display)
    await settle(display)
    expect(control.coarseCalls).toHaveLength(1)
  })

  // the read has no region to ask for there, so nothing ends a wait on it
  it.each([
    ['a setting the summary reads changed', undefined],
    ['the banner up', 1e12],
  ])(
    'is at rest with only the other genome on screen, %s',
    async (_n, bytes) => {
      const { display, view, control } = setup({
        displayedRegions: [
          { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 500_000 },
          { assemblyName: 'volvox2', refName: 'ctgA', start: 0, end: 500_000 },
        ],
      })
      control.coarseBytes = bytes
      view.zoomTo(100)
      await settle(display)
      expect(display.regionTooLarge).toBe(bytes !== undefined)
      expect(display.viewportEmpty).toBe(false)

      view.scrollTo(view.maxOffset)
      const visible: { assemblyName: string }[] = view.visibleBlocks
      expect(new Set(visible.map(r => r.assemblyName))).toEqual(
        new Set(['volvox2']),
      )
      display.setSharedSetting(1)
      await settle(display)
      expect(display.svgReady).toBe(true)
      expect(display.gateRemeasurePending).toBe(false)
    },
  )
})

function holdCoarseReads(control: Control) {
  let release = () => {}
  control.coarseHold = new Promise<void>(resolve => {
    release = resolve
  })
  return () => {
    control.coarseHold = undefined
    release()
  }
}

function holdDetailFetches(control: Control) {
  let release = () => {}
  control.detailHold = new Promise<void>(resolve => {
    release = resolve
  })
  return () => {
    control.detailHold = undefined
    release()
  }
}

async function readInFlight(display: TestDisplay, control: Control) {
  await waitFor(() => {
    expect(control.coarseCalls).toHaveLength(1)
    expect(display.coarseTierLoading).toBe(true)
  })
}

// A held summary read is stopped by what ends the user's interest in it: a
// move to another chromosome, whose payloads it would write at the indices of
// the new one, and the loading overlay's Cancel.
describe('a read in flight', () => {
  it('commits nothing once the view moves to another chromosome', async () => {
    const { display, view, control } = setup()
    control.coarseBytes = 1000
    const release = holdCoarseReads(control)
    view.zoomTo(100)
    await readInFlight(display, control)

    view.setDisplayedRegions([
      { assemblyName: 'volvox', start: 0, end: 8_000_000, refName: 'ctgA' },
    ])
    view.zoomTo(1)
    expect(display.coarseTierActive).toBe(false)
    release()
    await settle(display)

    expect(display.coarseTier.size).toBe(0)
    expect(display.coarseTierRead).toBeUndefined()
    expect(display.byteEstimate?.bytes).toBeUndefined()
    expect(display.coarseTierLoading).toBe(false)
  })

  it('commits nothing once the user cancels, and Retry reads again', async () => {
    const { display, view, control } = setup()
    const release = holdCoarseReads(control)
    view.zoomTo(100)
    await readInFlight(display, control)

    display.cancelFetchByUser()
    expect(display.coarseTierLoading).toBe(false)
    release()
    await settle(display)

    expect(display.coarseTier.size).toBe(0)
    expect(display.coarseTierRead).toBeUndefined()
    expect(display.displayPhase).toBe('canceled')

    display.reload()
    await settle(display)
    expect(control.coarseCalls).toHaveLength(2)
    expect(display.coarseTier.get(0)).toEqual({ tag: 'coarse' })
  })

  it('lands across a detail fetch, so zooming back out reads nothing', async () => {
    const { display, view, control } = setup()
    const release = holdCoarseReads(control)
    view.zoomTo(100)
    await readInFlight(display, control)

    view.zoomTo(1)
    jest.advanceTimersByTime(700)
    await waitFor(() => {
      expect(control.detailCalls).toHaveLength(1)
    })
    release()
    await settle(display)
    expect(display.coarseTier.get(0)).toEqual({ tag: 'coarse' })

    view.zoomTo(100)
    await settle(display)
    expect(control.coarseCalls).toHaveLength(1)
  })
})

// The tier arm asks `computeActivityPhase` with the tier's read in place of the
// detail fetch, so it takes every suppression and the first-paint term.
describe('the tier arm takes the shared activity terms', () => {
  const scaffolds: Region[] = Array.from({ length: 400 }, (_, i) => ({
    assemblyName: 'volvox',
    refName: 'ctgA',
    start: i * 1000,
    end: i * 1000 + 100,
  }))

  // `visibleBp` is 0 with no content block on screen, so a threshold over the
  // span (MAF's) cannot stand in here; one over the zoom alone can
  it('is at rest over a viewport holding no content block', async () => {
    const { display, view, control } = setup({
      displayedRegions: scaffolds,
      threshold: 0,
    })
    view.zoomTo(50)
    await settle(display)
    expect(view.hasVisibleContent).toBe(false)
    expect(display.coarseTierStandsIn).toBe(true)
    expect(control.coarseCalls).toHaveLength(0)
    expect(display.displayPhase).toBe('ready')
    expect(display.svgReady).toBe(true)
  })

  it('is loading until the canvas has painted', () => {
    const { display, view } = setup()
    view.zoomTo(100)
    display.setCoarseTier(
      [{ displayedRegionIndex: 0, payload: { tag: 't' } }],
      { regions: [], key: 'k' },
    )
    expect(display.displayPhase).toBe('loading')
    display.markCanvasDrawn()
    expect(display.displayPhase).toBe('ready')
  })
})

describe('painted under the tier', () => {
  it('is not held pending by detail regions a setting left behind', async () => {
    const { display, view } = setup()
    view.zoomTo(1)
    await settle(display)
    view.zoomTo(100)
    await settle(display)
    display.markCanvasDrawn()
    display.setDetailSetting(1)
    await settle(display)
    expect(display.staleSettingsDrawn).toBe(true)
    expect(display.displayPhase).toBe('ready')
    expect(display.painted).toBe(true)
  })

  it('is pending from a setting the summary reads until its re-read lands', async () => {
    const { display, view, control } = setup()
    view.zoomTo(100)
    await settle(display)
    display.markCanvasDrawn()
    display.setSharedSetting(1)
    expect(display.painted).toBe(false)
    await settle(display)
    expect(control.coarseCalls).toHaveLength(2)
    expect(display.painted).toBe(true)
  })
})

describe('a failed read', () => {
  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('of the summary leaves no error over the detail that replaced it', async () => {
    const { display, view, control } = setup()
    control.coarseError = new Error('summary down')
    const release = holdCoarseReads(control)
    view.zoomTo(100)
    await readInFlight(display, control)
    view.zoomTo(1)
    release()
    await settle(display)
    expect(display.coarseTierRead).toBeUndefined()
    expect(display.error).toBeUndefined()

    control.coarseError = undefined
    view.zoomTo(100)
    await settle(display)
    expect(display.coarseTier.get(0)).toEqual({ tag: 'coarse' })
  })

  it.each<[string, (d: TestDisplay, zoomTo: (n: number) => void) => void]>([
    [
      'setting',
      display => {
        display.setSharedSetting(1)
      },
    ],
    [
      'zoom',
      (_display, zoomTo) => {
        zoomTo(400)
      },
    ],
  ])(
    'of a summary a changed %s is about to replace does not stop the new read',
    async (_name, change) => {
      const { display, view, control } = setup()
      control.coarseError = new Error('summary down')
      const release = holdCoarseReads(control)
      view.zoomTo(100)
      await readInFlight(display, control)

      control.coarseError = undefined
      change(display, n => {
        view.zoomTo(n)
      })
      release()
      await waitFor(() => {
        expect(display.coarseTierLoading).toBe(false)
      })
      expect(control.coarseCalls).toHaveLength(1)
      expect(display.error).toBeUndefined()

      await settle(display)
      expect(control.coarseCalls).toHaveLength(2)
      expect(display.coarseTier.get(0)).toEqual({ tag: 'coarse' })
    },
  )

  it('of the detail leaves no error over the summary that replaced it', async () => {
    const { display, view, control } = setup()
    control.detailError = new Error('detail down')
    const release = holdDetailFetches(control)
    view.zoomTo(1)
    await waitFor(() => {
      expect(control.detailCalls).toHaveLength(1)
    })
    view.zoomTo(100)
    release()
    await settle(display)
    expect(display.error).toBeUndefined()
    expect(display.coarseTier.get(0)).toEqual({ tag: 'coarse' })

    control.detailError = undefined
    view.zoomTo(1)
    await settle(display)
    expect(display.regionPayloads.get(0)).toBe('detail')
  })

  it('of the tier on screen shows its error, and reads again once a setting clears it', async () => {
    const { display, view, control } = setup()
    control.coarseError = new Error('summary down')
    view.zoomTo(100)
    await settle(display)
    await settle(display)
    expect(display.displayPhase).toBe('error')
    expect(control.coarseCalls).toHaveLength(1)

    control.coarseError = undefined
    display.setDetailSetting(1)
    await settle(display)
    expect(control.coarseCalls).toHaveLength(2)
    expect(display.coarseTier.get(0)).toEqual({ tag: 'coarse' })
  })
})

it('a detail fetch ending while the summary is being read starts no second read', async () => {
  const { display, view, control } = setup()
  const releaseDetail = holdDetailFetches(control)
  view.zoomTo(1)
  await waitFor(() => {
    expect(control.detailCalls).toHaveLength(1)
  })
  const releaseCoarse = holdCoarseReads(control)
  view.zoomTo(100)
  await readInFlight(display, control)
  releaseDetail()
  await waitFor(() => {
    expect(display.regionPayloads.get(0)).toBe('detail')
  })
  jest.advanceTimersByTime(700)
  releaseCoarse()
  await settle(display)
  expect(control.coarseCalls).toHaveLength(1)
})
