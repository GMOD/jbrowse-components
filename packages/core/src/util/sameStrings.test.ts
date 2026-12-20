import { sameItems, sameOptionalStrings, sameStrings } from './sameStrings.ts'

test('two lists are the same only elementwise', () => {
  expect(sameStrings(['a', 'b'], ['a', 'b'])).toBe(true)
  expect(sameStrings(['a', 'b'], ['b', 'a'])).toBe(false)
  expect(sameStrings(['a', 'b'], ['a', 'b', 'c'])).toBe(false)
  expect(sameStrings([], [])).toBe(true)
})

test('sameItems compares by the given equality', () => {
  const byX = (p: { x: number }, q: { x: number }) => p.x === q.x
  expect(sameItems([{ x: 1 }], [{ x: 1 }])).toBe(false)
  expect(sameItems([{ x: 1 }], [{ x: 1 }], byX)).toBe(true)
  expect(sameItems([[1, 2]], [[1, 2]], sameItems)).toBe(true)
})

test('two absent lists are equal, one absent list is not', () => {
  expect(sameOptionalStrings(undefined, undefined)).toBe(true)
  expect(sameOptionalStrings(undefined, [])).toBe(false)
  expect(sameOptionalStrings(['a'], ['a'])).toBe(true)
})
