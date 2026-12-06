import {
  namesDrawn,
  settledFitDisplay,
  spanFeatureData,
} from './spanFeatures.fixture.ts'

import type { SpanSpec } from './spanFeatures.fixture.ts'

// Tall bodies keep the gap between the gene floor and the labelled floor under
// one label row, so a height exists where only the gene names' solve fits.
const BODY_PX = 60

// A gene piled over nameless marks, whose name costs a row; crowded other
// names closing the window; off screen, an isolated name the other tier keeps
// at any finite factor, at no measured cost.
const piled: SpanSpec[] = [
  { featureId: 'first', startBp: 0, endBp: 25 },
  { featureId: 'p1', startBp: 50, endBp: 200 },
  { featureId: 'p2', startBp: 50, endBp: 200 },
  { featureId: 'p3', startBp: 50, endBp: 200 },
  { featureId: 'piled', startBp: 50, endBp: 200, gene: true, named: true },
]
const crowdedOthers = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    featureId: `other${i}`,
    startBp: 560 + i * 23,
    endBp: 580 + i * 23,
    named: true,
  }))
const closing: SpanSpec[] = [
  { featureId: 'blocker', startBp: 790, endBp: 798 },
  { featureId: 'offscreen', startBp: 5000, endBp: 5030, named: true },
]

function namesAt(specs: SpanSpec[], heights: number[]) {
  const { display, dispose } = settledFitDisplay(
    spanFeatureData(specs, BODY_PX),
    1,
  )
  expect(display.fitMeasureFeatureIds?.has('offscreen')).toBe(false)
  const names = heights.map(h => {
    display.setHeight(h)
    return namesDrawn(display)
  })
  dispose()
  return names
}

test('past the kept-name cap, a fitted track keeps the gene name that fits when the other names solve to off-screen ones', () => {
  // `lone` is hemmed in by nameless neighbours: its name costs little but
  // reads less room than `piled`'s.
  const specs = [
    ...piled,
    { featureId: 'before', startBp: 350, endBp: 440 },
    { featureId: 'lone', startBp: 450, endBp: 500, gene: true, named: true },
    { featureId: 'after', startBp: 510, endBp: 550 },
    ...crowdedOthers(10),
    ...closing,
  ]
  expect(namesAt(specs, [21, 22])).toEqual([['lone'], ['lone']])
})

test('within the kept-name cap, the fallback still weighs every name before the gene names alone', () => {
  // `tight` is a narrow non-gene name 1 bp from nameless neighbours, and
  // `closer` hems in the last crowded name.
  const specs = [
    ...piled,
    { featureId: 'before', startBp: 370, endBp: 449 },
    { featureId: 'tight', startBp: 450, endBp: 460, named: true },
    { featureId: 'after', startBp: 461, endBp: 550 },
    ...crowdedOthers(3),
    { featureId: 'closer', startBp: 629, endBp: 780 },
    ...closing,
  ]
  expect(namesAt(specs, [20, 21, 22]).slice(1)).toEqual([
    ['tight', 'other0'],
    ['tight', 'other0'],
  ])
})
