import { readsJoiningRegions } from './joinedReads.ts'

test('sums the reads behind every arc crossing the seam, over the lanes', () => {
  expect(
    readsJoiningRegions(
      new Map([
        ['HP1', [{ support: 24 }, { support: 2 }]],
        ['HP2', []],
        ['', [{ support: 1 }]],
      ]),
    ),
  ).toBe(27)
})

test('counts a cluster of pairs between chromosomes once, over the lanes', () => {
  expect(
    readsJoiningRegions(
      new Map([
        [
          '+',
          [
            { support: 3, cluster: 0 },
            { support: 3, cluster: 0 },
            { support: 2, cluster: 1 },
          ],
        ],
        ['-', [{ support: 3, cluster: 0 }, { support: 4 }]],
      ]),
    ),
  ).toBe(9)
})

test('is zero where no arc crosses', () => {
  expect(readsJoiningRegions(new Map())).toBe(0)
  expect(readsJoiningRegions(new Map([['', []]]))).toBe(0)
})
