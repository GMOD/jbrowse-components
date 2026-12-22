import { keepEntries } from './keepEntries.ts'

test('keeps an entry while every member is the same reference', () => {
  const keep = keepEntries<number, { a?: number[]; b?: number[] }>()
  const a = [1]
  const b = [2]
  const first = keep([
    [0, { a, b }],
    [1, { a }],
  ])
  const second = keep([
    [0, { a, b: [2] }],
    [1, { a }],
  ])
  expect(second.get(0)).not.toBe(first.get(0))
  expect(second.get(0)).toEqual({ a, b })
  expect(second.get(1)).toBe(first.get(1))
})

test('forgets a departed key', () => {
  const keep = keepEntries<number, { a: number[] }>()
  const a = [1]
  const first = keep([[0, { a }]])
  keep([])
  expect(keep([[0, { a }]]).get(0)).not.toBe(first.get(0))
})
