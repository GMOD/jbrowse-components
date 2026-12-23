import { groupChipTops, groupDividerTops } from './groupLabelStyle.ts'

const stack = (n: number, height: number) =>
  Array.from({ length: n }, (_, i) => ({ top: i * height, height }))

const stackOf = (heights: number[]) => {
  let top = 0
  return heights.map(height => {
    const section = { top, height }
    top += height
    return section
  })
}

test('every section at least a chip tall gets its chip at its top', () => {
  expect(groupChipTops(stack(3, 100), 300)).toEqual([0, 100, 200])
})

// 40 lanes in 250 px are 6 px each: a chip per lane would stack 16 px chips
// over each other, so a lane gets one only a chip's height below the last
test('sections shorter than a chip label every few, from the topmost', () => {
  const tops = groupChipTops(stack(40, 6), 250)
  expect(tops.slice(0, 7)).toEqual([
    0,
    undefined,
    undefined,
    18,
    undefined,
    undefined,
    36,
  ])
  const drawn = tops.filter(t => t !== undefined)
  expect(drawn).toHaveLength(14)
  for (let i = 1; i < drawn.length; i++) {
    expect(drawn[i]! - drawn[i - 1]!).toBeGreaterThanOrEqual(16)
  }
})

// A facet with few rows beside facets with many: one short section must not
// take the chips off the tall ones, and a 0 px one must not take its
// neighbour's
test('a short or empty section leaves the tall sections their chips', () => {
  expect(groupChipTops(stackOf([200, 5, 200, 200]), 700)).toEqual([
    0,
    undefined,
    205,
    405,
  ])
  expect(groupChipTops(stackOf([200, 0, 200, 0, 0, 30]), 700)).toEqual([
    0,
    undefined,
    200,
    undefined,
    undefined,
    400,
  ])
})

test('the topmost keeps its chip however short the stack', () => {
  expect(groupChipTops(stack(2, 5), 250)).toEqual([0, undefined])
  expect(groupChipTops(stack(3, 0), 250)).toEqual([0, undefined, undefined])
})

test('counts from the topmost section on screen', () => {
  const scrolled = stack(10, 8).map(s => ({ ...s, top: s.top - 20 }))
  expect(groupChipTops(scrolled, 250)).toEqual([
    undefined,
    undefined,
    -4,
    undefined,
    12,
    undefined,
    28,
    undefined,
    44,
    undefined,
  ])
})

test('dividers of sections thinner than their gap thin to one every 4 px, the same ones at any scroll', () => {
  const thin = stack(200, 0.5)
  const drawn = (scrollTop: number) =>
    groupDividerTops(
      thin.map(s => ({ top: s.top - scrollTop })),
      100,
    ).flatMap((top, i) => (top === undefined ? [] : [i]))
  expect(drawn(0)).toHaveLength(25)
  expect(drawn(0).slice(0, 3)).toEqual([1, 9, 17])
  expect(drawn(3)).toEqual(drawn(0).filter(i => i * 0.5 >= 3))
})

test('sections with room keep every divider but the first, and an empty one adds none', () => {
  expect(groupDividerTops(stackOf([50, 5, 0, 50]), 300)).toEqual([
    undefined,
    50,
    55,
    undefined,
  ])
})
