import { instancePlacements } from '@jbrowse/synteny-core'

import {
  markerTravelsTooFar,
  ribbonShare,
  spanOutsideBand,
  thinWidthFade,
} from './shaders/syntenyTypes.js.generated.ts'

import type { SyntenyInstanceData } from '../LinearSyntenyRPC/buildSyntenyGeometry.ts'
import type { SyntenyTrackRenderParams } from './syntenyRenderingBackendTypes.ts'

// Ribbon geometry shared by the Canvas2D backend, the SVG export (which draws
// through the same `drawSyntenyTrack`) and the CPU pick engine. Every function
// here mirrors a counterpart in syntenyTypes.slang so the three paths trace the
// identical silhouette; the SYNC comments name the shader function.

// Subset of CanvasRenderingContext2D the draw + pick paths need. SvgCanvas
// (packages/core/src/util/SvgCanvas.ts) satisfies this for SVG export.
export interface CanvasLike {
  fillStyle: string | CanvasGradient | CanvasPattern
  strokeStyle: string | CanvasGradient | CanvasPattern
  lineWidth: number
  beginPath(): void
  closePath(): void
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  bezierCurveTo(
    cp1x: number,
    cp1y: number,
    cp2x: number,
    cp2y: number,
    x: number,
    y: number,
  ): void
  fill(): void
  stroke(): void
}

// Trace ONE ribbon edge, from the current point at (x0, y0) to (x1, y1). Five
// call sites below traced it by hand — two in the silhouette, two in the
// side-edge outline, one in the centerline — and the control points are the
// load-bearing part (see the cubic note below), so the spelling lives here once
// rather than five times. Symmetric in y, so an edge traced bottom-to-top gets
// the same curve read backwards.
function edgeTo(
  ctx: CanvasLike,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  isCurve: boolean,
) {
  if (isCurve) {
    const halfY = (y0 + y1) * 0.5
    ctx.bezierCurveTo(x0, halfY, x1, halfY, x1, y1)
  } else {
    ctx.lineTo(x1, y1)
  }
}

// The same cubic the curve shaders trace — syntenyTypes.slang's `sBlend` (the
// smoothstep X-blend) and `yCurve` (`1.5 t (1-t) + t³`) together form the cubic
// Bezier from (sx?, 0) to (sx?, height) with both control points at midheight
// on each anchor's x. Algebra:
//   (1-t)²(1+2t) = 1 - sBlend(t)
//   (h/2)·3t(1-t) + t³·h = h·[1.5t(1-t) + t³]
// so what the shader evaluates analytically per fragment is a single
// bezierCurveTo per edge here, with zero loss of fidelity (and perfect browser
// AA at the curve).
//
// syntenyShaderParity.test.ts evaluates the beziers these functions actually
// emit against the shader's own `sBlend`/`yCurve`, so the identity above is
// checked rather than asserted — it used to be a SYNC comment, which is a note
// to a future reader and not a mechanism. Every control point below is
// load-bearing: a midheight that drifts leaves the GPU fill and the Canvas2D /
// SVG fill tracing different paths, which shows as a sliver of background along
// a curved ribbon's edge in one backend and not the other.
//
// Corners are NOT widened here — adjacent ribbons that share a genomic
// boundary must have identical corner positions so their bezier curves
// trace the same path and meet without whitespace gaps. Canvas2D path AA
// renders thin/zero-width tips correctly without widening; the GPU keeps
// sub-pixel ribbons visible instead via perpCoverage's `expand` term (a
// minimum footprint, `minWidthPx`) and the `thinWidthFade` density fade, and the Canvas2D
// draw loop's own perpW<1 centerline branch is the twin of that.
export function buildFeaturePath(
  ctx: CanvasLike,
  c: ProjectedCorners,
  yTop: number,
  height: number,
  isCurve: boolean,
) {
  const yBot = yTop + height
  ctx.beginPath()
  ctx.moveTo(c.sx1, yTop)
  edgeTo(ctx, c.sx1, c.sx4, yTop, yBot, isCurve)
  ctx.lineTo(c.sx3, yBot)
  edgeTo(ctx, c.sx3, c.sx2, yBot, yTop, isCurve)
  ctx.closePath()
}

// Stroke only the two side (connecting) edges — left x1→x4, right x2→x3 —
// matching the GPU edge passes (syntenyEdge{Straight,Curve}.slang), which
// outline a clicked feature's connecting edges but NOT its top/bottom
// genome-axis edges. A closed-path stroke (buildFeaturePath + ctx.stroke)
// would draw two extra horizontal lines the GPU never shows.
export function strokeFeatureSideEdges(
  ctx: CanvasLike,
  c: ProjectedCorners,
  yTop: number,
  height: number,
  isCurve: boolean,
) {
  const yBot = yTop + height
  ctx.beginPath()
  ctx.moveTo(c.sx1, yTop)
  edgeTo(ctx, c.sx1, c.sx4, yTop, yBot, isCurve)
  ctx.moveTo(c.sx2, yTop)
  edgeTo(ctx, c.sx2, c.sx3, yTop, yBot, isCurve)
  ctx.stroke()
}

// The ribbon's centerline endpoints: the midpoint of its top edge and of its
// bottom edge. A KIND_MARKER tick's two edges are each a single point, so this
// returns that point unchanged for one.
function centerlineTopX(c: ProjectedCorners) {
  return (c.sx1 + c.sx2) * 0.5
}

function centerlineBottomX(c: ProjectedCorners) {
  return (c.sx3 + c.sx4) * 0.5
}

// Stroke the ribbon centerline — the centerline sibling of
// strokeFeatureSideEdges. Used for sub-pixel-thin features and zero-width
// KIND_MARKER ticks, where a 1px centerline stroke renders cleanly at any slope
// instead of ctx.fill()ing a degenerate sliver. Caller sets
// strokeStyle/lineWidth first.
//
// Takes the corners rather than the two midpoints, so the one place that knows
// how a centerline is derived from a ribbon is this file — the same place
// ribbonPerpWidth measures the slope of that centerline.
export function strokeCenterline(
  ctx: CanvasLike,
  c: ProjectedCorners,
  yTop: number,
  height: number,
  isCurve: boolean,
) {
  const xt = centerlineTopX(c)
  const xb = centerlineBottomX(c)
  ctx.beginPath()
  ctx.moveTo(xt, yTop)
  edgeTo(ctx, xt, xb, yTop, yTop + height, isCurve)
  ctx.stroke()
}

// Per-axis scale + pan for one track's geometry, in the same form the shader's
// Uniforms carry: screen X is `bpRel * bpPerPxInv + panPx`. Pan being a single
// scalar per axis is what lets the pick index survive a pan (see buildPickIndex)
// — panning shifts panPx without moving any corner relative to the others.
export interface ComputedTransform {
  bpPerPxInv0: number
  bpPerPxInv1: number
  panPx0: number
  panPx1: number
}

// The uniforms the shader consumes, computed once for the CPU paths too —
// `syntenyRibbonMarks`' uniform write puts these same values into the UBO, so
// this is the producer rather than a copy of a consumer.
//
// `panPx = (base - offsetPx*bpPerPx)/bpPerPx` is how far the view has panned
// from the geometry's fetch-time base. Float64 here (the GPU narrows it to
// Float32, which is exact because the delta is bounded by the pan buffer). See
// ADR-067.
export function computeTransform(
  params: SyntenyTrackRenderParams,
  data: { base0: number; base1: number },
): ComputedTransform {
  const bpPerPxInv0 = 1 / params.bpPerPx0
  const bpPerPxInv1 = 1 / params.bpPerPx1
  return {
    bpPerPxInv0,
    bpPerPxInv1,
    panPx0: (data.base0 - params.offsetPx0 * params.bpPerPx0) * bpPerPxInv0,
    panPx1: (data.base1 - params.offsetPx1 * params.bpPerPx1) * bpPerPxInv1,
  }
}

export interface ProjectedCorners {
  sx1: number
  sx2: number
  sx3: number
  sx4: number
}

// Mutable scratch for `projectCorners`, so the per-instance loops (draw, pick,
// pick-index build) don't allocate one object per instance — at 500k instances
// that allocation dominated the pick-index rebuild. Corners never outlive the
// iteration that projected them, so every caller can hold a single scratch for
// the whole loop.
export function makeCornerScratch(): ProjectedCorners {
  return { sx1: 0, sx2: 0, sx3: 0, sx4: 0 }
}

// SYNC: matches computeCorners in syntenyTypes.slang. Corners are window-
// relative bp (cumBp - base), so screen X is `bpRel * bpPerPxInv + panPx` —
// the identical expression the shader evaluates, spelled once in
// `projectSpanCorners` below and reached from here as its one-instance case.
export function projectCorners(
  data: SyntenyInstanceData,
  i: number,
  t: ComputedTransform,
  out: ProjectedCorners,
) {
  return projectSpanCorners(data, i, i, t, out)
}

// One instance's START edge (corners 1 and 4) joined to another's END edge
// (corners 2 and 3). `first === last` is `projectCorners` above, which is the
// only shape anything DRAWN has. The other case is the pick engine's synthetic
// feature bodies, where a run of match tiles stands in for the full-span quad
// transparent-indels mode does not emit — see buildPickIndex.
export function projectSpanCorners(
  data: SyntenyInstanceData,
  first: number,
  last: number,
  t: ComputedTransform,
  out: ProjectedCorners,
) {
  out.sx1 = data.bp1[first]! * t.bpPerPxInv0 + t.panPx0
  out.sx2 = data.bp2[last]! * t.bpPerPxInv0 + t.panPx0
  out.sx3 = data.bp3[last]! * t.bpPerPxInv1 + t.panPx1
  out.sx4 = data.bp4[first]! * t.bpPerPxInv1 + t.panPx1
  return out
}

// The corners `isRibbonCulled` tests instance `i` per edge on: its feature's
// full-span base, or its own corners where the geometry names no feature base.
// SYNC: matches the `cull` corners fillVsBegin projects in syntenyTypes.slang,
// which are the values `interleaveInstances` packs.
export function projectCullCorners(
  data: SyntenyInstanceData,
  i: number,
  t: ComputedTransform,
  out: ProjectedCorners,
) {
  const lanes = data.featureCorners ?? data
  const j = data.featureCorners ? instancePlacements(data)[i]! : i
  out.sx1 = lanes.bp1[j]! * t.bpPerPxInv0 + t.panPx0
  out.sx2 = lanes.bp2[j]! * t.bpPerPxInv0 + t.panPx0
  out.sx3 = lanes.bp3[j]! * t.bpPerPxInv1 + t.panPx1
  out.sx4 = lanes.bp4[j]! * t.bpPerPxInv1 + t.panPx1
  return out
}

// The see-through quad between two tiles of one feature: `before`'s END edge
// joined to `after`'s START edge, which is where transparent-indels mode leaves
// an indel unpainted. Nothing draws it; the pick engine asks it which indel the
// pointer is in.
export function projectGapCorners(
  data: SyntenyInstanceData,
  before: number,
  after: number,
  t: ComputedTransform,
  out: ProjectedCorners,
) {
  out.sx1 = data.bp2[before]! * t.bpPerPxInv0 + t.panPx0
  out.sx2 = data.bp1[after]! * t.bpPerPxInv0 + t.panPx0
  out.sx3 = data.bp4[after]! * t.bpPerPxInv1 + t.panPx1
  out.sx4 = data.bp3[before]! * t.bpPerPxInv1 + t.panPx1
  return out
}

// The ribbon's horizontal width at whichever END is wider. Its two edges'
// separation is affine in the blend, so the extremes are always at the ends —
// which is what makes the two measures below one expression apart.
function widestEdgePx(c: ProjectedCorners) {
  return Math.max(Math.abs(c.sx2 - c.sx1), Math.abs(c.sx4 - c.sx3))
}

// Ribbon perpendicular (visual) thickness in px, in the one-number-per-ribbon
// chord model. A steep diagonal can span several px horizontally yet be
// razor-thin perpendicular, so keying on horizontal span alone mis-measures it.
//
// Taken at the wider end. It is not the whole of fill vs stroke; see
// ribbonMaxPerpWidth for why those came apart.
export function ribbonPerpWidth(c: ProjectedCorners, height: number) {
  return widestEdgePx(c) / chordPerpFactor(c, height)
}

// How much the slope of the ribbon's centerline foreshortens a horizontal width.
function chordPerpFactor(c: ProjectedCorners, height: number) {
  return Math.hypot(
    1,
    (centerlineBottomX(c) - centerlineTopX(c)) / Math.max(height, 1),
  )
}

// The widest the ribbon is perpendicular to itself ANYWHERE along its length,
// which is the question "is this ever more than a hairline" — so it is what
// decides fill vs centerline-stroke in drawSyntenyTrack,
// and through that pickability in pickFeatureAtPoint. Both call this, so "drawn
// as a solid fill" and "pickable" stay one boundary.
//
// The widest point is an end (see widestEdgePx), and CURVE MODE IS WHY THIS IS
// NOT `ribbonPerpWidth`: the x-curve is momentarily vertical at both ends, so
// the widest point is foreshortened by nothing at all, while the chord factor
// there is the whole ribbon's travel. Corners (0, 15, 2015, 2000) at h=100
// measure 0.75 that way against a true 15px at each end — so a band the GPU
// draws 15px wide (tapering to 0.75 at its middle, which is the shape a bezier
// connector has) was a 1px hairline in Canvas2D and in the SVG export, and was
// not clickable. Straight mode carries one slope everywhere and is unchanged.
//
// Filling is the accurate branch once the ribbon clears a pixel anywhere: it
// traces the true silhouette, pinch included, where the stroke branch replaces
// the whole shape with a 1px line. The remaining gap is a curve's sub-pixel
// pinch with the thin fade off: the fill inks its true width there, where the
// GPU holds the ribbon to a full-strength 1px band.
export function ribbonMaxPerpWidth(
  c: ProjectedCorners,
  height: number,
  isCurve: boolean,
) {
  return isCurve ? widestEdgePx(c) : ribbonPerpWidth(c, height)
}

// Whether the ribbon draws as a 1px centerline (`ribbonMaxPerpWidth` under a
// pixel), and the alpha factor that centerline takes: the shader's own
// `thinWidthFade` of its mean thickness, so an indel, a wedge narrowing to
// nothing at one end, inks its area. A fill of one would taper, but Chrome's GPU
// raster samples a sliver that thin as a row of dots.
// `cull` is the feature base a match tile is a share of (`projectCullCorners`).
// A tile takes its share only where that base is a centerline too. A base a
// pixel wide anywhere fills at its true width, so its tiles ink theirs.
export function ribbonThinFade(
  c: ProjectedCorners,
  height: number,
  isCurve: boolean,
  kind: number,
  fadeThin: boolean,
  cull = c,
) {
  const thin = ribbonMaxPerpWidth(c, height, isCurve) < 1
  const wholeThin = ribbonMaxPerpWidth(cull, height, isCurve) < 1
  const top = c.sx2 - c.sx1
  const bottom = c.sx3 - c.sx4
  return {
    thin,
    fade: thin
      ? thinWidthFade(
          (Math.abs(top) + Math.abs(bottom)) / 2 / chordPerpFactor(c, height),
          kind,
          wholeThin
            ? ribbonShare(
                kind,
                top,
                bottom,
                cull.sx2 - cull.sx1,
                cull.sx3 - cull.sx4,
              )
            : 0,
          fadeThin,
        )
      : 1,
  }
}

// Slack on the hull cull below, covering the widest thing a ribbon can paint
// outside its own corners: a 1px centerline/outline stroke (±0.5px) plus the
// browser's antialiasing of it.
const HULL_CULL_PAD_PX = 1

// Drop an instance that can't paint a visible pixel, by two tests.
//
// Hull: a ribbon's horizontal extent is bounded by its four corners (the curve
// mode's bezier control points are the corners themselves, so the curve stays
// within their x-hull), so a hull entirely off the canvas paints nothing.
// syntenyTypes.slang's isCulled() asks it at the overdraw band; this asks it at
// the canvas edge, which the shader need not — the GPU rasterizer discards
// those triangles for free, whereas the CPU path pays full path construction
// for each, and the SVG export pays serialization too (measured on the volvox
// export: ~60% of the ribbon <path> elements were entirely outside the level's
// clip rect, since overdrawPx defaults to 1000px).
//
// Per-edge: drop the instance when any single edge of its FEATURE's base
// (`cull`, from projectCullCorners) lies entirely outside the overdraw band. A
// hull-only check would keep drawing trapezoids that span huge horizontal
// travel. Asked of the feature rather than the instance because a match tile
// is a slice of that one trapezoid: culled per its own edges, a long chain
// whose two rows have drifted apart kept only the tiles with both edges in the
// band, a stripe floating between the panels, where its base draws as a
// sheared ribbon leaving the frame.
//
// Both tests are `spanOutsideBand`, the generated twin of the comparison
// isCulled() makes in syntenyTypes.slang; the hull here runs at a tighter pad.
//
// Travel (markers only): drop a tick that runs further horizontally between its
// two ends than the view is wide. Also the shader's own, and asked per frame on
// both sides because the distance moves with the two views' relative pan — see
// markerTravelsTooFar.
export function isRibbonCulled(
  c: ProjectedCorners,
  cull: ProjectedCorners,
  viewWidth: number,
  overdrawPx: number,
  // A marker is a 1px line between one point per view, so the hull IS its
  // extent and the per-edge test below would drop it whenever ONE end left the
  // band — see the marker arm of isCulled() in syntenyTypes.slang for the
  // inversion this deleted half the tick fan on.
  isMarker = false,
) {
  // The canvas edge and the overdraw band were two separate hull tests, which
  // is one test at whichever pad is tighter: with the default 1000px overdraw
  // the canvas-edge one culled nothing the band's had not, and it only bites at
  // all when overdrawPx is under a pixel.
  const hullPad = Math.min(HULL_CULL_PAD_PX, overdrawPx)
  const hullOutside = spanOutsideBand(
    Math.min(c.sx1, c.sx2, c.sx3, c.sx4),
    Math.max(c.sx1, c.sx2, c.sx3, c.sx4),
    viewWidth,
    hullPad,
  )
  // A marker's two corners per view coincide, so sx1 and sx3 are its two ends —
  // the same pair the shader reads as c.x and c.z.
  return (
    hullOutside ||
    (isMarker
      ? markerTravelsTooFar(c.sx1, c.sx3, viewWidth)
      : spanOutsideBand(
          Math.min(cull.sx1, cull.sx2),
          Math.max(cull.sx1, cull.sx2),
          viewWidth,
          overdrawPx,
        ) ||
        spanOutsideBand(
          Math.min(cull.sx3, cull.sx4),
          Math.max(cull.sx3, cull.sx4),
          viewWidth,
          overdrawPx,
        ))
  )
}
