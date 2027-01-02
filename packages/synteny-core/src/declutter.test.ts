import {
  floorZoom,
  isUntangled,
  noShortFloor,
  shortFloorOf,
  widerEndPx,
} from './declutter.ts'

import type { AxisSpans } from './declutter.ts'

type Row = [start: number, length: number, mateLength?: number]

const BP_PER_PX = 1_000_000

function axes(rows: Row[], bpPerPx = BP_PER_PX): [AxisSpans, AxisSpans] {
  const refNameIds = new Uint32Array(rows.length)
  return [
    {
      starts: rows.map(r => r[0]),
      ends: rows.map(r => r[0] + r[1]),
      refNameIds,
      bpPerPx,
    },
    {
      starts: rows.map(r => r[0]),
      ends: rows.map(r => r[0] + (r[2] ?? r[1])),
      refNameIds,
      bpPerPx,
    },
  ]
}

const many = (count: number, length: number, from = 0): Row[] =>
  Array.from({ length: count }, (_, i) => [from + i * 200_000, length])

// two whole-arm chains, and the scraps a liftOver file carries beside them
const CHAINS: Row[] = [
  [0, 50_000_000],
  [60_000_000, 40_000_000],
]
const MAMMALS = [...CHAINS, ...many(400, 300)]

test('scraps beside whole-arm chains are hidden', () => {
  expect(shortFloorOf(axes(MAMMALS))).toEqual({
    px: 0.1,
    hidden: 400,
    total: 402,
    whole: [],
  })
})

// the alignments `on` names lie on one picked sequence apiece, the rest on none
const pickOn = (names: string[], on: (i: number) => number) => ({
  names,
  onTarget: false,
  at: on,
})

test('a pick made of short alignments draws whole, and one with long ones does not', () => {
  const at = (i: number) => (i < 2 ? 0 : i >= MAMMALS.length - 10 ? 1 : -1)
  const floorFor = (...names: string[]) =>
    shortFloorOf(
      axes(MAMMALS),
      undefined,
      pickOn(names, i => names.indexOf(['long', 'small'][at(i)]!)),
    )
  const plain = { px: 0.1, hidden: 400, total: 402, whole: [] }
  expect(floorFor('long')).toEqual(plain)
  const small = { px: 0.1, hidden: 390, total: 402, whole: ['small'] }
  expect(floorFor('small')).toEqual(small)
  expect(floorFor('long', 'small')).toEqual(small)
})

test('a pick holding most of the short alignments brings back none of the others', () => {
  const pick = pickOn(['most'], i => (i >= 12 ? 0 : -1))
  expect(shortFloorOf(axes(MAMMALS), undefined, pick)).toMatchObject({
    px: 0.1,
    hidden: 10,
  })
})

test('a pick keeping just half its length draws whole', () => {
  const half = (long: number): Row[] => [
    ...MAMMALS,
    [110_000_000, long],
    ...many(4, 50_000, 120_000_000),
  ]
  const pick = pickOn(['half'], i => (i >= MAMMALS.length ? 0 : -1))
  const wholeAt = (long: number) =>
    shortFloorOf(axes(half(long)), undefined, pick).whole
  expect(wholeAt(200_000)).toEqual(['half'])
  expect(wholeAt(200_001)).toEqual([])
})

test('a pick with no alignments changes no count', () => {
  const pick = pickOn(['absent'], () => -1)
  expect(shortFloorOf(axes(MAMMALS), undefined, pick)).toMatchObject({
    px: 0.1,
    hidden: 400,
  })
})

test('a picture with no floor still says how many it draws', () => {
  expect(shortFloorOf(axes(CHAINS))).toEqual({
    px: 0,
    hidden: 0,
    total: 2,
    whole: [],
  })
  expect(noShortFloor(5, i => i > 1)).toEqual({
    px: 0,
    hidden: 0,
    total: 3,
    whole: [],
  })
})

test('zooming in brings them back', () => {
  expect(shortFloorOf(axes(MAMMALS, 1000)).hidden).toBe(0)
})

test('a distant pair, all of it short, keeps every alignment', () => {
  const floor = shortFloorOf(axes(many(500, 300)))
  expect(floor).toEqual({ px: 0, hidden: 0, total: 500, whole: [] })
})

test('a floor the span cannot afford whole steps down', () => {
  // 60 kb alignments hold a fifth of the span: 0.1 px would drop them
  const rows = [...many(100, 180_000), ...many(100, 60_000, 50_000_000)]
  const floor = shortFloorOf(axes([...rows, ...many(200, 300, 90_000_000)]))
  expect(floor).toMatchObject({ px: 0.05, hidden: 200 })
})

test('a floor that would hide under half hides nothing', () => {
  const genes = many(300, 150_000)
  expect(shortFloorOf(axes([...genes, ...many(299, 90_000)])).hidden).toBe(0)
  expect(shortFloorOf(axes([...genes, ...many(300, 90_000)])).hidden).toBe(300)
})

test('an alignment long on the other genome alone is drawn', () => {
  const rows: Row[] = [...MAMMALS, [110_000_000, 1454, 1_060_000]]
  expect(shortFloorOf(axes(rows)).hidden).toBe(400)
  expect(widerEndPx(axes(rows), rows.length - 1)).toBeCloseTo(1.06)
})

test('the span is measured over what the reader’s filter admits', () => {
  const rows = axes(MAMMALS)
  const short = (i: number) => rows[0].ends[i]! - rows[0].starts[i]! <= 10_000
  // every admitted alignment is short, so hiding them would empty the band
  expect(shortFloorOf(rows, short)).toMatchObject({ px: 0, total: 400 })
})

test('under a hundred alignments nothing is hidden', () => {
  expect(shortFloorOf(axes([...CHAINS, ...many(97, 300)])).hidden).toBe(0)
  expect(shortFloorOf(axes([...CHAINS, ...many(98, 300)])).hidden).toBe(98)
})

test('a view with no zoom yet hides nothing', () => {
  expect(shortFloorOf(axes(MAMMALS, Infinity)).hidden).toBe(0)
})

test('the zoom the floor reads moves in half doublings', () => {
  expect(floorZoom(1024)).toBe(1024)
  expect(floorZoom(1100)).toBe(1024)
  expect(floorZoom(1400)).toBeCloseTo(1448.15, 1)
})

test('a million alignments are measured well inside a second', () => {
  const rows = axes([
    ...CHAINS,
    ...many(1_000_000, 300).map(([s], i): Row => [s % 9e7, 300 + (i % 50)]),
  ])
  const from = performance.now()
  expect(shortFloorOf(rows).hidden).toBe(1_000_000)
  expect(performance.now() - from).toBeLessThan(1000)
})

test('hiding one of many is no untangling', () => {
  expect(
    isUntangled({ px: 0.1, hidden: 1, total: 5001, whole: [] }, 1000),
  ).toBe(false)
  expect(
    isUntangled({ px: 0.1, hidden: 70_000, total: 70_385, whole: [] }, 1000),
  ).toBe(true)
  expect(isUntangled({ px: 0, hidden: 0, total: 5, whole: [] }, 1000)).toBe(
    false,
  )
})
