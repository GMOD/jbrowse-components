import { SimpleFeature } from '@jbrowse/core/util'

import { NO_OPS } from './alignmentOps.ts'
import { showsRepeatNotice } from './repeatNotice.ts'

const withoutRibbon = (upperBp: number, lowerBp: number) =>
  new SimpleFeature({
    uniqueId: `without-${upperBp}-${lowerBp}`,
    refName: 'ctg',
    start: 0,
    end: 0,
    type: 'withoutRibbon',
    repeatBpWithoutRibbon: upperBp,
    mateRepeatBpWithoutRibbon: lowerBp,
    mate: { assemblyName: 'b', refName: 'ctg', start: 0, end: 0 },
  })

const pairs = [
  { upper: 'a', lower: 'b', key: 'a|b', row: 1 },
  { upper: 'b', lower: 'c', key: 'b|c', row: 2 },
]

const held = (bp: [number, number][]) =>
  new Map(
    bp.map(([upperBp, lowerBp], i) => [
      pairs[i]!.key,
      { links: [withoutRibbon(upperBp, lowerBp)], ops: NO_OPS },
    ]),
  )

test('one side of one pair at 1 kb shows the notice, though the pair has no ribbon', () => {
  expect(showsRepeatNotice(pairs, held([[0, 1000]]))).toBe(true)
})

test('sides under 1 kb each show no notice, however many pairs add up past it', () => {
  expect(
    showsRepeatNotice(
      pairs,
      held([
        [999, 999],
        [999, 999],
      ]),
    ),
  ).toBe(false)
})

test('a pair the stack does not show shows no notice', () => {
  expect(showsRepeatNotice(pairs.slice(1), held([[5000, 5000]]))).toBe(false)
})
