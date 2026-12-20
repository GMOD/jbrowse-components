import { createLoadedDisplay, makeSource } from './testEnv.ts'

// Issue #4279: an xyplot bar whose score sits on the origin has zero height,
// so it paints nothing and a stretch of zeros reads as a hole in the track.
// The display hands the renderers a floor for bar height (`minBarHeightPx`,
// in CSS px), which every backend grows away from the origin. A row several
// sources share gets 0: the floored bar would mark whichever source drew last
// rather than the one it belongs to.

function makeDisplay(
  sources: ReturnType<typeof makeSource>[],
  config: Record<string, unknown> = {},
) {
  return createLoadedDisplay({
    config: { rows: { field: 'source' }, ...config },
    regions: [{ sources }],
  }).display
}

test('a source on its own floors its xyplot bars 1px by default', () => {
  const display = makeDisplay([makeSource('a')])
  expect(display.minBarHeight).toBe(1)
  expect(display.renderState.minBarHeightPx).toBe(1)
})

test('minBarHeight is configurable, and 0 restores the unfloored bar', () => {
  expect(
    makeDisplay([makeSource('a')], { minBarHeight: 3 }).renderState
      .minBarHeightPx,
  ).toBe(3)
  expect(
    makeDisplay([makeSource('a')], { minBarHeight: 0 }).renderState
      .minBarHeightPx,
  ).toBe(0)
})

test('one row per source keeps the floor for every source', () => {
  const display = makeDisplay([makeSource('a'), makeSource('b')], {
    rows: { field: 'source' },
    minBarHeight: 3,
  })
  expect(display.wiggleRows.map(row => row.sources.length)).toEqual([1, 1])
  expect(display.renderState.minBarHeightPx).toBe(3)
})

test('an overlay sharing one row passes no floor', () => {
  const display = makeDisplay([makeSource('a'), makeSource('b')], {
    rows: { field: '' },
    minBarHeight: 3,
  })
  expect(display.wiggleRows.map(row => row.sources.length)).toEqual([2])
  expect(display.renderState.minBarHeightPx).toBe(0)
})

test('a grouped row overlaying several sources passes no floor', () => {
  const display = makeDisplay(
    [
      { ...makeSource('a'), group: 'g' },
      { ...makeSource('b'), group: 'g' },
      { ...makeSource('c'), group: 'h' },
    ],
    { rows: { field: 'group' }, minBarHeight: 3 },
  )
  expect(display.wiggleRows.map(row => row.sources.length)).toEqual([2, 1])
  expect(display.renderState.minBarHeightPx).toBe(0)
})

test('a single source in an overlay still keeps the floor', () => {
  const display = makeDisplay([makeSource('a')], {
    rows: { field: '' },
    minBarHeight: 3,
  })
  expect(display.renderState.minBarHeightPx).toBe(3)
})
