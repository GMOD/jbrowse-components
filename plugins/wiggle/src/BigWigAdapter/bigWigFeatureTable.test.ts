import { numberReaderOf, readerOf } from '@jbrowse/core/util/featureTable'
import { runTransforms } from '@jbrowse/core/util/featureTransforms'

import { wiggleRowsTable } from './bigWigFeatureTable.ts'

function table(scores: number[]) {
  const values = Float32Array.from(scores)
  return wiggleRowsTable(
    {
      starts: Uint32Array.from(scores.map((_, i) => i * 10)),
      ends: Uint32Array.from(scores.map((_, i) => i * 10 + 10)),
      scores: values,
      minScores: values,
      maxScores: values,
      count: scores.length,
    },
    'ctgA',
    { kind: 'value', read: () => 'volvox' },
    { kind: 'value', read: () => false },
  )
}

// A bbi file can carry a NaN score, and `getFeatureTable` hands bbi's arrays
// to the mark pipeline whole where `processFeaturesFromArrays` drops such a
// row for the wiggle display. The row was absent to a filter and present to
// everything that reads a value, so `score valid: true` and a facet on the
// same column disagreed about it.
test('a NaN score is a row holding no score, to a filter and to a reader alike', () => {
  const rows = table([1, Number.NaN, 3])
  const score = rows.column('score')
  expect([0, 1, 2].map(readerOf(score))).toEqual([1, undefined, 3])
  expect([0, 1, 2].map(i => rows.row(i).get('score'))).toEqual([
    1,
    undefined,
    3,
  ])
  expect([0, 1, 2].map(readerOf(rows.column('minScore')))).toEqual([
    1,
    undefined,
    3,
  ])
  expect([0, 1, 2].map(readerOf(rows.column('maxScore')))).toEqual([
    1,
    undefined,
    3,
  ])
  // The filter is the reader that already answered this way: `predicateLane`
  // drops the flag and `numberTest` reads a NaN as missing whichever way it is
  // set. So this is the agreement the flag buys, not a test of the flag.
  const kept = (valid: boolean) =>
    runTransforms(rows, [
      { type: 'filter', predicates: [{ field: 'score', valid }] },
    ]).length
  expect(kept(true)).toBe(2)
  expect(kept(false)).toBe(1)
})

// The plot still reads the NaN itself: a numeric channel answers `NaN` for a
// row with no value, which is what the encoder counts as skipped and what the
// two backends must not be handed as a number.
test('a numeric channel reads the NaN, and the positions keep their plain lane', () => {
  const rows = table([1, Number.NaN, 3])
  expect([0, 1, 2].map(numberReaderOf(rows.column('score')))).toEqual([
    1,
    Number.NaN,
    3,
  ])
  expect([0, 1, 2].map(readerOf(rows.column('start')))).toEqual([0, 10, 20])
})
