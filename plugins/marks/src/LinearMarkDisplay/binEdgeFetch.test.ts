import { createDisplayTestEnvironment } from '@jbrowse/display-test-utils'
import LinearGenomeViewPlugin, {
  linearGenomeViewStateModelFactory,
} from '@jbrowse/plugin-linear-genome-view'
import WigglePlugin from '@jbrowse/plugin-wiggle'
import { waitFor } from '@testing-library/react'

import { configSchemaFactory } from './configSchema.ts'
import { holdsWholeBins, toBinEdges, windowPadBp } from './markRequest.ts'
import { stateModelFactory } from './model.ts'

import type { LinearMarkDisplayModel } from './model.ts'

const REGION = {
  refName: 'ctgA',
  start: 0,
  end: 9_500,
  assemblyName: 'volvox',
}

const NEEDED = [
  { region: { ...REGION, start: 3_300, end: 9_400 }, displayedRegionIndex: 0 },
]

const BINNED_MARKS = [
  {
    mark: 'bar',
    transform: [{ type: 'bin', step: 1000 }],
    encoding: { y: 'count' },
  },
]

const RAW_MARKS = [{ mark: 'bar', encoding: { y: 'score' } }]

async function setup(marks: unknown[], regions = [REGION]) {
  const env = createDisplayTestEnvironment<LinearMarkDisplayModel>({
    plugins: [new LinearGenomeViewPlugin(), new WigglePlugin()],
    trackType: 'FeatureTrack',
    adapter: { name: 'BedAdapter', config: { type: 'BedAdapter' } },
    displayName: 'LinearMarkDisplay',
    configSchema: () => configSchemaFactory(),
    stateModel: (pm, schema) => stateModelFactory(pm, schema),
    viewModel: linearGenomeViewStateModelFactory,
    displayConfig: { marks },
    regions,
    assemblyRegions: regions,
    onViewReady: view => {
      view.showAllRegions()
    },
    rpcCall: (_id, method) =>
      method === 'CoreGetEncodedLayers'
        ? Promise.resolve({ layers: [] })
        : new Promise(() => {}),
  })
  const { display, view } = env.createDisplay()
  // the mount fetch covers the whole region, so the plan goes quiet and the
  // only call left to read is the one each test makes
  await waitFor(() => {
    expect(display.loadedRegions.size).toBe(regions.length)
  })
  await waitFor(() => {
    expect(display.isLoading).toBe(false)
  })
  env.mockRpcCall.mockClear()
  return { display, view, mockRpcCall: env.mockRpcCall }
}

function fetchedRegion(mockRpcCall: jest.Mock) {
  const calls = mockRpcCall.mock.calls.filter(
    ([, method]) => method === 'CoreGetEncodedLayers',
  )
  expect(calls).toHaveLength(1)
  return (calls[0]![2] as { region: unknown }).region
}

test('a bin step widens the fetch and the loaded span to the bin edges it straddles', async () => {
  const { display, mockRpcCall } = await setup(BINNED_MARKS)

  display.fetchNeeded(NEEDED)

  // 9_500 rather than 10_000: the displayed region bounds the widening
  await waitFor(() => {
    expect(display.loadedRegions.get(0)).toMatchObject({
      start: 3_000,
      end: 9_500,
    })
  })
  expect(fetchedRegion(mockRpcCall)).toMatchObject({ start: 3_000, end: 9_500 })
})

// Edges off every bin the view's zoom resolves `auto` to, so a width taken
// from any step would move them.
const UNALIGNED = [
  { region: { ...REGION, start: 3_333, end: 9_377 }, displayedRegionIndex: 0 },
]

test.each([
  ['zoomed in past its range', { minBpPerPx: 1000 }],
  ['zoomed out past its range', { maxBpPerPx: 0.5 }],
])(
  'a binned mark %s leaves the fetch as it was handed',
  async (_, zoomRange) => {
    const { display, mockRpcCall } = await setup([
      ...RAW_MARKS,
      {
        mark: 'bar',
        transform: [{ type: 'bin', step: 'auto' }],
        encoding: { y: 'count' },
        ...zoomRange,
      },
    ])

    display.fetchNeeded(UNALIGNED)

    await waitFor(() => {
      expect(display.loadedRegions.get(0)).toMatchObject({
        start: 3_333,
        end: 9_377,
      })
    })
    expect(fetchedRegion(mockRpcCall)).toMatchObject({
      start: 3_333,
      end: 9_377,
    })
  },
)

test('a display with no bin step fetches the span it was handed', async () => {
  const { display, mockRpcCall } = await setup(RAW_MARKS)

  display.fetchNeeded(NEEDED)

  await waitFor(() => {
    expect(display.loadedRegions.get(0)).toMatchObject({
      start: 3_300,
      end: 9_400,
    })
  })
  expect(fetchedRegion(mockRpcCall)).toMatchObject({ start: 3_300, end: 9_400 })
})

test('a binned mark zoomed into range refetches a region that cuts its bins', async () => {
  const { display } = await setup([
    {
      mark: 'bar',
      transform: [{ type: 'bin', step: 1000 }],
      encoding: { y: 'count' },
    },
    {
      mark: 'bar',
      transform: [{ type: 'bin', step: 5000 }],
      encoding: { y: 'count' },
      minBpPerPx: 1000,
    },
  ])

  display.setRpcData(0, { layers: [] }, { ...REGION, start: 3_000, end: 9_000 })
  expect(display.regionHasData(0)).toBe(true)

  display.setRpcData(0, { layers: [] }, { ...REGION, start: 3_300, end: 9_000 })
  expect(display.regionHasData(0)).toBe(false)

  display.setRpcData(0, { layers: [] }, REGION)
  expect(display.regionHasData(0)).toBe(true)
})

test.each([0.3, 0.8, 1.2, 333.3, 1000])(
  'a span widened to the edges of a %s bp bin holds whole bins',
  step => {
    for (let start = 1; start < 4_000; start += 7) {
      const loaded = toBinEdges(
        { ...REGION, start, end: start + 801 },
        step,
        REGION,
      )
      expect(holdsWholeBins(loaded, step, REGION)).toBe(true)
    }
  },
)

const SMOOTHED = [
  {
    mark: { type: 'line', interpolate: 'linear' },
    transform: [
      { type: 'window', frame: [-5, 5], ops: [{ op: 'mean', field: 'score' }] },
    ],
  },
]
const lineLayer = {
  count: 0,
  skipped: 0,
  x: new Uint32Array(),
  x2: new Uint32Array(),
  yMin: Infinity,
  yMax: -Infinity,
  gapBp: 700,
}

test('a window reads past the span it loads by the frame the held rows measured', async () => {
  const { display, mockRpcCall } = await setup(SMOOTHED)
  display.setRpcData(0, { layers: [lineLayer] }, REGION)

  display.fetchNeeded(NEEDED)

  await waitFor(() => {
    expect(display.loadedRegions.get(0)).toMatchObject({
      start: 3_300,
      end: 9_400,
    })
  })
  // the displayed region bounds the read
  expect(fetchedRegion(mockRpcCall)).toMatchObject({ start: 2_600, end: 9_500 })
})

test('rows held from another zoom tier pad no window read', async () => {
  const { display, mockRpcCall } = await setup(SMOOTHED)
  display.setRpcData(
    0,
    {
      layers: [lineLayer],
      zoomRange: { minBpPerPx: 5000, maxBpPerPx: Infinity },
    },
    REGION,
  )
  mockRpcCall.mockClear()

  display.fetchNeeded(NEEDED)

  await waitFor(() => {
    expect(display.loadedRegions.get(0)).toMatchObject({ start: 3_300 })
  })
  expect(fetchedRegion(mockRpcCall)).toMatchObject({ start: 3_300, end: 9_400 })
})

test('rows held from a wider automatic bin pad no window read', async () => {
  const { display, view, mockRpcCall } = await setup([
    {
      mark: { type: 'line', interpolate: 'linear' },
      transform: [
        { type: 'bin', step: 'auto' },
        { type: 'aggregate', ops: [{ op: 'count' }] },
        { type: 'window', ops: [{ op: 'mean', field: 'count' }] },
      ],
    },
  ])
  display.setRpcData(0, { layers: [lineLayer] }, REGION)
  view.zoomTo(1)
  mockRpcCall.mockClear()

  display.fetchNeeded(NEEDED)

  await waitFor(() => {
    expect(display.loadedRegions.get(0)).toMatchObject({ start: 3_300 })
  })
  expect(fetchedRegion(mockRpcCall)).toMatchObject({ start: 3_300, end: 9_400 })
})

test('a smoothed line hidden at this zoom pads no read', async () => {
  const { display, mockRpcCall } = await setup([
    ...RAW_MARKS,
    { ...SMOOTHED[0], minBpPerPx: 1000 },
  ])
  const { gapBp, ...barLayer } = lineLayer
  display.setRpcData(0, { layers: [barLayer, lineLayer] }, REGION)

  display.fetchNeeded(NEEDED)

  await waitFor(() => {
    expect(display.loadedRegions.get(0)).toMatchObject({ start: 3_300 })
  })
  expect(fetchedRegion(mockRpcCall)).toMatchObject({ start: 3_300, end: 9_400 })
})

test('a region off screen pads no other region its window read', async () => {
  const other = { ...REGION, refName: 'ctgB' }
  const { display, mockRpcCall } = await setup(SMOOTHED, [REGION, other])
  display.setRpcData(0, { layers: [lineLayer] }, REGION)
  display.setRpcData(1, { layers: [{ ...lineLayer, gapBp: 3_000 }] }, other)

  display.fetchNeeded(NEEDED)

  await waitFor(() => {
    expect(display.loadedRegions.get(0)).toMatchObject({ start: 3_300 })
  })
  expect(fetchedRegion(mockRpcCall)).toMatchObject({ start: 2_600, end: 9_500 })
})

test('a zoom that rebins another mark keeps the pad of a line over raw rows', async () => {
  const { display, view, mockRpcCall } = await setup([
    {
      mark: 'bar',
      transform: [{ type: 'bin', step: 'auto' }],
      encoding: { y: 'count' },
    },
    ...SMOOTHED,
  ])
  const { gapBp, ...barLayer } = lineLayer
  display.setRpcData(0, { layers: [barLayer, lineLayer] }, REGION)
  view.zoomTo(1)
  expect(display.isCacheValid(0)).toBe(false)
  mockRpcCall.mockClear()

  display.fetchNeeded(NEEDED)

  await waitFor(() => {
    expect(display.loadedRegions.get(0)).toMatchObject({ start: 3_300 })
  })
  expect(fetchedRegion(mockRpcCall)).toMatchObject({ start: 2_600, end: 9_500 })
})

test.each([
  ['the same request', {}, 700],
  ['another y', { layers: [{ encoding: { y: 'other' }, path: {} }] }, 700],
  ['no row', { layers: [{ encoding: { y: 'score' }, path: {} }] }, 0],
  ['another adapter setting', { adapterConfig: { step: 10 } }, 0],
])('rows held under %s measure the pad or not', (name, change, pad) => {
  const row = name === 'no row' ? { row: 'sample' } : {}
  const held = {
    adapterConfig: { step: 1000 },
    layers: [{ encoding: { y: 'score', ...row }, path: {} }],
  }
  expect(
    windowPadBp({ ...held, ...change }, [true], {
      layers: [{ gapBp: 700 }],
      request: held,
    }),
  ).toBe(pad)
})
