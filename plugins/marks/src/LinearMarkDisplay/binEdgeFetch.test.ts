import { createDisplayTestEnvironment } from '@jbrowse/display-test-utils'
import LinearGenomeViewPlugin, {
  linearGenomeViewStateModelFactory,
} from '@jbrowse/plugin-linear-genome-view'
import WigglePlugin from '@jbrowse/plugin-wiggle'
import { waitFor } from '@testing-library/react'

import { configSchemaFactory } from './configSchema.ts'
import { holdsWholeBins, toBinEdges, windowPadBp } from './markRequest.ts'
import { stateModelFactory } from './model.ts'
import { features, workerResult } from './testEnv.ts'

import type { LinearMarkDisplayModel } from './model.ts'
import type { Region } from '@jbrowse/core/util'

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

const countBy = (step: number | string) => ({
  mark: 'bar',
  transform: [
    { type: 'bin', step },
    { type: 'aggregate', ops: [{ op: 'count' }] },
  ],
  encoding: { y: 'count' },
})

test('bins of two widths each count whole across the edge a region loads to', async () => {
  const { display, view, mockRpcCall } = await setup([
    countBy(500),
    countBy(300),
  ])
  view.zoomTo(1)
  view.scrollTo(5_000)
  const everyTen = features(
    Array.from({ length: 950 }, (_, i) => ({ start: i * 10, end: i * 10 + 1 })),
  )
  mockRpcCall.mockImplementation(
    (_id: string, _method: string, { region }: { region: Region }) =>
      Promise.resolve(
        workerResult(
          display,
          everyTen.filter(
            f => f.get('start') >= region.start && f.get('end') <= region.end,
          ),
        ),
      ),
  )

  display.fetchNeeded([
    {
      region: { ...REGION, start: 3_700, end: 8_000 },
      displayedRegionIndex: 0,
    },
  ])

  await waitFor(() => {
    expect(display.loadedRegions.get(0)).toMatchObject({
      start: 3_500,
      end: 8_100,
    })
  })
  expect(fetchedRegion(mockRpcCall)).toMatchObject({ start: 3_300, end: 8_500 })
  const countsInside = display.rpcDataMap
    .get(0)!
    .layers.map(({ x, x2, y }) => [
      ...new Set([...y!].filter((_, i) => x2[i]! > 3_500 && x[i]! < 8_100)),
    ])
  expect(countsInside).toEqual([[50], [30]])
})

test('a region loads out to the edges of its widest bin beside a narrow one, so a pan there fetches nothing', async () => {
  const { display } = await setup([countBy(5_000), countBy(50)])

  display.fetchNeeded([
    {
      region: { ...REGION, start: 6_000, end: 6_800 },
      displayedRegionIndex: 0,
    },
  ])

  await waitFor(() => {
    expect(display.loadedRegions.get(0)).toMatchObject({
      start: 5_000,
      end: 9_500,
    })
  })
})

test.each([
  ['two widths', [countBy(500), countBy(300)]],
  ['a fraction beside a whole width', [countBy(333.3), countBy(1000)]],
  ['two fractions', [countBy(1.1), countBy(0.3)]],
  ['an automatic width', [countBy('auto'), countBy(700)]],
  ['a width past the region', [countBy(20_000), countBy(300)]],
])('a region fetched under %s is not fetched again', async (_, marks) => {
  const { display, view } = await setup(marks)
  view.zoomTo(1)
  view.scrollTo(4_000)
  await waitFor(() => {
    expect(display.isLoading).toBe(false)
  })

  for (const start of [0, 1, 3_300, 3_333, 3_987]) {
    const region = { ...REGION, start, end: 9_377 }
    display.dropLoadedRegion(0)
    display.fetchNeeded([{ region, displayedRegionIndex: 0 }])
    await waitFor(() => {
      expect(display.loadedRegions.get(0)).toBeDefined()
    })
    expect(display.isCacheValid(0)).toBe(true)
    expect(display.loadedRegions.get(0)!.start).toBeLessThanOrEqual(start)
    expect(display.loadedRegions.get(0)!.end).toBeGreaterThanOrEqual(9_377)
  }
})

test.each([
  [[0.3]],
  [[0.8]],
  [[1.1]],
  [[333.3]],
  [[1000]],
  [[500, 300]],
  [[1.1, 0.3]],
  [[333.3, 1000, 70]],
])('a fetch under %s bp bins reads whole every bin it loads', steps => {
  for (let start = 1; start < 4_000; start += 7) {
    const asked = { ...REGION, start, end: start + 801 }
    const loaded = toBinEdges(asked, steps, REGION)
    const read = toBinEdges(loaded, steps, REGION)
    expect(loaded.start).toBeLessThanOrEqual(asked.start)
    expect(loaded.end).toBeGreaterThanOrEqual(asked.end)
    expect(holdsWholeBins(read, loaded, steps, REGION)).toBe(true)
    for (const step of steps) {
      const first = Math.floor(loaded.start / step + 1e-6) * step
      const last = Math.ceil(loaded.end / step - 1e-6) * step
      expect(read.start).toBeLessThanOrEqual(first + 1e-3)
      expect(read.end).toBeGreaterThanOrEqual(Math.min(REGION.end, last - 1e-3))
    }
  }
})

// The second is hidden at the 4 bp/px it is fetched at, and no fetch follows the
// zoom that shows it.
test.each([
  ['drawing', 1, {}],
  ['hidden until a zoom', 4, { maxBpPerPx: 2 }],
])(
  'a bin counting feature ends, %s, counts one that ends on the edge a region loads from',
  async (_, fetchedAt, zoomRange) => {
    const ends = {
      ...zoomRange,
      mark: 'bar',
      transform: [
        { type: 'bin', step: 500, field: 'end' },
        { type: 'aggregate', ops: [{ op: 'count' }] },
      ],
      encoding: { y: 'count' },
    }
    const { display, view, mockRpcCall } = await setup([countBy(500), ends])
    view.zoomTo(fetchedAt)
    view.scrollTo(5_000)
    const everyTen = features(
      Array.from({ length: 950 }, (_, i) => ({
        start: i * 10,
        end: i * 10 + 10,
      })),
    )
    mockRpcCall.mockImplementation(
      (_id: string, _method: string, { region }: { region: Region }) =>
        Promise.resolve(
          workerResult(
            display,
            everyTen.filter(
              f => f.get('end') > region.start && f.get('start') < region.end,
            ),
          ),
        ),
    )

    display.fetchNeeded([
      {
        region: { ...REGION, start: 3_700, end: 8_000 },
        displayedRegionIndex: 0,
      },
    ])

    await waitFor(() => {
      expect(display.loadedRegions.get(0)).toMatchObject({
        start: 3_500,
        end: 8_000,
      })
    })
    view.zoomTo(1)
    expect(display.isCacheValid(0)).toBe(true)
    const { x, x2, y } = display.rpcDataMap.get(0)!.layers[1]!
    expect([
      ...new Set([...y!].filter((_, i) => x2[i]! > 3_500 && x[i]! < 8_000)),
    ]).toEqual([50])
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
  frameBp: 700,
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

test('a window under a line writing its own gapBp reads past by its frame too', async () => {
  const { display, mockRpcCall } = await setup([
    { ...SMOOTHED[0], mark: { ...SMOOTHED[0]!.mark, gapBp: 20_000 } },
  ])
  display.setRpcData(0, { layers: [lineLayer] }, REGION)

  display.fetchNeeded(NEEDED)

  await waitFor(() => {
    expect(display.loadedRegions.get(0)).toMatchObject({ start: 3_300 })
  })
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
  const { frameBp, ...barLayer } = lineLayer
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
  display.setRpcData(1, { layers: [{ ...lineLayer, frameBp: 3_000 }] }, other)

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
  const { frameBp, ...barLayer } = lineLayer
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
  [
    'another gapBp',
    { layers: [{ encoding: { y: 'score' }, path: { gapBp: 5 } }] },
    700,
  ],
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
      layers: [{ frameBp: 700 }],
      request: held,
    }),
  ).toBe(pad)
})
