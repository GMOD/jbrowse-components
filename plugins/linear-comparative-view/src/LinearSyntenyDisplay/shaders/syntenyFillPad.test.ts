// Both fill vertex shaders wrap the ribbon in a padded triangle strip (two rows
// in straight mode, one per bezier segment boundary in curve mode) and clip to
// the true analytic shape in the fragment. If the pad is ever too small the
// geometry crops coverage the fragment would have drawn — ribbons render
// thinner, with hard-cut sides instead of an antialiased edge. The `synteny-*`
// fixtures of `scripts/gpu-pixels` would show it for the shapes they draw; this
// sweeps thousands.
//
// So this mirrors the `pad` blocks from syntenyFill{Straight,Curve}.slang plus
// the coverage footprint from syntenyTypes.slang, and asserts the invariant both
// shaders rely on: at every y, the padded polygon contains every pixel where
// perpCoverage is non-zero.
// SYNC: keep in step with the `pad` blocks and with perpCoverage/fillEdges.
//
// The polygon modelled here is the one the vertex shaders EMIT, ±1px vertical
// AA row included. Without that row the model never sees that holding a row's x
// at s=0/s=1 while moving it in y shears the quad off the ribbon, by up to a
// full perpendicular pixel. `shearedStraight` is that spelling, as a
// counterexample.
//
// One thing this deliberately does NOT check, and cannot: which corner pairs with
// which to form an edge. `edgesAt` below is the model of BOTH the polygon and the
// analytic clip, so a shader where those two disagreed would still pass here. The
// shader single-sources that pairing in `ribbonEdges` instead — the polygon
// (edgeSpan), the clip (fillEdges), the slope pads (ribbonEdgeDeltas) and the
// sub-pixel allowance (ribbonWidths) are all derived from that one function.
import { aaHalfPx, aaPx } from '@jbrowse/render-core/shaders/antialias'

import { minWidthPx } from './syntenyTypes.js.generated.ts'

const NUM_SEGMENTS = 16
const invN = 1 / NUM_SEGMENTS

const sBlend = (t: number) => t * t * (3 - 2 * t)
const sBlendDeriv = (t: number) => 6 * t * (1 - t)
const yCurve = (t: number) => 1.5 * t * (1 - t) + t * t * t
const yCurveDeriv = (t: number) => 1.5 - 3 * t + 3 * t * t

interface Corners {
  x1: number
  x2: number
  x3: number
  x4: number
}

// fillEdges: each edge's x at parameter t plus its OWN slope foreshortening.
// `sd`/`dydt` are the mode's analytic derivatives (straight: 1 and h; curve:
// sBlendDeriv(t) and h*yCurveDeriv(t)).
function edgesAt(c: Corners, h: number, t: number, curve: boolean) {
  const s = curve ? sBlend(t) : t
  const sd = curve ? sBlendDeriv(t) : 1
  const dydt = curve ? h * yCurveDeriv(t) : h
  const e0 = c.x1 + (c.x4 - c.x1) * s
  const e1 = c.x2 + (c.x3 - c.x2) * s
  const pf0 = Math.hypot(1, ((c.x4 - c.x1) * sd) / Math.abs(dydt))
  const pf1 = Math.hypot(1, ((c.x3 - c.x2) * sd) / Math.abs(dydt))
  return { e0, e1, pf0, pf1 }
}

// perpCoverage: the outermost x on each side where coverage is still non-zero.
// dL = (x - xL)/pfL + expand must exceed -aaHalf, so the footprint reaches
// pfL*(aaHalf + expand) past the edge. `share` is the shader's ribbonShare, 1
// for a ribbon that is one quad.
function footprint(
  c: Corners,
  h: number,
  t: number,
  curve: boolean,
  dpr = 1,
  share = 1,
) {
  const { e0, e1, pf0, pf1 } = edgesAt(c, h, t, curve)
  const xL = Math.min(e0, e1)
  const xR = Math.max(e0, e1)
  const pfL = e0 <= e1 ? pf0 : pf1
  const pfR = e0 <= e1 ? pf1 : pf0
  const perpW = (xR - xL) / (0.5 * (pfL + pfR))
  const expand = Math.max((minWidthPx(perpW, share, dpr) - perpW) / 2, 0)
  const aaHalf = aaHalfPx(dpr)
  return {
    left: xL - pfL * (aaHalf + expand),
    right: xR + pfR * (aaHalf + expand),
  }
}

// thinRibbonPad: allowance for perpCoverage's sub-pixel `expand`, bounded by
// the ribbon's minimum horizontal width over the X-blend range the row pads
// (the shader takes the two ends from `ribbonWidths`). edge1 - edge0 =
// lerp(x2-x1, x3-x4, s) in both modes, so the width only reaches zero between
// them on a sign change.
function padExtra(
  perpFactor: number,
  c: Corners,
  s0: number,
  s1: number,
  dpr = 1,
  share = 1,
) {
  const dTop = c.x2 - c.x1
  const dBot = c.x3 - c.x4
  const wA = dTop + (dBot - dTop) * s0
  const wB = dTop + (dBot - dTop) * s1
  const wMin = wA * wB < 0 ? 0 : Math.min(Math.abs(wA), Math.abs(wB))
  const minW = minWidthPx(wMin / perpFactor, share, dpr)
  return Math.max(perpFactor * 0.5 * minW - 0.5 * wMin, 0)
}

// PAD_SLACK_PX: float32 headroom, not an AA term — see the shader.
const SLACK = 0.25

function straightPerpFactor(c: Corners, h: number) {
  return Math.hypot(
    1,
    Math.max(Math.abs(c.x4 - c.x1), Math.abs(c.x3 - c.x2)) / h,
  )
}

// The parameter range a row of the strip pads: the segment above it and the one
// below.
function curveRowSpan(row: number) {
  return [
    Math.max(row - 1, 0) * invN,
    Math.min(row + 1, NUM_SEGMENTS) * invN,
  ] as const
}

function curvePerpFactor(c: Corners, h: number, row: number) {
  const [t0, t1] = curveRowSpan(row)
  const maxEdgeDx = Math.max(Math.abs(c.x4 - c.x1), Math.abs(c.x3 - c.x2))
  // dx/dy peaks at 2x the chord slope at t=0.5 and is unimodal, so the max over
  // the range is at whichever in-range t sits closest to 0.5.
  const tPeak = Math.min(Math.max(0.5, t0), t1)
  return Math.hypot(
    1,
    (maxEdgeDx / h) * (sBlendDeriv(tPeak) / yCurveDeriv(tPeak)),
  )
}

function curvePadExtra(
  perpFactor: number,
  c: Corners,
  row: number,
  dpr = 1,
  share = 1,
) {
  const [t0, t1] = curveRowSpan(row)
  return padExtra(perpFactor, c, sBlend(t0), sBlend(t1), dpr, share)
}

const bulgeX = (c: Corners) =>
  Math.max(Math.abs(c.x4 - c.x1), Math.abs(c.x3 - c.x2)) * invN * invN * 0.75

// `extraPerpPx` mirrors the geometry functions' parameter: 0 for the fill
// passes, STROKE_PERP_PX for the clicked-outline passes, whose stroke ramp
// reaches STROKE_HALF_PX + aaHalf outside each edge.
const STROKE_PERP_PX = 1
const STROKE_HALF_PX = 0.5

// One row of the strip a geometry function emits: its screen y, the X-blend the
// vertex shader takes its x from, and how far each vertex is padded out.
//
// A quad's sides run straight between its rows, so x interpolates linearly in
// SCREEN Y — which only tracks the ribbon if the two rows' blends are the ones
// belonging to their own y. straightGeometry extrapolates for exactly that
// reason (s = -1/h and 1 + 1/h at the ±1px AA rows). curveGeometry does not, and
// the sweeps below are what says it does not have to: its end segments sit where
// the x-curve is momentarily vertical.
interface Row {
  y: number
  s: number
  pad: number
}

interface Geometry {
  curve: boolean
  rows: (c: Corners, h: number) => Row[]
}

type PadFn = (c: Corners, h: number, row: number) => number

const withPad = ({ curve, rows }: Geometry, pad: PadFn): Geometry => ({
  curve,
  rows: (c, h) => rows(c, h).map((r, i) => ({ ...r, pad: pad(c, h, i) })),
})

const straightGeometry = (
  extraPerpPx = 0,
  dpr = 1,
  blends = (h: number) => [-aaPx(dpr) / h, 1 + aaPx(dpr) / h] as const,
  share = 1,
): Geometry => ({
  curve: false,
  rows: (c, h) => {
    const [sTop, sBot] = blends(h)
    const pf = straightPerpFactor(c, h)
    const pad =
      pf * (aaHalfPx(dpr) + extraPerpPx) +
      padExtra(pf, c, sTop, sBot, dpr, share) +
      SLACK
    return [
      { y: -aaPx(dpr), s: sTop, pad },
      { y: h + aaPx(dpr), s: sBot, pad },
    ]
  },
})

const curveGeometry = (
  extraPerpPx = 0,
  dpr = 1,
  rowPad = aaPx(dpr),
  share = 1,
): Geometry => ({
  curve: true,
  rows: (c, h) =>
    Array.from({ length: NUM_SEGMENTS + 1 }, (_, row) => {
      const t = row * invN
      const pf = curvePerpFactor(c, h, row)
      const aaRow = row === 0 ? -rowPad : row === NUM_SEGMENTS ? rowPad : 0
      return {
        y: h * yCurve(t) + aaRow,
        s: sBlend(t),
        pad:
          pf * (aaHalfPx(dpr) + extraPerpPx) +
          curvePadExtra(pf, c, row, dpr, share) +
          bulgeX(c) +
          SLACK,
      }
    }),
})

// What the polygon has to contain. The fill needs perpCoverage's footprint; the
// outline needs the ±STROKE_PERP_PX band strokeFs ramps across, on both edges.
type FootprintFn = (
  c: Corners,
  h: number,
  t: number,
  curve: boolean,
  dpr?: number,
) => { left: number; right: number }

const strokeFootprint: FootprintFn = (c, h, t, curve, dpr = 1) => {
  const { e0, e1, pf0, pf1 } = edgesAt(c, h, t, curve)
  const pfL = e0 <= e1 ? pf0 : pf1
  const pfR = e0 <= e1 ? pf1 : pf0
  return {
    left: Math.min(e0, e1) - pfL * (STROKE_HALF_PX + aaHalfPx(dpr)),
    right: Math.max(e0, e1) + pfR * (STROKE_HALF_PX + aaHalfPx(dpr)),
  }
}

// The bezier parameter the curve fragment recovers from a row's y
// (curveParamAtY, which clamps). The exact root rather than the shader's two
// Newton steps: the question here is what the geometry has to contain, not how
// accurately the fragment inverts. yCurve(t) = y is (t - 1/2)^3 + 3/4 (t - 1/2)
// + 1/2 - y = 0, a depressed cubic with one real root, so Cardano gives it.
function curveParamAtY(yLocal: number, h: number) {
  const yFrac = Math.min(Math.max(yLocal / h, 0), 1)
  const half = (yFrac - 0.5) / 2
  const root = Math.sqrt(half * half + 1 / 64)
  return 0.5 + Math.cbrt(half + root) + Math.cbrt(half - root)
}

// edgeSpan: the row's left/right x at an X-blend, taken straight rather than
// through `edgesAt`, which parameterises on the bezier t.
function spanAtBlend(c: Corners, s: number) {
  const e0 = c.x1 + (c.x4 - c.x1) * s
  const e1 = c.x2 + (c.x3 - c.x2) * s
  return { l: Math.min(e0, e1), r: Math.max(e0, e1) }
}

const lerp = (a: number, b: number, f: number) => a + (b - a) * f

// Rows sampled per segment. A crop is continuous in y — a pad that is short is
// short over a range of rows, not at one — so the sweeps below find it at 50 as
// well as at 400, which is most of this file's wall clock. The nine named
// shapes and the sabotage arms are what pin the individual geometries; the
// sweeps are for corner configurations, which is why the sweep COUNT stayed at
// 4000.
const SAMPLES = 50

// Worst px the padded geometry crops away, over every segment and SAMPLES rows
// within each. Zero means the polygon contains the whole footprint.
function worstCrop(
  c: Corners,
  height: number,
  geom: Geometry,
  footprintFn: FootprintFn = footprint,
  dpr = 1,
) {
  const h = Math.max(height, 1)
  const { curve } = geom
  const rows = geom.rows(c, h)
  let worst = 0
  for (let q = 0; q + 1 < rows.length; q++) {
    const top = rows[q]!
    const bottom = rows[q + 1]!
    const a = spanAtBlend(c, top.s)
    const b = spanAtBlend(c, bottom.s)
    for (let k = 0; k <= SAMPLES; k++) {
      const f = k / SAMPLES
      const y = top.y + (bottom.y - top.y) * f
      // The straight fragment reads t straight off y and does NOT clamp, so its
      // edges continue past both ends; the curve fragment clamps, so its end
      // rows measure against the frozen t=0 / t=1 edges.
      const t = curve ? curveParamAtY(y, h) : y / h
      const fp = footprintFn(c, h, t, curve, dpr)
      worst = Math.max(
        worst,
        lerp(a.l - top.pad, b.l - bottom.pad, f) - fp.left,
        fp.right - lerp(a.r + top.pad, b.r + bottom.pad, f),
      )
    }
  }
  return worst
}

const cropStraight = (c: Corners, h: number, geom = straightGeometry()) =>
  worstCrop(c, h, geom)
const cropCurve = (c: Corners, h: number, geom = curveGeometry()) =>
  worstCrop(c, h, geom)

const shapes: [string, Corners, number][] = [
  ['vertical parallelogram', { x1: 100, x2: 200, x3: 200, x4: 100 }, 100],
  ['steep parallelogram', { x1: 100, x2: 200, x3: 1000, x4: 900 }, 100],
  ['very steep, short track', { x1: 0, x2: 50, x3: 3000, x4: 2950 }, 20],
  ['width-changing', { x1: 100, x2: 900, x3: 1200, x4: 1180 }, 100],
  ['concave neck', { x1: 0, x2: 1000, x3: 600, x4: 590 }, 200],
  ['crossed (bowtie)', { x1: 100, x2: 200, x3: 100, x4: 200 }, 100],
  ['crossed and steep', { x1: 0, x2: 800, x3: 100, x4: 1500 }, 100],
  ['sub-pixel thin, steep', { x1: 100, x2: 100.3, x3: 2000, x4: 2000.3 }, 100],
  ['tall track', { x1: 0, x2: 300, x3: 1400, x4: 1500 }, 400],
]

// Deterministic LCG — a fixed sweep, not a flaky random one.
function sweep(n: number) {
  let seed = 7
  const rnd = () =>
    (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
  const out: [Corners, number][] = []
  for (let i = 0; i < n; i++) {
    out.push([
      {
        x1: rnd() * 4000 - 2000,
        x2: rnd() * 4000 - 2000,
        x3: rnd() * 4000 - 2000,
        x4: rnd() * 4000 - 2000,
      },
      5 + rnd() * 500,
    ])
  }
  return out
}

describe('straight-fill vertex pad', () => {
  test.each(shapes)('contains the whole coverage footprint: %s', (_n, c, h) => {
    expect(cropStraight(c, h)).toBe(0)
  })

  test('holds across a randomized sweep of ribbon geometries', () => {
    let worst = 0
    for (const [c, h] of sweep(4000)) {
      worst = Math.max(worst, cropStraight(c, h))
    }
    expect(worst).toBe(0)
  })

  test('a centerline-average slope would crop the AA ramp (do not reintroduce)', () => {
    // What this pad used to be. The average under-pads whichever edge travels
    // further, so a width-changing ribbon loses the outer part of its ramp on
    // the steeper side — the same reasoning that put maxEdgeDx in the curve pad.
    const centerline = withPad(straightGeometry(), (c, h) => {
      const pf = Math.hypot(1, Math.abs((c.x3 + c.x4 - c.x1 - c.x2) * 0.5) / h)
      return pf * 0.5 + padExtra(pf, c, -1 / h, 1 + 1 / h) + SLACK
    })
    const c = { x1: 100, x2: 900, x3: 1200, x4: 1180 }
    expect(cropStraight(c, 100, centerline)).toBeGreaterThan(0.9)
    expect(cropStraight(c, 100)).toBe(0)
  })

  test('the AA rows take their x from their own y (do not reintroduce)', () => {
    // The quad's two rows sit a pixel outside the ribbon so vertCoverage can
    // ramp. Leaving their blend at s=0/s=1 while moving them in y makes the
    // sides run over height+2 px of y while the ribbon runs over height, so
    // they lean across its travel and cut the outside of the coverage footprint
    // away.
    //
    // The crop is a fixed fraction of the slope, so it barely shows on a gentle
    // ribbon and takes the entire footprint on a steep one — including, on a
    // sub-pixel ribbon, the 1px minimum band that is the only thing drawing it
    // at whole-genome zoom.
    const shearedStraight = (extraPerpPx = 0) =>
      straightGeometry(extraPerpPx, 1, () => [0, 1])
    // In horizontal px, as everything here is. This ribbon's perpFactor is
    // 19.03, so the 18.6 below is 0.98 PERPENDICULAR px — the footprint reaches
    // 0.5 + expand ≤ 1.0, so effectively all of it.
    const gentle = { x1: 100, x2: 200, x3: 260, x4: 160 }
    expect(cropStraight(gentle, 100, shearedStraight())).toBeLessThan(0.5)
    const steep = { x1: 100, x2: 100.3, x3: 2000, x4: 2000.3 }
    expect(cropStraight(steep, 100, shearedStraight())).toBeGreaterThan(18)
    expect(cropStraight(steep, 100)).toBe(0)
    // and the outline pass rides the same polygon, so it lost its stroke too —
    // on a wider ribbon, since STROKE_PERP_PX buys the thin one's stroke a
    // second perpFactor of pad that happens to absorb the lean.
    const short = { x1: 0, x2: 50, x3: 3000, x4: 2950 }
    expect(
      worstCrop(short, 20, shearedStraight(STROKE_PERP_PX), strokeFootprint),
    ).toBeGreaterThan(24)
    expect(
      worstCrop(short, 20, straightGeometry(STROKE_PERP_PX), strokeFootprint),
    ).toBe(0)
  })

  test('holds when the ribbon is barely taller than its AA rows', () => {
    // height is floored at 1 by writeUniforms, so the extrapolated blend can
    // reach s = -1 and s = 2 — a range wider than the ribbon itself, which is
    // where thinRibbonPad reading the whole ribbon's width would under-pad.
    let worst = 0
    for (const [c] of sweep(600)) {
      for (const h of [1, 1.5, 2, 3, 5]) {
        worst = Math.max(worst, cropStraight(c, h))
      }
    }
    expect(worst).toBe(0)
  })
})

describe('curve-fill vertex pad', () => {
  test.each(shapes)('contains the whole coverage footprint: %s', (_n, c, h) => {
    expect(cropCurve(c, h)).toBe(0)
  })

  test('holds across a randomized sweep of ribbon geometries', () => {
    let worst = 0
    for (const [c, h] of sweep(4000)) {
      worst = Math.max(worst, cropCurve(c, h))
    }
    expect(worst).toBe(0)
  })

  test('a per-row bulge term would crop the curve (do not reintroduce)', () => {
    // |s''(t)| = |6-12t| is 0 at t=0.5, so scaling the bulge by it looks like
    // free savings for the middle segments. It is not: that bounds deviation
    // from the chord in t, while the quad interpolates in screen y.
    const maxEdgeDx = (c: Corners) =>
      Math.max(Math.abs(c.x4 - c.x1), Math.abs(c.x3 - c.x2))
    const perRowBulge = withPad(curveGeometry(), (c, h, row) => {
      const [t0, t1] = curveRowSpan(row)
      const maxCurvature = Math.max(
        Math.abs(6 - 12 * t0),
        Math.abs(6 - 12 * t1),
      )
      const pf = curvePerpFactor(c, h, row)
      return (
        pf * 0.5 +
        curvePadExtra(pf, c, row) +
        maxEdgeDx(c) * maxCurvature * invN * invN * 0.125 +
        SLACK
      )
    })
    const c = { x1: 0, x2: 300, x3: 2300, x4: 2000 }
    expect(cropCurve(c, 600, perRowBulge)).toBeGreaterThan(0.2)
    expect(cropCurve(c, 600)).toBe(0)
  })

  test('term (1) stays per-row rather than ribbon-wide', () => {
    // The saving the per-row bound exists for. On a parallelogram both edges
    // share the same Δ, so the max-edge basis is a no-op and the only
    // difference is term (1) being evaluated per row: local dx/dy peaks at 2x
    // the chord slope near t=0.5 and falls to 0 at the ends. Edge 0 runs x1→x4
    // and edge 1 runs x2→x3, so parallel means x4-x1 === x3-x2.
    const parallelograms: [Corners, number][] = [
      [{ x1: 100, x2: 200, x3: 1000, x4: 900 }, 100],
      [{ x1: 0, x2: 50, x3: 3000, x4: 2950 }, 20],
      [{ x1: 100, x2: 100.3, x3: 2000.3, x4: 2000 }, 100],
    ]
    const ribbonWidePad = (c: Corners, height: number) => {
      const maxEdgeDx = Math.max(Math.abs(c.x4 - c.x1), Math.abs(c.x3 - c.x2))
      const pf = Math.hypot(1, (maxEdgeDx / height) * 2)
      return pf * 0.5 + padExtra(pf, c, 0, 1) + bulgeX(c) + SLACK
    }
    for (const [c] of parallelograms) {
      expect(c.x4 - c.x1).toBeCloseTo(c.x3 - c.x2)
    }
    const curve = curveGeometry()
    for (const [c, h] of parallelograms) {
      const wide = ribbonWidePad(c, h)
      const pads = curve.rows(c, h).map(r => r.pad)
      for (const pad of pads) {
        expect(pad).toBeLessThanOrEqual(wide)
      }
      // and the end rows, where the x-curve is near-vertical, save the most
      expect(pads[0]).toBeLessThan(wide)
      expect(pads.at(-1)).toBeLessThan(wide)
    }
  })
})

describe('clicked-outline geometry', () => {
  // The outline passes draw the fill's polygon widened by STROKE_PERP_PX and
  // clip analytically, so the outline traces the fill by construction. That only
  // holds if the widened polygon contains the whole ±STROKE_PERP_PX band —
  // otherwise the stroke's outer half is cropped and the hairline thins.
  test.each(shapes)(
    'contains the full stroke band (straight): %s',
    (_n, c, h) => {
      expect(
        worstCrop(c, h, straightGeometry(STROKE_PERP_PX), strokeFootprint),
      ).toBe(0)
    },
  )

  test.each(shapes)('contains the full stroke band (curve): %s', (_n, c, h) => {
    expect(
      worstCrop(c, h, curveGeometry(STROKE_PERP_PX), strokeFootprint),
    ).toBe(0)
  })

  test('holds across a randomized sweep', () => {
    let ws = 0
    let wc = 0
    for (const [c, h] of sweep(4000)) {
      ws = Math.max(
        ws,
        worstCrop(c, h, straightGeometry(STROKE_PERP_PX), strokeFootprint),
      )
      wc = Math.max(
        wc,
        worstCrop(c, h, curveGeometry(STROKE_PERP_PX), strokeFootprint),
      )
    }
    expect(ws).toBe(0)
    expect(wc).toBe(0)
  })

  test('the fill pad alone would crop the stroke (why extraPerpPx exists)', () => {
    // The fill pad guarantees only ~0.5 perpendicular px outside each edge, so
    // reusing it unwidened for the outline eats the stroke's outer half on a
    // slanted ribbon. Curve mode crops less on the same corners only because
    // its bulge term happens to pad in the same direction — still not enough.
    const c = { x1: 100, x2: 200, x3: 1000, x4: 900 }
    expect(
      worstCrop(c, 100, straightGeometry(), strokeFootprint),
    ).toBeGreaterThan(2)
    expect(worstCrop(c, 100, curveGeometry(), strokeFootprint)).toBeGreaterThan(
      0,
    )
  })
})

describe('thinRibbonPad', () => {
  test('costs a comfortably wide ribbon nothing', () => {
    // The allowance is bounded by the ribbon's own width, so anything wider
    // than perpFactor px gets no extra pad and the per-row saving is untouched.
    expect(padExtra(1, { x1: 100, x2: 900, x3: 900, x4: 100 }, 0, 1)).toBe(0)
    expect(padExtra(10.05, { x1: 0, x2: 400, x3: 1400, x4: 1000 }, 0, 1)).toBe(
      0,
    )
  })

  test('without it, a steep thin ribbon loses its 1px minimum band', () => {
    // perpCoverage pushes both edges out by up to 0.5 perpendicular px to hold a
    // sub-pixel ribbon at a locatable 1px. Padding only for the AA ramp crops
    // exactly that band — the failure this allowance exists to prevent.
    const noExtraStraight = withPad(
      straightGeometry(),
      (c, h) => straightPerpFactor(c, h) * 0.5 + 1,
    )
    const noExtraCurve = withPad(
      curveGeometry(),
      (c, h, row) => curvePerpFactor(c, h, row) * 0.5 + bulgeX(c) + 1,
    )
    const thin = { x1: 100, x2: 100.3, x3: 2000, x4: 2000.3 }
    expect(cropStraight(thin, 100, noExtraStraight)).toBeGreaterThan(8)
    expect(cropCurve(thin, 100, noExtraCurve)).toBeGreaterThan(3)
    expect(cropStraight(thin, 100)).toBe(0)
    expect(cropCurve(thin, 100)).toBe(0)
  })
})

describe.each([1.5, 2, 3])('at devicePixelRatio %s', dpr => {
  test('every pass still contains its footprint across the sweep', () => {
    let fillStraight = 0
    let fillCurve = 0
    let strokeStraight = 0
    let strokeCurve = 0
    for (const [c, h] of [
      ...shapes.map(([, c, h]): [Corners, number] => [c, h]),
      ...sweep(4000),
    ]) {
      fillStraight = Math.max(
        fillStraight,
        worstCrop(c, h, straightGeometry(0, dpr), footprint, dpr),
      )
      fillCurve = Math.max(
        fillCurve,
        worstCrop(c, h, curveGeometry(0, dpr), footprint, dpr),
      )
      strokeStraight = Math.max(
        strokeStraight,
        worstCrop(
          c,
          h,
          straightGeometry(STROKE_PERP_PX, dpr),
          strokeFootprint,
          dpr,
        ),
      )
      strokeCurve = Math.max(
        strokeCurve,
        worstCrop(
          c,
          h,
          curveGeometry(STROKE_PERP_PX, dpr),
          strokeFootprint,
          dpr,
        ),
      )
    }
    expect(fillStraight).toBe(0)
    expect(fillCurve).toBe(0)
    expect(strokeStraight).toBe(0)
    expect(strokeCurve).toBe(0)
  })
})

test('the curve rows shrink with the ramp pad (do not size them apart)', () => {
  const cssPxRows = curveGeometry(0, 3, 1)
  let worst = 0
  for (const [c, h] of sweep(4000)) {
    worst = Math.max(worst, worstCrop(c, h, cssPxRows, footprint, 3))
  }
  expect(worst).toBeGreaterThan(0)
})

// A tile and an indel are drawn at least one output pixel wide where an untiled
// ribbon is at least 1 CSS px, so their pad and their footprint both move with
// the ratio.
test.each([0.5, 1.5, 2, 3])(
  'a tile’s and an indel’s minimum band fits its pad at devicePixelRatio %s',
  dpr => {
    let worst = 0
    for (const share of [0, 0.1, 0.6]) {
      const fits: FootprintFn = (c, h, t, curve) =>
        footprint(c, h, t, curve, dpr, share)
      const straight = straightGeometry(0, dpr, undefined, share)
      const curved = curveGeometry(0, dpr, undefined, share)
      for (const [c, h] of [
        ...shapes.map(([, c, h]): [Corners, number] => [c, h]),
        ...sweep(1000),
      ]) {
        worst = Math.max(
          worst,
          worstCrop(c, h, straight, fits),
          worstCrop(c, h, curved, fits),
        )
      }
    }
    expect(worst).toBe(0)
  },
)
