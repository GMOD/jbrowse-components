import { orientAlignment } from './orientAlignment.ts'

test('a reverse-strand row seen from its query keeps the mismatches its cs states', () => {
  // `minimap2 -c --cs` writes both tags, and its cg says M over a mismatch
  const row = { cg: '100M', cs: ':40*ag:59', strand: -1 }
  expect(orientAlignment({ ...row, flip: true })).toEqual({
    CIGAR: '59=1X40=',
    cs: undefined,
  })
  expect(orientAlignment({ ...row, flip: false })).toEqual({
    CIGAR: '100M',
    cs: ':40*ag:59',
  })
})
