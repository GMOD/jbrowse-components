import {
  makeFeatureData,
  makeFlatbushItem,
} from '../RenderFeatureDataRPC/testUtils.ts'
import { foldsNames } from './layoutQueries.ts'
import {
  namesDrawn,
  rowsOf,
  settledFitDisplay,
  spanFeatureData,
} from './spanFeatures.fixture.ts'

// A named feature, and a column of unnamed sub-pixel boxes 12 deep at 10
// bp/px: past the fit bar, short of ADR-037's 25.
const marks = Array.from({ length: 12 }, (_, i) => `mark${i}`)

function columnTrack(namedIsGene: boolean) {
  return settledFitDisplay(
    spanFeatureData([
      {
        featureId: 'named',
        startBp: 0,
        endBp: 3000,
        gene: namedIsGene,
        named: true,
      },
      ...marks.map(featureId => ({
        featureId,
        startBp: 6000,
        endBp: 6005,
        box: true,
      })),
    ]),
    10,
  )
}

test('a fitted track folds a column of sub-pixel boxes before it gives up a gene name', () => {
  const { display, dispose } = columnTrack(true)
  display.setHeight(40)
  expect(display.fitStage.level).toBe('decimated')
  expect(namesDrawn(display)).toEqual(['named'])
  expect(rowsOf(display, marks)).toBe(1)
  dispose()
})

test('a track naming no gene keeps the column stacked', () => {
  const { display, dispose } = columnTrack(false)
  display.setHeight(40)
  expect(rowsOf(display, marks)).toBe(12)
  dispose()
})

test('a name folded off screen is no name the reader lost', () => {
  const data = new Map([
    [
      0,
      makeFeatureData({
        flatbushItems: [
          makeFlatbushItem({ featureId: 'folded', foldedName: true }),
          makeFlatbushItem({ featureId: 'plain' }),
        ],
      }),
    ],
  ])
  expect(foldsNames(data)).toBe(true)
  expect(foldsNames(data, new Set(['folded']))).toBe(true)
  expect(foldsNames(data, new Set(['plain']))).toBe(false)
})
