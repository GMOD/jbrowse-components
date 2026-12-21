// The arc hull has to cover every point the fragment paints above the band's
// anchor, or the rasterizer hard-cuts ink that no sample count is left to
// smooth — `linkMark.slang` declares `//! coverage: analytic`. Ink is sampled
// along the curve's normals, which reach every point within the pad, and each
// sample is tested against the strip's triangles as `linkMark.slang` emits
// them. The vertices come from `curveDistance.slang`'s
// own emitted twins.
import { ellipseNearest } from '../marks/ellipseDistance.ts'
import {
  aaHalfPx,
  edgeCoverage,
  flooredStrokeWidthPx,
} from './antialias.js.generated.ts'
import {
  distToWideCirclePx,
  ellipseHullPoint,
  farDomeDistancePx,
  farDomeHullPoint,
  farDomeParam,
  wideCircleHullPoint,
  wideCircleLeg,
  wideCircleLegStep,
} from './curveDistance.js.generated.ts'
import { LINK_CURVE_SEGMENTS } from './linkMark.consts.generated.ts'
import { linkArchInwardPx, linkRadiiPx } from './linkMark.js.generated.ts'

type Pt = readonly [number, number]
type Tri = readonly [Pt, Pt, Pt]

// Float64 rounding, and the band's anchor row: `sin(PI)` leaves the far foot's
// vertices 1e-15 px off the baseline, and no pixel centre sits that low.
const EXACT = 1e-9

const strokeHalfPx = (dpr: number, lineWidthPx: number) =>
  flooredStrokeWidthPx(lineWidthPx, dpr) / 2

function inTri(p: Pt, [a, b, c]: Tri) {
  const d1 = (p[0] - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (p[1] - b[1])
  const d2 = (p[0] - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (p[1] - c[1])
  const d3 = (p[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (p[1] - a[1])
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))
}

// Vertex pairs in the order `vs_main` emits them, inner flank first.
function stripTriangles(pairs: (readonly [Pt, Pt])[]) {
  const verts = pairs.flat()
  const tris: Tri[] = []
  for (let i = 0; i + 2 < verts.length; i++) {
    tris.push([verts[i]!, verts[i + 1]!, verts[i + 2]!])
  }
  return tris
}

// Buckets the triangles by x so a sample tests only its neighbours.
function coverIndex(tris: Tri[]) {
  const xs = tris.flatMap(t => t.map(p => p[0]))
  const lo = Math.min(...xs)
  const width = Math.max((Math.max(...xs) - lo) / 4096, 1e-9)
  const buckets = new Map<number, Tri[]>()
  for (const t of tris) {
    const tx = t.map(p => p[0])
    const b0 = Math.floor((Math.min(...tx) - lo) / width)
    const b1 = Math.floor((Math.max(...tx) - lo) / width)
    for (let b = b0; b <= b1; b++) {
      const list = buckets.get(b) ?? []
      list.push(t)
      buckets.set(b, list)
    }
  }
  return (p: Pt) =>
    (buckets.get(Math.floor((p[0] - lo) / width)) ?? []).some(t => inTri(p, t))
}

function worstUncovered(
  covered: (p: Pt) => boolean,
  samples: Iterable<Pt>,
  alpha: (p: Pt) => number,
) {
  let worst = 0
  for (const p of samples) {
    if (!covered(p)) {
      worst = Math.max(worst, alpha(p))
    }
  }
  return worst
}

// A far leg's chords sag by thousandths of a px, so the offsets close in on
// both edges of the ink as well as crossing it.
const OFFSETS = [
  ...Array.from({ length: 21 }, (_, j) => j / 10 - 1),
  ...Array.from({ length: 24 }, (_, k) => 1 - 2 ** -(k + 1)).flatMap(t => [
    t,
    -t,
  ]),
]

function* alongNormals(
  count: number,
  pad: number,
  at: (u: number) => readonly [Pt, Pt],
  keep: (p: Pt) => boolean,
) {
  for (let i = 0; i <= count; i++) {
    const [p, n] = at(i / count)
    for (const offset of OFFSETS) {
      const t = pad * offset
      const q = [p[0] + n[0] * t, p[1] + n[1] * t] as const
      if (keep(q)) {
        yield q
      }
    }
  }
}

function worstOnDome(
  rx: number,
  ry: number,
  dpr: number,
  lineWidthPx: number,
  segs: number,
) {
  const half = strokeHalfPx(dpr, lineWidthPx)
  const pad = half + aaHalfPx(dpr)
  const h = Math.PI / (2 * segs)
  const vertex = (seg: number, flankPad: number) => {
    const a = (seg / segs) * Math.PI
    return ellipseHullPoint(
      Math.cos(a),
      Math.sin(a),
      Math.cos(h),
      Math.sin(h),
      rx,
      ry,
      flankPad,
    )
  }
  const pairs: (readonly [Pt, Pt])[] = []
  for (let seg = 0; seg <= segs; seg++) {
    pairs.push([vertex(seg, -pad), vertex(seg, pad)])
  }
  const samples = alongNormals(
    2000,
    pad,
    u => {
      const a = u * Math.PI
      const g = Math.hypot(ry * Math.cos(a), rx * Math.sin(a)) || 1
      return [
        [rx * Math.cos(a), ry * Math.sin(a)],
        [(ry * Math.cos(a)) / g, (rx * Math.sin(a)) / g],
      ]
    },
    p => p[1] > EXACT,
  )
  return worstUncovered(coverIndex(stripTriangles(pairs)), samples, p =>
    edgeCoverage(half - ellipseNearest(p[0], p[1], rx, ry).dist, dpr),
  )
}

// Each leg in its own foot frame, which is how `vs_main` mirrors them.
function worstOnLegs(
  r: number,
  reachPx: number,
  dpr: number,
  lineWidthPx: number,
  segs: number,
) {
  const half = strokeHalfPx(dpr, lineWidthPx)
  const pad = half + aaHalfPx(dpr)
  const sweep = Math.asin(Math.min(1, (reachPx + pad) / r))
  const legs = new Map<number, (readonly [Pt, Pt])[]>()
  for (let seg = 0; seg <= segs; seg++) {
    const [side, b] = wideCircleLeg(seg, segs, sweep)
    const cosHalf = Math.cos(0.5 * wideCircleLegStep(seg, segs, sweep))
    const at = (flankPad: number) =>
      wideCircleHullPoint(Math.sin(b), Math.sin(b / 2), cosHalf, r, flankPad)
    legs.set(side, [...(legs.get(side) ?? []), [at(-pad), at(pad)]])
  }
  let worst = 0
  for (const pairs of legs.values()) {
    const samples = alongNormals(
      2000,
      pad,
      u => {
        const b = u * sweep
        return [
          [-2 * r * Math.sin(b / 2) ** 2, r * Math.sin(b)],
          [Math.cos(b), Math.sin(b)],
        ]
      },
      p => p[1] > EXACT && p[1] <= reachPx,
    )
    worst = Math.max(
      worst,
      worstUncovered(coverIndex(stripTriangles(pairs)), samples, p =>
        edgeCoverage(half - distToWideCirclePx(p[0], p[1], r), dpr),
      ),
    )
  }
  return worst
}

// Flat domes fold the inner offset at their feet, tall ones at their apex:
// `linkRadiiPx` ties ry to the band and rx to the pair, so either can win.
const DOMES = [
  [1266, 25],
  [1900, 12],
  [633, 25],
  [200, 25],
  [1266, 114],
  [3000, 8],
  [1266, 0.5],
  [40, 25],
  [10, 10],
  [10, 75],
  [1, 100],
] as const

test.each(DOMES)('a %sx%s dome covers all of its ink', (rx, ry) => {
  for (const dpr of [0.5, 1, 1.5, 2]) {
    for (const lineWidthPx of [0.5, 2, 6]) {
      expect(
        worstOnDome(rx, ry, dpr, lineWidthPx, LINK_CURVE_SEGMENTS),
      ).toBeLessThan(EXACT)
    }
  }
})

test.each([32, 128])('the dome is covered at %i segments too', segs => {
  for (const [rx, ry] of DOMES) {
    expect(worstOnDome(rx, ry, 2, 1, segs)).toBeLessThan(EXACT)
  }
})

test.each([
  [1900, 150],
  [1900, 500],
  [20000, 500],
  [3e6, 150],
] as const)(
  'a far pair at r=%s through a %spx reach covers its legs',
  (r, reach) => {
    for (const dpr of [0.5, 1, 2]) {
      for (const lineWidthPx of [1, 6]) {
        expect(
          worstOnLegs(r, reach, dpr, lineWidthPx, LINK_CURVE_SEGMENTS),
        ).toBeLessThan(EXACT)
      }
    }
  },
)

// A far dome in the frame of the foot nearer the canvas, inward and up, over
// the stretch a canvas `canvasPx` wide shows with that foot at `footX`, as
// `linkMark.slang` steps it. Ink is every point the fragment paints on the
// canvas, the half stroke under the baseline included.
function worstOnFarDome(
  rx: number,
  ry: number,
  footX: number,
  canvasPx: number,
  dpr: number,
  lineWidthPx: number,
  segs: number,
) {
  const half = strokeHalfPx(dpr, lineWidthPx)
  const pad = half + aaHalfPx(dpr)
  const margin = pad + 2
  const u0 = farDomeParam(-margin - footX, rx)
  const step = (farDomeParam(canvasPx + margin - footX, rx) - u0) / segs
  const pairs: (readonly [Pt, Pt])[] = []
  for (let seg = 0; seg <= segs; seg++) {
    const u = u0 + seg * step
    pairs.push([
      farDomeHullPoint(u, step, rx, ry, -pad),
      farDomeHullPoint(u, step, rx, ry, pad),
    ])
  }
  const chord = [4 * rx * (step / 2), 2 * ry] as const
  const from = farDomeParam(-footX, rx)
  const to = farDomeParam(canvasPx - footX, rx)
  const samples = alongNormals(
    4000,
    pad,
    t => {
      const u = from + t * (to - from)
      const w = Math.sqrt(1 - u * u)
      const nx = -ry * (1 - 2 * u * u)
      const ny = 2 * rx * u * w
      const g = Math.hypot(nx, ny) || 1
      return [
        [2 * rx * u * u, 2 * ry * u * w],
        [nx / g, ny / g],
      ]
    },
    // on the canvas, and ahead of the foot's butt end, which is square to
    // the dome's first chord
    p =>
      p[0] >= Math.max(-footX, 0) &&
      p[0] <= canvasPx - footX &&
      p[0] * chord[0] + p[1] * chord[1] >= 0,
  )
  return worstUncovered(coverIndex(stripTriangles(pairs)), samples, p =>
    edgeCoverage(half - farDomeDistancePx(p[0], p[1], rx, ry), dpr),
  )
}

test.each([
  [2500, 40],
  [2500, 300],
  [35_000, 27],
  [1_000_000, 40],
  [10_000_000, 90],
] as const)('a far %sx%s dome covers its ink across the canvas', (rx, ry) => {
  const canvasPx = 1400
  // the foot on the canvas, just off it, deep inside the pair, and the apex
  // on the canvas with the stretch running past it
  for (const footX of [200, 700, -40, -0.4 * rx, canvasPx / 2 - rx]) {
    for (const dpr of [0.5, 1, 2]) {
      for (const lineWidthPx of [1, 6]) {
        expect(
          worstOnFarDome(
            rx,
            ry,
            footX,
            canvasPx,
            dpr,
            lineWidthPx,
            LINK_CURVE_SEGMENTS,
          ),
        ).toBeLessThan(EXACT)
      }
    }
  }
})

// An arch as `linkMark.slang` strips it: the hull is stepped along the
// half-ellipse its halves make, and the screen takes back the level stretch.
// Every screen point the fragment inks has to be covered, and no two segments
// may overlap along the canvas, where a see-through stroke would show twice.
function archStrip(
  half: number,
  ry: number,
  footX: number,
  canvasPx: number,
  pad: number,
) {
  const [rx] = linkRadiiPx(half, ry, canvasPx, 1)
  const segs = LINK_CURVE_SEGMENTS
  const margin = pad + 2
  const nearD = -margin - footX
  const farD = canvasPx + margin - footX
  const nearIn = linkArchInwardPx(nearD, half, rx)
  const farIn = linkArchInwardPx(farD, half, rx)
  const u0 = farDomeParam(nearIn, rx)
  const step = (Math.max(farDomeParam(farIn, rx), u0) - u0) / segs
  const pairs = Array.from({ length: segs + 1 }, (_, seg): [Pt, Pt] => {
    const at = u0 + seg * step
    const all = 2 * at * at > 1 ? 2 * (half - rx) : 0
    const passed =
      seg === 0
        ? nearD - nearIn
        : seg === segs
          ? farD - farIn
          : Math.min(farD - farIn, Math.max(nearD - nearIn, all))
    const point = (p: number): Pt => {
      const [x, y] = farDomeHullPoint(at, step, rx, ry, p)
      return [x + passed, y]
    }
    return [point(-pad), point(pad)]
  })
  return { rx, pairs }
}

test.each([
  [1200, 57],
  [1500, 57],
  [3000, 90],
  [850_000, 57],
] as const)(
  'an arch %s px to its middle and %s px tall covers its ink wherever the view is',
  (half, ry) => {
    const canvasPx = 1286
    const dpr = 1
    const lineHalf = strokeHalfPx(dpr, 3)
    const pad = lineHalf + aaHalfPx(dpr)
    // a foot in view, one just off it, the climb's end, the level stretch
    // alone, and the middle of the pair
    for (const footX of [265, 1200, -40, -1000, canvasPx / 2 - half]) {
      const { rx, pairs } = archStrip(half, ry, footX, canvasPx, pad)
      const xs = pairs.map(([, outer]) => outer[0])
      expect(xs.every((x, k) => k === 0 || x >= xs[k - 1]! - 1e-6)).toBe(true)
      const covered = coverIndex(stripTriangles(pairs))
      const samples: Pt[] = []
      for (let k = 0; k <= 1200; k++) {
        const x = Math.max(-footX, 2) + (k / 1200) * canvasPx
        if (x <= Math.min(canvasPx - footX, 2 * half - rx * 0.4)) {
          const t = linkArchInwardPx(x, half, rx) / rx - 1
          const y = ry * Math.sqrt(Math.max(1 - t * t, 0))
          for (const off of [-lineHalf, 0, lineHalf]) {
            samples.push([x, y + off])
          }
        }
      }
      expect(samples.length).toBeGreaterThan(100)
      expect(
        worstUncovered(covered, samples, p =>
          edgeCoverage(
            lineHalf -
              farDomeDistancePx(linkArchInwardPx(p[0], half, rx), p[1], rx, ry),
            dpr,
          ),
        ),
      ).toBeLessThan(EXACT)
    }
  },
)

// A collapsed band (`arcAvailH` floors at 0) hands the dome ry 0, where the
// foot's two normals are exactly opposed.
test('a zero-height dome stays finite', () => {
  const h = Math.PI / (2 * LINK_CURVE_SEGMENTS)
  for (let seg = 0; seg <= LINK_CURVE_SEGMENTS; seg++) {
    const a = (seg / LINK_CURVE_SEGMENTS) * Math.PI
    for (const pad of [0.625, -0.625]) {
      const [x, y] = ellipseHullPoint(
        Math.cos(a),
        Math.sin(a),
        Math.cos(h),
        Math.sin(h),
        1266,
        0,
        pad,
      )
      expect(Number.isFinite(x)).toBe(true)
      expect(Number.isFinite(y)).toBe(true)
      expect(Math.abs(x)).toBeLessThan(1e4)
    }
  }
})
