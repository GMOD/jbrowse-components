import { blockGap, blockPartSpans } from './centerOnBlock.ts'

const block = {
  start: 1_000_000,
  end: 2_000_000,
  mateStart: 5_000_000,
  mateEnd: 6_100_000,
  count: 64,
}
const lengths = { own: 23_000_000, mate: 24_000_000 }

test('an end of a reversed block faces the far end of its mate', () => {
  const left = blockPartSpans(block, 'left', -1, lengths)
  expect(left.own).toEqual({ start: 975_000, end: 1_025_000 })
  expect(left.mate).toEqual({ start: 6_075_000, end: 6_125_000 })
  const right = blockPartSpans(block, 'right', -1, lengths)
  expect(right.own).toEqual({ start: 1_975_000, end: 2_025_000 })
  expect(right.mate).toEqual({ start: 4_975_000, end: 5_025_000 })
})

test('an end of a forward block faces the same end of its mate', () => {
  expect(blockPartSpans(block, 'left', 1, lengths).mate.start).toBe(4_975_000)
  expect(blockPartSpans(block, 'right', 1, lengths).mate.start).toBe(6_075_000)
})

test('a window beside a contig end stops at it', () => {
  const near = { ...block, start: 10_000, end: 23_000_000 }
  expect(blockPartSpans(near, 'left', 1, lengths).own.start).toBe(0)
  expect(blockPartSpans(near, 'right', 1, lengths).own.end).toBe(23_000_000)
})

test('the gap shrinks with the shorter contig', () => {
  expect(blockGap(248_000_000, 195_000_000)).toBe(100_000)
  expect(blockGap(4_641_652, 5_132_068)).toBe(46_417)
})
