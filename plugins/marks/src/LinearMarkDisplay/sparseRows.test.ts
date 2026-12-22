import { autorun } from 'mobx'

import { rowGapsOf, rowQuartileGaps } from './sparseRows.ts'
import { createLoadedDisplay, features } from './testEnv.ts'

import type { MarkRegionData } from './markList.ts'

function rects(starts: number[], width: number): MarkRegionData {
  return {
    layers: [
      {
        count: starts.length,
        skipped: 0,
        x: Uint32Array.from(starts),
        x2: Uint32Array.from(starts, s => s + width),
        color: new Uint32Array(starts.length),
        yMin: Infinity,
        yMax: -Infinity,
      },
    ],
  }
}

test('one row of 200,000 separate rects has a quartile gap', () => {
  const starts = Array.from({ length: 200_000 }, (_, i) => i * 10)
  const gaps = rowGapsOf(rects(starts, 4), [true])
  expect(rowQuartileGaps([gaps])).toEqual(new Map([[0, 6]]))
})

test('a quartile gap pools the regions, overlapping rects merged', () => {
  const quartiles = rowQuartileGaps([
    rowGapsOf(rects([0, 5, 100], 10), [true]),
    rowGapsOf(rects([0, 1000], 10), [true]),
    rowGapsOf(rects([0, 11], 10), [false]),
  ])
  expect(quartiles).toEqual(new Map([[0, 85]]))
})

test("a rect outside its zoom range takes no part in another's floor", () => {
  const sparse = Array.from({ length: 4 }, (_, i) => ({
    start: i * 2000,
    end: i * 2000 + 1,
    kind: 'sparse',
  }))
  const dense = Array.from({ length: 80 }, (_, i) => ({
    start: 2000 + i * 3,
    end: 2000 + i * 3 + 1,
    kind: 'dense',
  }))
  const { display } = createLoadedDisplay({
    config: {
      marks: [
        {
          mark: 'rect',
          transform: [{ type: 'filter', expr: "jexl:feature.kind=='sparse'" }],
        },
        { mark: 'rect', minBpPerPx: 1000 },
      ],
    },
    regions: [
      {
        refName: 'ctgA',
        start: 0,
        end: 10_000,
        assemblyName: 'volvox',
        features: features([...sparse, ...dense]),
      },
    ],
  })
  expect(display.markView.visible).toEqual([true, false])
  expect([...display.renderState.rowTable!.sparse]).toEqual([1])
})

function stacked(rowOf: (kind: 'sparse' | 'dense') => number) {
  const { display } = createLoadedDisplay({
    config: { marks: [{ mark: 'rect', encoding: { row: 'stack' } }] },
    regions: [
      {
        refName: 'ctgA',
        start: 0,
        end: 10_000,
        assemblyName: 'volvox',
        features: features([
          ...Array.from({ length: 4 }, (_, i) => ({
            start: i * 2000,
            end: i * 2000 + 1,
            stack: rowOf('sparse'),
          })),
          ...Array.from({ length: 80 }, (_, i) => ({
            start: 2000 + i * 3,
            end: 2000 + i * 3 + 1,
            stack: rowOf('dense'),
          })),
        ]),
      },
    ],
  })
  return display
}

test.each([
  [0, 1],
  [1, 0],
])(
  'with nothing splitting the features, dense row %d and sparse row %d each take their own floor',
  (dense, sparse) => {
    const display = stacked(kind => (kind === 'dense' ? dense : sparse))
    const { rowTable } = display.renderState
    expect([...rowTable!.slot]).toEqual([0, 1])
    expect(rowTable!.sparse[sparse]).toBe(1)
    expect(rowTable!.sparse[dense]).toBe(0)
    expect(display.rowTable).toBeUndefined()
    expect(display.rowCount).toBe(2)
  },
)

test('a stack past 2,048 rows draws with no table', () => {
  const display = stacked(kind => (kind === 'dense' ? 0 : 100_000))
  expect(display.renderState.rowTable).toBeUndefined()
  expect(display.rowCount).toBe(100_001)
})

test('a zoom step crossing no zoom range leaves the marks in view as they were', () => {
  const { display, view } = createLoadedDisplay({
    config: { marks: [{ mark: 'rect', maxBpPerPx: 5 }] },
  })
  view.zoomTo(4)
  let runs = 0
  const dispose = autorun(() => {
    runs += display.markView.visible.length
  })
  view.zoomTo(3)
  view.zoomTo(2)
  expect(runs).toBe(1)
  view.zoomTo(8)
  expect(display.markView.visible).toEqual([false])
  expect(runs).toBe(2)
  dispose()
})
