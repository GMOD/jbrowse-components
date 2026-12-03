import { CIGAR_D, CIGAR_I, CIGAR_M } from '@jbrowse/cigar-utils'

import { buildSyntenyGeometry } from './buildSyntenyGeometry.ts'
import { KIND_BASE_TILE } from './syntenyKinds.ts'
import { viewportWindow } from './testUtils.ts'
import { panRoomPx } from './tileMerge.ts'

import type { TileMerge } from './tileMerge.ts'

const op = (len: number, o: number) => (len << 4) | o
const NO_ROOM = { left: 0, right: 0 }
const VIEW_WIDTH = 1400

function tilesOf(g: ReturnType<typeof buildSyntenyGeometry>) {
  const tiles = []
  for (let i = 0; i < g.instanceCount; i++) {
    if (g.kinds[i] === KIND_BASE_TILE) {
      tiles.push([g.bp1[i]!, g.bp2[i]!, g.bp3[i]!, g.bp4[i]!])
    }
  }
  return tiles
}

// One forward chain from cumBp 0 on both rows at `bpPerPx`, the bottom row
// scrolled `drift` bp further along than the top, so every position sits
// drift/bpPerPx px further left on the bottom row than on the top.
function chain({
  cigar,
  bpPerPx = 1,
  viewStart,
  drift,
  tileMerge,
}: {
  cigar: number[]
  bpPerPx?: number
  viewStart: number
  drift: number
  tileMerge?: TileMerge
}) {
  let top = 0
  let bottom = 0
  for (const packed of cigar) {
    const len = packed >>> 4
    const o = packed & 0xf
    top += o === CIGAR_I ? 0 : len
    bottom += o === CIGAR_D ? 0 : len
  }
  const viewOff0 = viewStart / bpPerPx
  const viewOff1 = (viewStart + drift) / bpPerPx
  return buildSyntenyGeometry({
    p11_cumBp: new Float64Array([0]),
    p12_cumBp: new Float64Array([top]),
    p21_cumBp: new Float64Array([0]),
    p22_cumBp: new Float64Array([bottom]),
    queryGridAnchors: new Float64Array([0]),
    strands: new Int8Array([1]),
    parsedCigars: [cigar],
    cigarMode: 'matches',
    bpPerPx0: bpPerPx,
    bpPerPx1: bpPerPx,
    viewOff0,
    viewOff1,
    viewWidth: VIEW_WIDTH,
    window0: viewportWindow({
      viewOff: viewOff0,
      viewWidth: VIEW_WIDTH,
      bpPerPx,
    }),
    window1: viewportWindow({
      viewOff: viewOff1,
      viewWidth: VIEW_WIDTH,
      bpPerPx,
    }),
    tileMerge,
  })
}

// Review finding 1's probe: a 200 Mbp chain with a 5 bp indel every kb, at
// base-level zoom, its rows tens of Mbp apart. Unmerged, each kb of drift
// between the windows is one more sliver crossing the frame: 100,257 tiles at
// 100 Mb. Merged, what is left is the tiles whose gaps can still show, which a
// curve keeps near the rows it leaves upright: a handful at any drift.
describe('a drifted chain draws a bounded number of tiles', () => {
  const probe = Array.from({ length: 200_000 }, (_, k) => [
    op(995, CIGAR_M),
    op(5, k % 2 ? CIGAR_I : CIGAR_D),
  ]).flat()
  for (const curves of [false, true]) {
    test(curves ? 'curves' : 'straight', () => {
      const counts = [1e6, 1e7, 1e8].map(
        drift =>
          tilesOf(
            chain({
              cigar: probe,
              viewStart: 50e6,
              drift,
              tileMerge: {
                heightPx: 128,
                curves,
                room0: NO_ROOM,
                room1: NO_ROOM,
              },
            }),
          ).length,
      )
      expect(Math.max(...counts)).toBeLessThan(VIEW_WIDTH / 100)
    })
  }
})

// Rows 1000 px apart at 10 px per bp, so a 1 bp deletion is 10 px wide on the
// top row. Under a 100 px band every edge slopes 10 px per px of height and the
// gap draws at 10/sqrt(101) = 0.995 px; under a 101 px band, at 1.005 px.
describe('a gap is merged only where it draws under a pixel', () => {
  const cigar = [op(200, CIGAR_M), op(1, CIGAR_D), op(200, CIGAR_M)]
  const under = (heightPx?: number) =>
    tilesOf(
      chain({
        cigar,
        bpPerPx: 0.1,
        viewStart: 0,
        drift: 100,
        tileMerge:
          heightPx === undefined
            ? undefined
            : { heightPx, curves: false, room0: NO_ROOM, room1: NO_ROOM },
      }),
    )

  test('one tile from the run’s first near edge to its last far edge', () => {
    expect(under(100)).toEqual([[0, 401, 300, -100]])
  })

  test('a gap drawn at a pixel or more stays see-through', () => {
    expect(under(101)).toHaveLength(2)
  })

  test('and none merge without a band to judge them against', () => {
    expect(under()).toHaveLength(2)
  })
})

// The fetch key admits pans that bring the rows closer, so a gap is judged at
// the least shear any of them leaves: here the bottom row can pan 500 px left,
// halving the 1000 px travel, and the same 10 px gap draws at 1.96 px.
test('a gap is judged at the least shear a pan within the fetch key leaves', () => {
  const cigar = [op(200, CIGAR_M), op(1, CIGAR_D), op(200, CIGAR_M)]
  const merged = (room1: { left: number; right: number }) =>
    tilesOf(
      chain({
        cigar,
        bpPerPx: 0.1,
        viewStart: 0,
        drift: 100,
        tileMerge: { heightPx: 100, curves: false, room0: NO_ROOM, room1 },
      }),
    ).length
  expect(merged(NO_ROOM)).toBe(1)
  expect(merged({ left: 0, right: 500 })).toBe(1)
  expect(merged({ left: 500, right: 0 })).toBe(2)
})

// A curved edge leaves its row upright, so where a gap's end is on screen it
// shows at its full on-axis width however sheared the rest of it is.
test('a curve keeps a gap whose end the frame shows, which a straight edge merges', () => {
  const cigar = [op(700, CIGAR_M), op(5, CIGAR_D), op(8000, CIGAR_M)]
  const tiles = (curves: boolean) =>
    tilesOf(
      chain({
        cigar,
        viewStart: 0,
        drift: 5000,
        tileMerge: { heightPx: 128, curves, room0: NO_ROOM, room1: NO_ROOM },
      }),
    ).length
  expect(tiles(false)).toBe(1)
  expect(tiles(true)).toBe(2)
})

describe('panRoomPx', () => {
  const displayedRegions = [{ refName: 'chr1', start: 0, end: 1e6 }]

  // The snap puts each unclamped edge at least a buffer (2000 px here) past
  // the view, and moves it once the view comes within a buffer of it.
  test('a snapped edge leaves the view its distance less a buffer', () => {
    expect(
      panRoomPx({
        window: { lo: 1000, hi: 9000 },
        displayedRegions,
        viewOff: 3500,
        viewWidth: VIEW_WIDTH,
        bpPerPx: 1,
      }),
    ).toEqual({ left: 500, right: 2100 })
  })

  test('an edge clamped to a region boundary never rolls the key over', () => {
    expect(
      panRoomPx({
        window: { lo: 0, hi: 9000 },
        displayedRegions,
        viewOff: 3500,
        viewWidth: VIEW_WIDTH,
        bpPerPx: 1,
      }).left,
    ).toBe(Infinity)
  })
})
