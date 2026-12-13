import { indexesOnAdd } from './indexableAdapters.ts'

test('annotation formats index on add, variant formats and the rest do not', () => {
  expect(indexesOnAdd('Gff3TabixAdapter')).toBe(true)
  expect(indexesOnAdd('GtfAdapter')).toBe(true)
  expect(indexesOnAdd('GenbankAdapter')).toBe(true)
  expect(indexesOnAdd('VcfTabixAdapter')).toBe(false)
  expect(indexesOnAdd('VcfAdapter')).toBe(false)
  expect(indexesOnAdd('BamAdapter')).toBe(false)
  expect(indexesOnAdd(undefined)).toBe(false)
})
