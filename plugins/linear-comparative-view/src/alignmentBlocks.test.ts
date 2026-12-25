import { blocksOf } from './alignmentBlocks.ts'

const WINDOW = 27_000

function placed(
  start: number,
  end: number,
  record?: string,
  weight = end - start,
) {
  return { placement: { start, end }, weight, record }
}

const byRecord = (p: { record?: string }) => p.record

// SV-ins-10k-100k: one walk's record split at its 54 kb insertion
test('the runs of one record a window and more apart are one block', () => {
  const runs = [placed(0, 13_000, 'walk'), placed(67_000, 81_000, 'walk')]
  expect(blocksOf(runs, WINDOW).map(b => [b.lo, b.hi])).toEqual([
    [0, 13_000],
    [67_000, 81_000],
  ])
  expect(
    blocksOf(runs, WINDOW, undefined, { joinOf: byRecord }).map(b => [
      b.lo,
      b.hi,
    ]),
  ).toEqual([[0, 81_000]])
})

test('two records a window and more apart stay two blocks', () => {
  const runs = [placed(0, 13_000, 'a'), placed(67_000, 81_000, 'b')]
  expect(
    blocksOf(runs, WINDOW, undefined, { joinOf: byRecord }).map(b => [
      b.lo,
      b.hi,
    ]),
  ).toEqual([
    [0, 13_000],
    [67_000, 81_000],
  ])
})

test('without the floor no cluster is set aside', () => {
  const runs = [placed(0, 26_000), placed(200_000, 200_100)]
  expect(blocksOf(runs, WINDOW).map(b => [b.lo, b.hi])).toEqual([[0, 26_000]])
  expect(
    blocksOf(runs, WINDOW, undefined, { floor: false }).map(b => [b.lo, b.hi]),
  ).toEqual([
    [0, 26_000],
    [200_000, 200_100],
  ])
})

test('across a gap in the assembly two sides are one block where both fit, however long the gap, and two where they do not', () => {
  const across = (gap: number, side: number, bp: number) =>
    blocksOf(
      [placed(0, side), placed(side + gap, side + gap + side)],
      WINDOW,
      undefined,
      { gaps: [{ start: side, end: side + gap, bp }] },
    ).map(b => [b.lo, b.hi])
  expect(across(100, 13_000, 1000)).toEqual([[0, 26_100]])
  expect(across(500_000, 13_000, 1000)).toEqual([[0, 526_000]])
  // the window walked twice, once on either side
  expect(across(100, WINDOW, 0)).toEqual([
    [0, WINDOW],
    [WINDOW + 100, 2 * WINDOW + 100],
  ])
  expect(across(500_000, WINDOW, 0)).toHaveLength(2)
})
