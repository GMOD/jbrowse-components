import { mergeSkippedPieces } from './compute.ts'

const piece = (refName: string, start: number, end: number) => ({
  refName,
  start,
  end,
})

test('a piece bridging two already there folds them into one', () => {
  const into = [
    piece('chr12', 100, 200),
    piece('chr10', 5, 9),
    piece('chr12', 300, 400),
  ]
  mergeSkippedPieces(into, [piece('chr12', 150, 350)])
  expect(into).toEqual([piece('chr12', 100, 400), piece('chr10', 5, 9)])
})
