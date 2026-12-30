import { stageByteEstimate } from '@jbrowse/display-test-utils'
import { waitFor } from '@testing-library/react'

import {
  REGION,
  createTestEnvironment,
  features,
  workerResult,
} from './testEnv.ts'

const BARS = [{ mark: 'bar', encoding: { y: 'score' } }]
const TWO_SOURCES = features([
  { source: 'mom', start: 0, end: 400, score: 7 },
  { source: 'dad', start: 500, end: 900, score: 4 },
])
const OTHER_SOURCES = features([
  { source: 'kid', start: 0, end: 400, score: 3 },
  { source: 'gran', start: 500, end: 900, score: 9 },
])
const LISTED = [{ name: 'dad' }, { name: 'mom' }, { name: 's2' }]
const OTHER = { ...REGION, refName: 'ctgB' }

// Two displayed regions and a listing naming three sources, none of them the
// two the second region's features name.
async function twoRegionsListed() {
  const env = createTestEnvironment({ marks: BARS, rows: 'source' }, [
    REGION,
    OTHER,
  ])
  env.mockRpcCall.mockImplementation((_sessionId: string, method: string) =>
    method === 'MarkGetRowSources'
      ? Promise.resolve({ field: 'source', sources: LISTED })
      : new Promise(() => {}),
  )
  const { display } = env.createDisplay()
  await waitFor(() => {
    expect(display.shownRows).toHaveLength(3)
  })
  return display
}

function displayListing(
  listing: Promise<unknown>,
  settings: Record<string, unknown> = { rows: 'source' },
) {
  const env = createTestEnvironment({ marks: BARS, ...settings })
  env.mockRpcCall.mockImplementation((_sessionId: string, method: string) =>
    method === 'MarkGetRowSources' ? listing : new Promise(() => {}),
  )
  const { display } = env.createDisplay()
  display.setRpcData(0, workerResult(display, TWO_SOURCES), REGION)
  return display
}

test('the export waits for the row listing, which adds the rows no feature in view names', async () => {
  let land!: (value: unknown) => void
  const display = displayListing(new Promise(resolve => (land = resolve)))
  expect(display.drawnRows.map(row => row.name)).toEqual(['dad', 'mom'])
  expect(display.svgReady).toBe(false)

  land({ field: 'source', sources: LISTED })
  await waitFor(() => {
    expect(display.svgReady).toBe(true)
  })
  expect(display.drawnRows.map(row => row.name)).toEqual(['dad', 'mom', 's2'])
})

test('a declared run does not start on the rows the features alone name', async () => {
  let land!: (value: unknown) => void
  const display = displayListing(new Promise(resolve => (land = resolve)))
  expect(display.shownRows).toHaveLength(2)
  expect(display.autoClusterReady).toBe(false)

  land({ field: 'source', sources: LISTED })
  await waitFor(() => {
    expect(display.autoClusterReady).toBe(true)
  })
  expect(display.shownRows).toHaveLength(3)
})

test('a failed listing lets the export draw the rows the features name', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const error = jest.spyOn(console, 'error').mockImplementation(() => {})
  const display = displayListing(Promise.reject(new Error('no listing')))
  await waitFor(() => {
    expect(display.svgReady).toBe(true)
  })
  expect(display.drawnRows.map(row => row.name)).toEqual(['dad', 'mom'])
  expect(display.autoClusterReady).toBe(true)
  warn.mockRestore()
  error.mockRestore()
})

test('an adapter that lists no rows lets the export draw the rows the features name', async () => {
  const display = displayListing(Promise.resolve(undefined))
  await waitFor(() => {
    expect(display.svgReady).toBe(true)
  })
  expect(display.dataSuperseded).toBe(false)
  expect(display.drawnRows.map(row => row.name)).toEqual(['dad', 'mom'])
})

test('a display drawing no rows from a listing never waits on one', () => {
  const display = displayListing(new Promise(() => {}), {})
  expect(display.svgReady).toBe(true)
})

// `discoveredRows` is the listing's sources plus every value the features name
// beside them, so a listing-backed display grows rows as regions land too: a
// run on the first region's rows alone sorts a subset and leaves
// `computeClusterHierarchy` a tree too small to draw against the rest.
test('a declared run waits for every region on screen, listed rows or not', async () => {
  const display = await twoRegionsListed()
  expect(display.autoClusterReady).toBe(false)

  display.setRpcData(0, workerResult(display, TWO_SOURCES), REGION)
  expect(display.shownRows).toHaveLength(3)
  expect(display.autoClusterReady).toBe(false)

  display.setRpcData(1, workerResult(display, OTHER_SOURCES), OTHER)
  expect(display.shownRows.map(row => row.name)).toEqual([
    'dad',
    'mom',
    's2',
    'gran',
    'kid',
  ])
  expect(display.autoClusterReady).toBe(true)
})

// What the gate reads is `dataSettled`, not `svgReady`: `awaitingDependentData`
// *is* this run being due, and `svgReady` waits on that, so a gate reading
// `svgReady` is a gate waiting for its own answer. MobX refuses that outright
// — "Cycle detected in computation LinearMarkDisplay.awaitingDependentData" —
// and threw from every reader of either getter, the scrim and the export
// included, for exactly the declarative run the gate exists for. The tests
// above never set `runClustering`, so `!!self.runClustering &&` short-circuited
// and no test read the gate from the side the app does.
test('a declared run that is due does not ask a gate that waits for it', async () => {
  const display = await twoRegionsListed()
  display.setRpcData(0, workerResult(display, TWO_SOURCES), REGION)
  display.setRpcData(1, workerResult(display, OTHER_SOURCES), OTHER)
  display.setRunClustering(true)

  expect(display.autoClusterReady).toBe(true)
  // the run is due, so the scrim and the export wait for the rows it orders
  expect(display.awaitingDependentData).toBe(true)
  expect(display.svgReady).toBe(false)
  // and the data it clusters has landed
  expect(display.dataSettled).toBe(true)
})

// A refused region is kept out of `loadedRegions` on purpose, and an errored
// one never arrives, so coverage alone would never come: the run would never
// fire and never clear its own flag. `dataSettled` carries both terminals.
test('a region that will never land does not hold a declared run shut for ever', async () => {
  const refused = await twoRegionsListed()
  refused.setRpcData(0, workerResult(refused, TWO_SOURCES), REGION)
  expect(refused.autoClusterReady).toBe(false)
  stageByteEstimate(refused, refused.gateByteLimit * 4)
  expect(refused.regionTooLarge).toBe(true)
  expect(refused.autoClusterReady).toBe(true)

  const failed = await twoRegionsListed()
  failed.setRpcData(0, workerResult(failed, TWO_SOURCES), REGION)
  expect(failed.autoClusterReady).toBe(false)
  failed.setError(new Error('ctgB would not load'))
  expect(failed.autoClusterReady).toBe(true)
})
