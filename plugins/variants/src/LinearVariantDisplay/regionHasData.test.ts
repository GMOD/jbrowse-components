import { waitFor } from '@testing-library/react'

import { RECORDS_BAND_OFF, createTestEnvironment } from './testEnv.ts'

// One RPC serves every region of a fetch and its payload replaces the last one
// whole, while `fetchRegionsBatched` marks loaded only the regions it issued.
// A region an earlier batch loaded therefore keeps its `loadedRegions` entry
// with no data behind it, and read as cache-valid it draws blank when the
// viewport comes back inside its span. `regionHasData` answers off the regions
// the held payload was committed for, so `isCacheValid` refuses that entry.
const REGIONS = [
  { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 5000 },
  { assemblyName: 'volvox', refName: 'ctgA', start: 5000, end: 10_000 },
]

function twoRegionsLoaded() {
  const { display, view } = createTestEnvironment({
    displayConfig: RECORDS_BAND_OFF,
  }).createDisplay()
  view.setDisplayedRegions(REGIONS)
  display.setLoadedRegion(0, REGIONS[0]!, undefined)
  display.setLoadedRegion(1, REGIONS[1]!, undefined)
  return display
}

function payload() {
  return { perRegionCellData: {} } as unknown as Parameters<
    ReturnType<typeof twoRegionsLoaded>['setCellData']
  >[0]
}

test('a loaded region whose data the last payload replaced is not cache-valid', () => {
  const display = twoRegionsLoaded()
  display.setCellData(payload(), [0, 1])
  expect(display.isCacheValid(0)).toBe(true)
  expect(display.isCacheValid(1)).toBe(true)

  display.setCellData(payload(), [1])
  expect(display.isCacheValid(1)).toBe(true)
  expect(display.isCacheValid(0)).toBe(false)
})

// `regionHasData` records the regions the commit named, not the payload's
// keys, so a payload that names no region is still read as answered and an
// empty region is not refetched forever.
test('an empty region the fetch covered stays cache-valid', () => {
  const display = twoRegionsLoaded()
  display.setCellData(payload(), [0, 1])
  expect(display.isCacheValid(0)).toBe(true)
})

test('clearing the payload clears every region', () => {
  const display = twoRegionsLoaded()
  display.setCellData(payload(), [0, 1])
  display.clearDisplaySpecificData()
  expect(display.isCacheValid(0)).toBe(false)
  expect(display.isCacheValid(1)).toBe(false)
})

// Regular mode draws each variant at its genomic position, so its payload
// answers at every zoom; only the matrix records the zoom it fetched at.
test('a fetch at genomic positions stays current across a zoom', async () => {
  jest.useFakeTimers()
  const { display, view, mockRpcCall } = createTestEnvironment({
    displayConfig: RECORDS_BAND_OFF,
  }).createDisplay()
  mockRpcCall.mockImplementation((_sid: string, method: string) =>
    method === 'MultiSampleVariantGetSources'
      ? Promise.resolve({ sources: [{ name: 'HG001' }], warnings: [] })
      : method === 'MultiSampleVariantGetCellData'
        ? Promise.resolve({
            perRegionCellData: {},
            samplePloidy: {},
            rowNames: [],
            hasPhasedOrHaploid: false,
            colorRead: undefined,
            hasConsequence: false,
            hasSvType: false,
            hasPhaseSet: false,
            simplifiedFeatures: [],
            genotypeDict: [],
            sampleNames: ['HG001'],
            recordCounts: [],
          })
        : Promise.resolve([]),
  )
  view.setDisplayedRegions([
    { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 50_000 },
  ])
  view.zoomTo(20)
  jest.advanceTimersByTime(1000)
  await jest.runAllTimersAsync()
  await waitFor(() => {
    expect(display.dataCurrent).toBe(true)
  })

  view.zoomTo(10)
  expect(display.cellDataBpPerPx).toBeUndefined()
  expect(display.dataCurrent).toBe(true)
  jest.useRealTimers()
})

// The matrix fetches the visible span alone, so every frame of a drag leaves
// what it loaded.
test('dragging the genotype matrix refetches no faster than the debounce', async () => {
  jest.useFakeTimers()
  const { display, view, mockRpcCall } = createTestEnvironment({
    displayConfig: RECORDS_BAND_OFF,
  }).createDisplay()
  let fetches = 0
  mockRpcCall.mockImplementation(async (_sid: string, method: string) => {
    if (method === 'MultiSampleVariantGetSources') {
      return { sources: [{ name: 'HG001' }], warnings: [] }
    }
    if (method === 'MultiSampleVariantGetCellData') {
      fetches++
      return {
        perRegionCellData: { matrix: { featureInfo: [] } },
        samplePloidy: {},
        rowNames: [],
        simplifiedFeatures: [],
        genotypeDict: [],
        sampleNames: ['HG001'],
        recordCounts: [],
      }
    }
    return []
  })
  view.setDisplayedRegions([
    { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 50_000 },
  ])
  view.zoomTo(10)
  view.scrollTo(0)
  display.setVariantLayout('columns')
  await jest.advanceTimersByTimeAsync(5000)
  expect(display.viewportWithinLoadedData).toBe(true)

  const before = fetches
  for (let i = 0; i < 125; i++) {
    view.horizontalScroll(5)
    await jest.advanceTimersByTimeAsync(16)
  }
  jest.useRealTimers()
  expect(fetches).toBeGreaterThan(before)
  // 2 s of drag
  expect(fetches - before).toBeLessThanOrEqual(5)
})
