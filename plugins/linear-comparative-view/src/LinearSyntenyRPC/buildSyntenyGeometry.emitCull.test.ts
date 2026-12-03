import { CIGAR_D, CIGAR_I, CIGAR_M } from '@jbrowse/cigar-utils'

import { buildSyntenyGeometry } from './buildSyntenyGeometry.ts'
import {
  KIND_BASE,
  KIND_BASE_TILE,
  KIND_CIGAR_D,
  KIND_MARKER,
} from './syntenyKinds.ts'

import type { CumBpSpan } from '@jbrowse/synteny-core'

const op = (len: number, o: number) => (len << 4) | o

// One feature (800bp unless `length` says) at bpPerPx=1 with viewOff=0, so cumBp equals screen px on
// both axes. Wide enough (>=30px) for location markers; with a CIGAR it draws
// detail too. The windows are the test's own, in cumBp: the emit cull is
// against them and nothing else.
function build({
  top,
  bottom = top,
  length = 800,
  window0,
  window1 = window0,
  cigar = [],
  cigarMode = cigar.length > 0 ? 'full' : 'off',
}: {
  top: number
  bottom?: number
  length?: number
  window0: CumBpSpan
  window1?: CumBpSpan
  cigar?: number[]
  cigarMode?: 'full' | 'matches' | 'off'
}) {
  const g = buildSyntenyGeometry({
    p11_cumBp: new Float64Array([top]),
    p12_cumBp: new Float64Array([top + length]),
    p21_cumBp: new Float64Array([bottom]),
    p22_cumBp: new Float64Array([bottom + length]),
    queryGridAnchors: new Float64Array([0]),
    strands: new Int8Array([1]),
    parsedCigars: [cigar],
    cigarMode,
    bpPerPx0: 1,
    bpPerPx1: 1,
    viewOff0: 0,
    viewOff1: 0,
    viewWidth: 800,
    window0,
    window1,
  })
  const kinds = [...g.kinds.subarray(0, g.instanceCount)]
  return {
    base: kinds.filter(k => k === KIND_BASE).length,
    markers: kinds.filter(k => k === KIND_MARKER).length,
    deletions: kinds.filter(k => k === KIND_CIGAR_D).length,
    tiles: kinds.filter(k => k === KIND_BASE_TILE).length,
    geometry: g,
  }
}

const WINDOW = { lo: -3000, hi: 3800 }

// The emit window IS the fetch window, whatever its width: a pan that keeps
// the fetch key stays inside it, so detail emitted to its edge and no further
// is exactly what the frame can reach before a refetch.
test('detail is emitted out to the window edge and not past it', () => {
  expect(build({ top: 2900, window0: WINDOW }).markers).toBeGreaterThan(0)
  expect(build({ top: 3900, window0: WINDOW }).markers).toBe(0)
  expect(build({ top: -3900, window0: WINDOW }).markers).toBe(0)
})

// The base trapezoid is never culled: a mate the target row cannot reach
// before a refetch still needs an instance, since `culledRibbonMates` reads the
// marks it draws for such a feature off the instances, not the feature lanes.
test('the base ribbon survives a feature entirely outside both windows', () => {
  const r = build({ top: 9000, bottom: 9000, window0: WINDOW })
  expect(r.base).toBe(1)
  expect(r.markers).toBe(0)
})

// The same holds for a feature drawn as match tiles, which has no base of its
// own while it is in view: once its mate is off the facing window, every tile
// is culled, and the base is what is left to mark it from.
test('a tiled feature with its mate off the window keeps its base', () => {
  const cigar = [op(300, CIGAR_M), op(200, CIGAR_D), op(300, CIGAR_M)]
  const inView = build({
    top: 100,
    window0: WINDOW,
    cigar,
    cigarMode: 'matches',
  })
  expect(inView.base).toBe(0)
  expect(inView.tiles).toBe(2)
  const mateOff = build({
    top: 100,
    bottom: 9000,
    window0: WINDOW,
    cigar,
    cigarMode: 'matches',
  })
  expect(mateOff.base).toBe(1)
  expect(mateOff.tiles).toBe(0)
})

// Per edge on the FEATURE, as `isRibbonCulled` drops every instance of a
// feature whose base edge is off the band: a feature whose bottom edge is off
// the target row's window cannot draw any of its quads before the key rolls,
// whichever row it is in view on.
test("a CIGAR segment is culled when either edge of its feature's base is outside its own window", () => {
  const cigar = [op(300, CIGAR_M), op(200, CIGAR_D), op(300, CIGAR_M)]
  expect(build({ top: 100, window0: WINDOW, cigar }).deletions).toBe(1)
  expect(
    build({ top: 100, bottom: 9000, window0: WINDOW, cigar }).deletions,
  ).toBe(0)
  expect(
    build({ top: 9000, bottom: 100, window0: WINDOW, cigar }).deletions,
  ).toBe(0)
})

// The two rows have their own windows: the target row can have panned
// further, or be clamped at its region's edge, and only ITS window says what
// its edge of a feature can reach.
test("each edge is tested against its own row's window", () => {
  const cigar = [op(300, CIGAR_M), op(200, CIGAR_D), op(300, CIGAR_M)]
  const window1 = { lo: 8000, hi: 12000 }
  expect(
    build({ top: 100, bottom: 9000, window0: WINDOW, window1, cigar })
      .deletions,
  ).toBe(1)
  expect(
    build({ top: 100, bottom: 100, window0: WINDOW, window1, cigar }).deletions,
  ).toBe(0)
})

// A tick spanning the band with NEITHER end inside a window, which is what an
// inversion wide enough to leave the frame on both sides produces: the top ends
// sit far left of the query window and the bottom ends far right of the
// target's. The hull rule keeps it — testing the two endpoints separately would
// drop every such tick while the ribbon under them stays.
//
// The tick is nonetheless not drawn: it travels a whole window, so the TRAVEL
// CAP drops it, which is what `hg002_haplotypes_location_markers` was denied
// for twice. That cap is not here, though, and the division is the point of
// this test. How far a tick travels is a function of how far the two views
// have panned APART, which changes without a refetch — so the worker cannot
// answer it, and both renderers ask it per frame instead (markerTravelsTooFar,
// pinned in syntenyRibbonCull.test.ts). What the worker culls is only what a
// pan cannot bring back without refetching.
test('the emit cull keeps a marker the travel cap will drop, and leaves that to the cull', () => {
  expect(
    build({ top: -3900, bottom: 3900, window0: WINDOW }).markers,
  ).toBeGreaterThan(0)
  expect(build({ top: 3900, bottom: 3900, window0: WINDOW }).markers).toBe(0)
})

// The drifted chain of `hg002_haplotypes_follow_panel`: one alignment spanning
// both windows with its two rows offset by more than the pan buffer, so its
// base passes per edge and draws as a sheared ribbon leaving the frame. A tile
// whose top is left of the query window while its bottom is inside the target
// window is part of that ribbon on screen, and culling it per its OWN edges
// left only a stripe floating between the panels. Only a tile past both
// windows on the same side cannot reach the frame.
test('a drifted chain keeps the tiles that cross the frame from off one window', () => {
  const period = [op(90, CIGAR_M), op(10, CIGAR_D), op(10, CIGAR_I)]
  const cigar = Array.from({ length: 160 }, () => period).flat()
  const { base, tiles, geometry } = build({
    top: -8000,
    bottom: -3500,
    length: 16000,
    window0: WINDOW,
    cigar,
    cigarMode: 'matches',
  })
  expect(base).toBe(0)
  expect(tiles).toBeGreaterThan(0)
  const crossing = []
  const pastBoth = []
  for (let i = 0; i < geometry.instanceCount; i++) {
    if (geometry.kinds[i] === KIND_BASE_TILE) {
      const topHi = Math.max(geometry.bp1[i]!, geometry.bp2[i]!)
      const bottomLo = Math.min(geometry.bp3[i]!, geometry.bp4[i]!)
      const bottomHi = Math.max(geometry.bp3[i]!, geometry.bp4[i]!)
      if (topHi < WINDOW.lo && bottomLo >= WINDOW.lo) {
        crossing.push(i)
      }
      if (topHi < WINDOW.lo && bottomHi < WINDOW.lo) {
        pastBoth.push(i)
      }
    }
  }
  expect(crossing.length).toBeGreaterThan(40)
  expect(pastBoth).toEqual([])
})

// The base rule comes first: a feature whose base is off a window emits no
// tile, even one whose own two edges straddle the windows, since the draw-time
// cull drops every instance of a feature whose base it drops.
test('a feature whose base is off-window emits zero tiles', () => {
  const cigar = [op(300, CIGAR_M), op(200, CIGAR_D), op(300, CIGAR_M)]
  const r = build({
    top: -3500,
    bottom: 9000,
    window0: WINDOW,
    cigar,
    cigarMode: 'matches',
  })
  expect(r.base).toBe(1)
  expect(r.tiles).toBe(0)
})
