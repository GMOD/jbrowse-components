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
const LISTED = [{ name: 'dad' }, { name: 'mom' }, { name: 's2' }]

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

test('a declared run on a log axis waits for its domain, or for regions holding nothing', async () => {
  const OTHER = { ...REGION, refName: 'ctgB' }
  const listed = async (type: 'linear' | 'log') => {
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
    display.setScaleType(type)
    await waitFor(() => {
      expect(display.shownRows).toHaveLength(3)
    })
    expect(display.domain).toBeUndefined()
    return display
  }
  expect((await listed('linear')).autoClusterReady).toBe(true)

  const scored = await listed('log')
  expect(scored.autoClusterReady).toBe(false)
  scored.setRpcData(0, workerResult(scored, TWO_SOURCES), REGION)
  expect(scored.domain).toBeDefined()
  expect(scored.autoClusterReady).toBe(true)

  const empty = await listed('log')
  empty.setRpcData(0, workerResult(empty, []), REGION)
  expect(empty.autoClusterReady).toBe(false)
  empty.setRpcData(1, workerResult(empty, []), OTHER)
  expect(empty.domain).toBeUndefined()
  expect(empty.autoClusterReady).toBe(true)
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

// With no source listed every row is one a loaded region named, and the run
// reads every region, so a run on the first region's rows alone would sort two
// of the four and leave `computeClusterHierarchy` a tree too small to draw.
test('a declared run on the rows the features name waits for every region on screen', async () => {
  const OTHER = { ...REGION, refName: 'ctgB' }
  const env = createTestEnvironment({ marks: BARS, rows: 'source' }, [
    REGION,
    OTHER,
  ])
  env.mockRpcCall.mockImplementation((_sessionId: string, method: string) =>
    method === 'MarkGetRowSources'
      ? Promise.resolve(undefined)
      : new Promise(() => {}),
  )
  const { display } = env.createDisplay()
  display.setRpcData(0, workerResult(display, TWO_SOURCES), REGION)
  await waitFor(() => {
    expect(display.rowListingSettled).toBe(true)
  })
  expect(display.shownRows).toHaveLength(2)
  expect(display.autoClusterReady).toBe(false)

  display.setRpcData(
    1,
    workerResult(
      display,
      features([
        { source: 'kid', start: 0, end: 400, score: 3 },
        { source: 'gran', start: 500, end: 900, score: 9 },
      ]),
    ),
    OTHER,
  )
  expect(display.shownRows).toHaveLength(4)
  expect(display.autoClusterReady).toBe(true)
})

// A log axis waits for its domain, or for a loaded viewport holding no value
// the domain would fold. `statsInView` folds the marks drawing at this zoom
// and their finite extremes alone, so neither a value only a mark outside its
// zoom range carries nor an unvalued mark's instances can ever become a
// domain: counting either as a value held waits for it to go away for ever.
test('a declared run on a log axis is not stuck on a value no drawn mark plots', async () => {
  const env = createTestEnvironment({
    marks: [
      // draws, and plots nothing: its y names a field no feature carries
      { mark: 'bar', encoding: { y: 'unplotted' } },
      // draws, and stands at no value, so its extremes stay infinite
      { mark: 'rect' },
      // holds the only values, and its zoom range keeps it off
      { mark: 'bar', encoding: { y: 'score' }, maxBpPerPx: 0.01 },
    ],
    rows: 'source',
  })
  env.mockRpcCall.mockImplementation((_sessionId: string, method: string) =>
    method === 'MarkGetRowSources'
      ? Promise.resolve({ field: 'source', sources: LISTED })
      : new Promise(() => {}),
  )
  const { display } = env.createDisplay()
  display.setScaleType('log')
  await waitFor(() => {
    expect(display.shownRows).toHaveLength(3)
  })
  display.setRpcData(0, workerResult(display, TWO_SOURCES), REGION)

  expect(display.drawingMarkIndices).toEqual([0, 1])
  expect(display.rowCompare).toEqual({ mark: 0, by: 'y' })
  expect(
    display.featurePayloads
      .get(0)!
      .layers.map(l => [l.count, Number.isFinite(l.yMin)]),
  ).toEqual([
    [0, false],
    [2, false],
    [2, true],
  ])
  expect(display.domain).toBeUndefined()
  expect(display.autoClusterReady).toBe(true)
})
