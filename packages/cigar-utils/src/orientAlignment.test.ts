import { orientAlignment } from './orientAlignment.ts'

test('a row states the mismatches of its cs on either strand, from either side', () => {
  // `minimap2 -c --cs` writes both tags, and its cg says M over a mismatch
  const cigar = (strand: number, flip: boolean) =>
    orientAlignment({ cg: '100M', cs: ':40*ag:59', strand, flip }).CIGAR
  expect(cigar(1, false)).toBe('40=1X59=')
  expect(cigar(1, true)).toBe('40=1X59=')
  expect(cigar(-1, false)).toBe('40=1X59=')
  expect(cigar(-1, true)).toBe('59=1X40=')
})
