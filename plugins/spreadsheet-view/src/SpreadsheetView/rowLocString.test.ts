import { ownLocString } from './rowLocString.ts'

import type { RowDerived } from './SpreadsheetModel.tsx'

function row(rest: Record<string, unknown>, derived: RowDerived) {
  return {
    id: 0,
    cellData: {},
    derived,
    feature: {
      uniqueId: 'f',
      refName: 'chr1',
      start: 10_000,
      end: 10_001,
      ...rest,
    },
  }
}

test('a small variant is shown base by base, an insertion is not', () => {
  expect(ownLocString(row({ ALT: ['A'] }, { size: 1 }))).toBe(
    'chr1:9951..10051',
  )
  expect(
    ownLocString(row({ ALT: ['<INS>'] }, { svType: 'INS', size: 1 })),
  ).toBe('chr1:9501..10501')
})

test('a paired row of no SV class is not a small variant', () => {
  expect(ownLocString(row({}, { size: 1, mate: 'chr2:5' }))).toBe(
    'chr1:9501..10501',
  )
})
