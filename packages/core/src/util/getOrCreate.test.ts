import { getOrCreate } from './getOrCreate.ts'

test('makes once per key, then returns the stored value', () => {
  const map = new Map<string, number[]>()
  getOrCreate(map, 'a', () => []).push(1)
  getOrCreate(map, 'a', () => []).push(2)
  expect(map.get('a')).toEqual([1, 2])
})

test('takes a WeakMap', () => {
  const map = new WeakMap<object, { n: number }>()
  const key = {}
  getOrCreate(map, key, () => ({ n: 0 })).n++
  expect(getOrCreate(map, key, () => ({ n: 0 })).n).toBe(1)
})

test('a stored undefined is a miss', () => {
  const map = new Map<string, number | undefined>([['a', undefined]])
  expect(getOrCreate(map, 'a', () => 3)).toBe(3)
  expect(map.get('a')).toBe(3)
})
