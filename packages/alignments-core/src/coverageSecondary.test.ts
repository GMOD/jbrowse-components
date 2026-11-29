import { secondaryDepthAt, secondaryDepthRuns } from './coverageSecondary.ts'

const START = 1000

describe('the per-base secondary depth the tooltip reads', () => {
  const runs = secondaryDepthRuns(Float32Array.of(0, 2, 2, 3, 0, 0, 1), START)

  test('is stored as the positions where it changes', () => {
    expect([...runs.secondaryDepthRunStarts]).toEqual([
      START + 1,
      START + 3,
      START + 4,
      START + 6,
      START + 7,
    ])
    expect([...runs.secondaryDepthRunValues]).toEqual([2, 3, 0, 1, 0])
  })

  test('reads back at every position, and as 0 outside the region', () => {
    expect(
      [-1, 0, 1, 2, 3, 4, 5, 6, 7, 50].map(i =>
        secondaryDepthAt(runs, START + i),
      ),
    ).toEqual([0, 0, 2, 2, 3, 0, 0, 1, 0, 0])
  })

  test('is empty for a pileup with no secondary alignments', () => {
    const none = secondaryDepthRuns(new Float32Array(0), START)
    expect(none.secondaryDepthRunStarts).toHaveLength(0)
    expect(secondaryDepthAt(none, START)).toBe(0)
  })
})
