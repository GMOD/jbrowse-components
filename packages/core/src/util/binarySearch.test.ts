import { lowerBound, partitionPoint, upperBound } from './binarySearch.ts'

describe('partitionPoint', () => {
  test('an empty range returns its start', () => {
    expect(partitionPoint(0, 0, () => true)).toBe(0)
    expect(partitionPoint(5, 5, () => false)).toBe(5)
  })

  test('all before returns hi, none before returns lo', () => {
    expect(partitionPoint(2, 9, () => true)).toBe(9)
    expect(partitionPoint(2, 9, () => false)).toBe(2)
  })

  test('finds the first index past the prefix', () => {
    for (let split = 0; split <= 10; split++) {
      expect(partitionPoint(0, 10, i => i < split)).toBe(split)
    }
  })

  test('never asks about an index outside [lo, hi)', () => {
    const asked: number[] = []
    partitionPoint(3, 8, i => {
      asked.push(i)
      return i < 6
    })
    expect(asked.every(i => i >= 3 && i < 8)).toBe(true)
  })

  // `lo + hi` past 2^31 is negative under `>> 1`; `>>> 1` holds while the
  // sum stays below 2^32, so for any index up to 2^31
  test('indices whose sum passes 2^31', () => {
    const lo = 2 ** 30
    const hi = 2 ** 31
    const split = 2 ** 31 - 12_345
    expect(partitionPoint(lo, hi, i => i < split)).toBe(split)
  })
})

describe('lowerBound and upperBound', () => {
  const sorted = new Uint32Array([1, 3, 3, 3, 7])

  test('bracket a run of duplicates', () => {
    expect(lowerBound(sorted, 3)).toBe(1)
    expect(upperBound(sorted, 3)).toBe(4)
  })

  test('targets outside the values', () => {
    expect(lowerBound(sorted, 0)).toBe(0)
    expect(upperBound(sorted, 0)).toBe(0)
    expect(lowerBound(sorted, 8)).toBe(5)
    expect(upperBound(sorted, 7)).toBe(5)
  })

  test('targets between values', () => {
    expect(lowerBound(sorted, 4)).toBe(4)
    expect(upperBound(sorted, 4)).toBe(4)
  })

  test('an empty array', () => {
    expect(lowerBound([], 5)).toBe(0)
    expect(upperBound([], 5)).toBe(0)
  })

  test('from and to bound the search to one run', () => {
    // two ascending runs, [5, 9) and [2, 4), as a multi-run array holds them
    const runs = [5, 6, 9, 2, 3, 4]
    expect(lowerBound(runs, 4, 3)).toBe(5)
    expect(lowerBound(runs, 7, 0, 3)).toBe(2)
    expect(upperBound(runs, 9, 0, 3)).toBe(3)
    expect(lowerBound(runs, 100, 3, 3)).toBe(3)
  })

  test('agree with a linear scan', () => {
    const values = [0, 0, 1, 2, 2, 2, 5, 8, 8, 13]
    for (let t = -1; t <= 14; t++) {
      expect(lowerBound(values, t)).toBe(values.filter(v => v < t).length)
      expect(upperBound(values, t)).toBe(values.filter(v => v <= t).length)
    }
  })
})
