import { createLoadedDisplay, makeSource } from './testEnv.ts'

import type { WiggleSourceData } from '@jbrowse/wiggle-core'

function source(
  name: string,
  bins: [start: number, end: number, score: number][],
): WiggleSourceData {
  const scores = Float32Array.from(bins.map(b => b[2]))
  return {
    ...makeSource(name),
    featurePositions: Uint32Array.from(bins.flatMap(b => [b[0], b[1]])),
    featureScores: scores,
    featureMinScores: scores,
    featureMaxScores: scores,
    numFeatures: bins.length,
  }
}

const load = (...sources: WiggleSourceData[]) =>
  createLoadedDisplay({
    config: { encoding: { y: { scale: { domain: [0, 100] } } } },
    regions: [{ sources }],
  }).display

test('a value answers at its height on the axis, and only over its own bases', () => {
  const display = load(
    source('a', [
      [0, 100, 0],
      [100, 200, 100],
      [200, 300, 50],
    ]),
  )
  const at = (start: number, end = start) =>
    display.scoreMarksAt({ refName: 'ctgA', start, end })
  const { yTop, plotHeight } = display.plotGeometry
  expect(at(150)).toEqual([{ start: 100, end: 200, score: 100, y: yTop }])
  expect(at(0)[0]!.y).toBeCloseTo(yTop + plotHeight)
  expect(at(200)[0]!.y).toBeCloseTo(yTop + plotHeight / 2)
  expect(at(50, 250).map(m => m.score)).toEqual([0, 100, 50])
  expect(at(5000)).toEqual([])
  expect(display.scoreMarksAt({ refName: 'ctgB', start: 0, end: 1 })).toEqual(
    [],
  )
})

test('each source answers on its own row', () => {
  const display = load(
    source('a', [[0, 100, 100]]),
    source('b', [[0, 100, 100]]),
  )
  display.setRowLayout(true)
  const [a, b] = display.scoreMarksAt({ refName: 'ctgA', start: 0, end: 1 })
  expect(b!.y - a!.y).toBeCloseTo(display.plotGeometry.plotHeight / 2)
})

// The axis's end is the canvas's edge, which cut a mark lying on it in half.
test.each([
  ['a point', { mark: 'point', encoding: { size: 8 } }, 4],
  ['a line', { mark: 'line', encoding: { strokeWidth: 6 } }, 3],
  ['a bar', { mark: 'bar' }, 0],
])(
  '%s at either end of the axis stands in by its own reach, where the axis says',
  (_, config, inset) => {
    const { display } = createLoadedDisplay({
      config: {
        ...config,
        encoding: {
          y: { scale: { domain: [0, 100] } },
          ...('encoding' in config ? config.encoding : {}),
        },
      },
      regions: [
        {
          sources: [
            source('a', [
              [0, 100, 0],
              [100, 200, 100],
            ]),
          ],
        },
      ],
    })
    const [low, high] = display.scoreMarksAt({
      refName: 'ctgA',
      start: 0,
      end: 200,
    })
    const { yTop, plotHeight } = display.plotGeometry
    expect(high!.y).toBeCloseTo(yTop + inset)
    expect(low!.y).toBeCloseTo(yTop + plotHeight - inset)
    const { yTop: axisTop, yBottom } = display.axes[0]!.ticks
    expect(axisTop).toBeCloseTo(high!.y)
    expect(yBottom).toBeCloseTo(low!.y)
  },
)
