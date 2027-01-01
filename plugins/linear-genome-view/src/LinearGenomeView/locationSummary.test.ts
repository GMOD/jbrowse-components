import { coversGenome, locationSummary } from './locationSummary.ts'

const spans = (assemblyName: string, ...names: string[]) =>
  names.map(refName => ({ assemblyName, refName, start: 0, end: 100 }))

test('a whole genome is named as one', () => {
  expect(locationSummary(spans('a', '1', '2', 'X'), true)).toBe('Whole genome')
})

test('several regions are counted, then named in the order drawn', () => {
  expect(locationSummary(spans('a', '3', '1', '8'), false)).toBe(
    '3 regions: 3, 1, 8',
  )
  expect(locationSummary(spans('a', '3', '1', '3'), false)).toBe(
    '3 regions: 3, 1',
  )
})

test('the pieces of one chromosome read as the span they cover', () => {
  expect(
    locationSummary(
      [
        { assemblyName: 'a', refName: '1', start: 5000, end: 6000 },
        { assemblyName: 'a', refName: '1', start: 1000, end: 2000 },
      ],
      false,
    ),
  ).toBe('2 pieces of 1:1,001..6,000')
})

test('one region, and regions of two assemblies, keep their exact locations', () => {
  expect(locationSummary(spans('a', '1'), false)).toBeUndefined()
  const both = [...spans('a', '1', '2'), ...spans('b', '1', '2')]
  expect(locationSummary(both, false)).toBeUndefined()
  expect(locationSummary(both, true)).toBeUndefined()
})

test('a genome is covered in any order, and not by part of a chromosome', () => {
  const genome = spans('a', '1', '2', 'X')
  expect(coversGenome(spans('a', 'X', '1', '2'), genome)).toBe(true)
  expect(coversGenome(spans('a', '1', '2'), genome)).toBe(false)
  expect(
    coversGenome(
      [
        ...spans('a', '1', '2'),
        { assemblyName: 'a', refName: 'X', start: 0, end: 50 },
      ],
      genome,
    ),
  ).toBe(false)
  // a genome of one sequence is that sequence's own location
  expect(coversGenome(spans('a', '1'), spans('a', '1'))).toBe(false)
})
