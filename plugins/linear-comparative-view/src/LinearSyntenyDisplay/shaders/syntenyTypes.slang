// Shared per-instance layout + uniform block for fill/edge synteny shaders.
// Each instance is one parallelogram (or one curved ribbon strip): four corner
// positions in WINDOW-RELATIVE bp — cumBp minus a per-axis fetch-time base
// (`base0`/`base1` = offsetPx*bpPerPx at fetch). Corners 1/2 belong to the top
// view (view 0), corners 3/4 to the bottom view (view 1).
//
// The base keeps on-screen corners small-magnitude, so a single Float32 per
// corner is sub-pixel accurate — no hi/lo hp-math split. (Absolute cumBp is
// genome-scale, up to Gbp, and would need the split; the base cancels that.)
// This is viable because the fetch is now scoped per window and refetches when
// the window moves, so the base stays near the view. Far-off-screen corners
// (distant-mate diagonals) lose absolute precision but only on the clipped-away
// sliver — visible error stays ~viewportWidth*2^-23.
//
// Curve mode and straight-line mode live in separate shader files
// (syntenyFill{Curve,Straight}.slang, syntenyEdge{Curve,Straight}.slang) so
// there are no `isCurve` branches anywhere; each mode's mark declines the
// block the other draws (`paintsBlock` on `drawCurves`), so one uploaded
// buffer serves both. This module is mode-agnostic.
// The two kind predicates are pure scalar decisions the Canvas2D renderer and
// the CPU pick engine must make identically; both import the generated twins
// rather than re-spelling the thresholds (adr-051).
//! js-export: hoverLevel, isInstanceInvisible, isCigarKind, isMarkerKind, isTileKind, spanOutsideBand, markerTravelsTooFar, fillShade, hoverDarken, thinWidthFade, sBlend, yCurve
//! oracle-skip: perpCoverage — each pf is an edge's sqrt(1 + slope²), never under 1, and the probe's 0.25 beside -100.5 cancels in 0.5 * (pfL + pfR), so a 65536 px edge's float32 rounding is amplified past the slack; no twin is emitted for it (js-skip), so the skip costs only emitter coverage
//! export-consts: KIND_CIGAR_MIN, KIND_MARKER, KIND_BASE_TILE, STROKE_ALPHA
//! js-skip: sBlendDeriv — the ribbon tangent, for extruding an edge normal per fragment; Canvas2D draws one bezierCurveTo and never needs the derivative
//! js-skip: yCurveDeriv — same as sBlendDeriv, the other half of the tangent
//! js-skip: vertCoverage — the top/bottom antialiasing ramp, measured per fragment; Canvas2D gets its edge AA from the rasterizer
//! js-skip: perpCoverage — measures perpendicular width per fragment from each edge own foreshortening, where Canvas2D measures it once for the whole ribbon (ribbonPerpWidth). Same quantity, deliberately different estimator — only the perpW < 1 boundary is shared, and that is a comparison, not a function
module syntenyTypes;

// Re-exported so every synteny pass gets `screenToClip` (and the rest of
// hpmath) from its single `import syntenyTypes;` — the transform is shared
// with the dotplot / hic renderers, so it must not be re-spelled here.
__exported import hpmath;

// Not re-exported for the same reason: the shared vertex prologue unpacks the
// instance color and the shared fragments own every AA ramp, so this module
// holds both dependencies and no pass needs to import either.
import antialias;
import colorPack;

public struct Instance {
  public float bp1               : ATTR0;
  public float bp2               : ATTR1;
  public float bp3               : ATTR2;
  public float bp4               : ATTR3;
  public uint  color             : ATTR4;
  public float featureId         : ATTR5;
  // Per-instance KIND tag (KIND_BASE/KIND_CIGAR_*/etc from syntenyKinds.ts).
  // The fill fragment uses it only for shading: CIGAR indel tiles get the
  // ground pre-blend in shadeFill and fade by their own width in fillFs.
  // The coverage/AA path is identical to BASE, so indels aren't aliased.
  public float kind              : ATTR6;
  // The corners of this instance's FEATURE's full-span base, in the same
  // window-relative bp as bp1..bp4, which `isCulled` tests per edge. A base is
  // its own feature; a match tile is a slice of one, culled with it.
  public float cullBp1           : ATTR7;
  public float cullBp2           : ATTR8;
  public float cullBp3           : ATTR9;
  public float cullBp4           : ATTR10;
};

// First CIGAR kind, and the source of truth for the boundary: syntenyKinds.ts
// derives `KIND_CIGAR_MATCH` from this via `//! export-consts`, and numbers the
// CIGAR kinds contiguously above it. Emitted kinds are KIND_BASE (0),
// KIND_BASE_TILE (1), KIND_MARKER (2), and the per-CIGAR indel tiles I/D/N
// (4/5/6) — the boundary itself is never an emitted instance. The shaders need
// only the BASE-vs-CIGAR split, not the exact kind.
public static const float KIND_CIGAR_MIN = 3.0;

// Distinguishes indel tiles from whole-feature BASE instances for shading only
// (ground pre-blend, fade by own width); both share the same edge AA.
public bool isCigarKind(float kind) { return kind >= KIND_CIGAR_MIN; }

// The "location marker" tick: a periodic zero-width vertical line emitted
// across large matches for visual context.
// Rendered as a fixed 1px line at its own packed alpha, not subject to the
// sub-pixel width fade (which would zero a zero-width quad) or global alpha.
public static const float KIND_MARKER = 2.0;
public bool isMarkerKind(float kind) { return abs(kind - KIND_MARKER) < 0.5; }

// One match segment of a TILED ribbon. Transparent-indel mode paints a feature
// as one quad per match segment instead of one full-span base, so the indels
// between them stay see-through — `isTiled` in buildSyntenyGeometry.ts is what
// emits these. Colored and picked exactly as KIND_BASE; the only thing this tag
// changes is the width fade, which for a tile is a density term rather than a
// display option (see thinWidthFade).
public static const float KIND_BASE_TILE = 1.0;
public bool isTileKind(float kind) { return abs(kind - KIND_BASE_TILE) < 0.5; }

// Floor for the density-honest sub-pixel fade below (widthFade). Without a
// floor, a whole-genome view with no length filter (e.g. a raw
// minimap2 PAF) is almost entirely sub-pixel-thin, so every ribbon fades
// toward zero and overlap accumulation never catches up — the view goes
// nearly blank instead of merely de-emphasized. Keeps a single thin ribbon
// faintly locatable; dense overlaps still read brighter via alpha blend.
public static const float WIDTH_FADE_FLOOR = 0.15;

// The fade curve itself, as both backends apply it: identity unless the ribbon
// is a fadeable one, then its perpendicular width capped at 1.
//
// A TILE fades unconditionally and with NO floor, and both differences are
// arithmetic rather than taste. A sub-pixel ribbon paints a 1px band it does
// not fill (perpCoverage's `expand`, and the Canvas2D centerline stroke that
// stands in for it), so its alpha has to carry the width the band overstates —
// that is what the fade is. For an untiled ribbon each feature lays down one
// such band, so leaving the fade off just means "every alignment at full
// alpha", which is a look someone can want. A tiled feature lays down one per
// match segment, packed a perpendicular width apart, so the SAME 1px minimum
// makes them overlap each other: at full alpha, N tiles per pixel composite to
// 1-(1-a)^N instead of a. Measured on a ribbon sheared 9x its own height, that
// was 2.75x the ink of the same feature in colored-indel mode, which reads as
// the fans going dark on nothing but a change of CIGAR display mode.
//
// Fading each tile by its own width is what makes them add back up: N tiles of
// width w over one pixel composite to 1-(1-w*a)^(1/w), just under `a`, at any
// w. The FLOOR is what would break that again — it is there so a lone thin
// ribbon stays locatable rather than fading toward invisible, and a tile is
// locatable through the ribbon its neighbours build, so below the floor it
// would only re-inflate the same product (0.05px tiles: 20 per pixel at a
// floored 0.15 each, 2.3x). So the floor stays a whole-ribbon affordance.
//
// AN INDEL FADES THE SAME WAY, for its own reason. An insertion or deletion is
// interbase: a wedge between two things that narrows to nothing at one end, so
// part of every one is under a pixel wide at any zoom. Held at full strength
// that part is a hairline, over a third or more of the band's height in curve
// mode where the width leaves zero quadratically. By its width it vanishes
// into the tip, which is the coverage a path fill gives the same shape.
//
// The kind is passed rather than a precomputed bool because the two callers
// otherwise reach these three cases by different routes — the fragment shader
// has the kind it was handed, while Canvas2D has already `continue`d past
// markers — and this is the decision, not the conversion (adr-051).
public float thinWidthFade(float perpW, float kind, bool fadeThinAlignments) {
  if (isTileKind(kind) || isCigarKind(kind)) {
    return min(perpW, 1.0);
  }
  bool applies = !isMarkerKind(kind) && fadeThinAlignments;
  return applies ? clamp(perpW, WIDTH_FADE_FLOOR, 1.0) : 1.0;
}

// Per-view `panPx` + `bpPerPxInv`. `panPx = (base - offsetPx*bpPerPx)/bpPerPx`
// (computed float64 on the main thread from a SMALL delta — see
// syntenyRibbonMarks' uniform write) carries how far the current view has panned
// from the fetch-time base, so `bpRel*bpPerPxInv + panPx` reconstructs the
// LGV-aligned screen X. The delta is bounded by the pan buffer, so panPx is a
// small, exactly-representable Float32.
public struct Uniforms {
  public float2 resolution;
  // Ribbon height in CSS px, floored at 1 by writeUniforms. Floored on the CPU
  // rather than per-shader so `u.height` is directly usable as the y-span and
  // the yCurve scale everywhere, with no `max(u.height, 1.0)` to keep in sync
  // across four shaders (they disagreed on where to apply it).
  public float  height;
  public float  panPx0;
  public float  bpPerPxInv0;
  public float  panPx1;
  public float  bpPerPxInv1;
  public float  overdrawPx;
  public float  alpha;
  public float  hoveredFeatureId;
  public float  clickedFeatureId;
  public float  yTop;
  public float  fadeThinAlignments;
  // getDpr() (capped at MAX_DPR), needed because these shaders measure in CSS
  // px but rasterize on the device-px grid — see antialias.slang.
  public float  devicePixelRatio;
  // The band's ground: whatever both backends just cleared the canvas to, as
  // linear 0-1 rgb. shadeFill pre-blends an indel against it and writes opaque,
  // which agrees with the base ribbon composited beside it only if the
  // destination really is this color — `syntenyGroundClear` is the
  // whole argument, and `writeSyntenyUniforms` is what keeps the two in step.
  public float3 ground;
  // Ink for what is drawn ONTO the band rather than composited into it: the
  // clicked outline here, and the location ticks through their packed color.
  // `getContrastText(ground)` on the CPU side, so a dark band gets light ink.
  public float3 ink;
  // The hovered stretch of matches as window-relative bp, (lo, hi) on the top
  // view's axis then the bottom's; an instance inside both is the one the
  // pointer is on. `WHOLE_FEATURE` bounds take in every instance.
  public float4 hoveredStretch;
};

// The four projected corner X positions in CSS-px screen space, held as a plain
// float4 with lanes (x1, x2, x3, x4) — x/y are the top view's corners, z/w the
// bottom view's. This is the SAME value FillVsOut.corners carries, so the vertex
// stage hands the fragment its corners without repacking a struct into a vector.
//
// The lanes are corners, not edges. Which corner pairs with which to form the two
// ribbon EDGES is stated in exactly one place, `ribbonEdges`, and everything that
// needs an edge — the vertex polygon, the fragment's analytic clip, the pads —
// goes through it or through the two derived helpers beside it.
//
// screenX = (cumBp - offsetPx*bpPerPx)/bpPerPx, with cumBp = bpRel + base folded
// so only small magnitudes reach Float32: bpRel*inv (on-screen bpRel is small)
// plus panPx = (base - offsetPx*bpPerPx)*inv.
public float4 computeCorners(Instance inst, Uniforms u) {
  return float4(inst.bp1 * u.bpPerPxInv0 + u.panPx0,
                inst.bp2 * u.bpPerPxInv0 + u.panPx0,
                inst.bp3 * u.bpPerPxInv1 + u.panPx1,
                inst.bp4 * u.bpPerPxInv1 + u.panPx1);
}

// Does [lo, hi] lie entirely outside the visible band, which is [0, w] widened
// by `pad` on both sides?
//
// Six sites ask it: the hull and the two feature edges in `isCulled` below, and
// the same three in `isRibbonCulled` (syntenyRibbonPath.ts), which the Canvas2D
// draw and the CPU pick engine share. `isCulled` takes a float4 and so is
// outside the twin emitter's scalar subset — the CPU side cannot import the
// whole decision, so this is the part of it that is `//! js-export`ed, and the
// comparison is one function for all six.
//
// `pad` is a parameter rather than `u.overdrawPx` read inside because the two
// sides pass different pads: the band's overdraw for the per-edge tests, and on
// the CPU a tighter canvas-edge one for the hull. Which pad applies is the
// caller's decision; the comparison is not.
public bool spanOutsideBand(float lo, float hi, float w, float pad) {
  return hi < -pad || lo > w + pad;
}

// The second marker rule, beside the hull one in `isCulled`: how far a tick may
// travel horizontally between its two ends before it stops being a mark.
//
// A tick is a line from a point in the top view to the point it maps to in the
// bottom one, and the hull test keeps it whenever that LINE touches the frame —
// right geometry, and past a certain shear a useless mark: the line enters the
// band at one edge and leaves at the other, drawing a few degrees off horizontal
// with neither end anywhere a reader can look.
// `hg002_haplotypes_location_markers` shipped with one across the top of its
// ribbon and was denied for it twice ("please double check previous agents notes
// about the almost horizontal line. i dont like it"); rendering the same window
// with markers off is what identified it, since it looks like a border rather
// than a mark.
//
// THIS OVERRIDES THE HULL RULE'S DISTINCTIVE CASE, and saying so is the point of
// the comment. A tick with its two ends outside the band in OPPOSITE directions —
// the case the hull test is written for, where testing the ends separately would
// drop a tick that crosses the frame at mid-height — spans the band, so it
// travels further than the view is wide by construction and this cap always
// takes it. The two rules cannot both hold there: the shape the hull rule
// protects and the shape the review rejected are the same shape. What the hull
// rule keeps that this still allows is the ordinary case — one end off-screen,
// the other on it.
//
// What survives is what a marker is for. An inversion or an indel INSIDE the
// frame shears a tick by at most about what is on screen, so the cap sits above
// every correspondence a reader could follow with their eyes and below every one
// they could not.
//
// THE VIEW'S WIDTH, and asked HERE rather than where the worker emits the tick.
// The travel is a function of how far the two views have panned APART, and they
// drift by up to a pan buffer without refetching (`fetchRegionsKey` snaps to a
// buffer-sized grid), which is wider than the cap. Answered at fetch time the
// rule therefore went stale on exactly the pan that makes it wrong: pan one row
// alone and every tick on screen now travels further than the cap allows while
// all of them keep drawing, which is the near-horizontal line back again — and
// ticks dropped at fetch time stayed dropped once a pan brought their ends
// together. Both backends ask it per frame instead, against the live pan.
// A WORKER-SIDE WINDOW IS SIZED OFF THIS RULE. `buildSyntenyGeometry` clamps the
// tick ladder to the stretch of query axis where a tick could still satisfy both
// this cap and the hull test, which is what keeps its allocation bounded by the
// viewport instead of by the alignment's genomic width. Loosening the cap here
// without widening that window leaves the grid stopping short at the edges of a
// sheared view, with nothing failing — see the `markerWindowPx` comment for the
// derivation and for which direction is safe.
public bool markerTravelsTooFar(float topX, float bottomX, float w) {
  return abs(topX - bottomX) > w;
}

public bool isCulled(float4 c, float4 cull, float kind, Uniforms u) {
  float mOff = u.overdrawPx;
  float rW = u.resolution.x;
  bool hullOutside = spanOutsideBand(min(min(c.x, c.y), min(c.z, c.w)),
                                     max(max(c.x, c.y), max(c.z, c.w)),
                                     rW, mOff);
  // A MARKER IS CULLED HERE, ON ITS HULL. It is a 1px line between two points,
  // one per view, so the hull is its whole extent and either endpoint being on
  // screen means part of the line is. The per-edge test below would drop it
  // whenever ONE endpoint left the band — and the two endpoints of a marker are
  // exactly what a crossed ribbon pulls apart, so on an inversion spanning the
  // frame, panning past the overdraw band deleted the leading half of the tick
  // fan while the ribbon under it stayed.
  //
  // What replaces the per-edge test for a marker is the travel cap, which is the
  // rule that shape actually needs — see markerTravelsTooFar. A marker's two
  // corners per view coincide, so c.x and c.z are its two ends.
  //
  // Everything else is culled per edge on its FEATURE's base, `cull`, or on its
  // own hull. Per edge is deliberately harsher than a hull: an edge entirely
  // outside the band contributes only a sliver, and keeping the instance costs a
  // trapezoid spanning the whole horizontal travel. On the feature because a
  // match tile is a slice of that one trapezoid: culled per its own edges, a
  // long chain whose rows have drifted apart kept only its tiles with both
  // edges in the band, a stripe floating between the panels where the base
  // draws as a sheared ribbon leaving the frame. The hull then drops the tiles
  // of a passing feature that lie wholly off the band, which per edge on the
  // feature no longer does. For a base, `cull` is `c` and the hull is subsumed
  // by the per-edge pair (syntenyCull.test.ts).
  return hullOutside
      || (isMarkerKind(kind)
          ? markerTravelsTooFar(c.x, c.z, rW)
          : spanOutsideBand(min(cull.x, cull.y), max(cull.x, cull.y), rW, mOff)
            || spanOutsideBand(min(cull.z, cull.w), max(cull.z, cull.w), rW,
                               mOff));
}

// Ease-in-out ribbon basis (single source of truth). Curve mode traces y(t) =
// height·yCurve(t) vertically and blends edge X by sBlend(t); the fill-curve
// fragment inverts yCurve via Newton using yCurveDeriv. Keeping the cubic in
// one place stops the fill and edge passes from drifting out of sync.
//
// There is a fifth call site, and it is not in a shader: the Canvas2D/SVG path
// draws this curve as a `bezierCurveTo` with both control points at midheight
// (syntenyRibbonPath.ts), which is the same cubic in a different
// parameterization. `//! js-export`ed so the identity is checked at those
// control points rather than asserted in a comment — the two derivatives stay
// shader-only, since Canvas2D never inverts the curve.
public float sBlend(float t)      { return t * t * (3.0 - 2.0 * t); }
public float sBlendDeriv(float t) { return 6.0 * t * (1.0 - t); }
public float yCurve(float t)      { return 1.5 * t * (1.0 - t) + t * t * t; }
public float yCurveDeriv(float t) { return 1.5 - 3.0 * t + 3.0 * t * t; }

// Perpendicular coverage cx for a fill fragment at screen X `x`. `edge0`/`edge1`
// are the two ribbon edges at this y (screen X); `pf0`/`pf1` are EACH edge's own
// slope foreshortening (sqrt(1+slope²) of that edge's tangent, not the
// centerline's). `kind` and `fadeThin` are what thinWidthFade reads to decide
// how much of a fade this fragment's ribbon takes.
//
// Using per-edge slopes is the fix for boundary fuzz on curved ribbons: the old
// model measured distance from the centerline with one shared perpFactor, but
// where the two edges diverge in slope — a width-changing / concave-neck region
// — that shared slope is wrong for both edges, so the coverage transition
// smeared across many px (visibly fuzzy in transparent mode; hidden behind the
// opaque base in colored mode). Measuring each edge's own signed perpendicular
// distance keeps the transition ~1px on both edges regardless of curvature.
float perpCoverage(float x, float edge0, float edge1, float pf0, float pf1,
                   float kind, bool fadeThin, float dpr) {
  float xL = min(edge0, edge1);
  float xR = max(edge0, edge1);
  float pfL = (edge0 <= edge1) ? pf0 : pf1;
  float pfR = (edge0 <= edge1) ? pf1 : pf0;
  // Signed perpendicular distance (screen px) inward from each edge.
  float dL = (x - xL) / pfL;
  float dR = (xR - x) / pfR;
  // Perpendicular (visual) width, averaging the two edge foreshortenings.
  float perpW = (xR - xL) / (0.5 * (pfL + pfR));
  // 1px minimum footprint: push both edges outward for a sub-pixel-thin ribbon
  // so it stays a locatable ~1px band rather than dropping between samples.
  // Wide ribbons (perpW >= 1) are unaffected.
  float expand = max(0.5 - 0.5 * perpW, 0.0);
  dL += expand;
  dR += expand;
  // Density-honest sub-pixel fade — see thinWidthFade. The per-fragment perpW
  // here and the whole-ribbon one Canvas2D measures from the corners are
  // deliberately different quantities; the fade curve applied to them is not,
  // so only that is shared.
  float widthFade = thinWidthFade(perpW, kind, fadeThin);
  // Per-edge AA, one output pixel each. dL/dR are
  // constructed as TRUE perpendicular distances — each divided by its own edge's
  // foreshortening — so the ramp width is a known constant at every slope rather
  // than something to measure. NOT fwidth (=|ddx|+|ddy|), which overshoots by up
  // to √2 on diagonals and softens slanted ribbon edges. See
  // drewcassidy.me/2020/06/26/sdf-antialiasing/.
  //
  // Measuring it with ddx/ddy (what this did before) is wrong in the two places
  // the derivative stops matching the analytic value. In the AA rows above and
  // below the ribbon the caller's `t` clamps, freezing the edges, and the
  // measured gradient collapses by a further 1/pf (0.05-0.32 of its correct
  // value on slanted ribbons) — a near-hard side edge on the ribbon's top and
  // bottom rows. At a bowtie's pinch the 2x2 quad straddles the edge-identity
  // swap and reads 0.707. The analytic width is right in both.
  return edgeCoverage(dL, dpr) * edgeCoverage(dR, dpr) * widthFade;
}

// Ribbon edge X positions + per-edge slope foreshortening at a point along the
// ribbon, shared by both fill passes so the drift-prone per-edge slope formula
// (the boundary-fuzz fix documented in perpCoverage) lives in ONE place. `s` is
// the X-blend value and `sd = ds/dt`, `dydt = dy/dt` give each edge its own
// dx/dy: straight mode passes s=t, sd=1, dydt=h (linear y); curve mode passes
// s=sBlend(t), sd=sBlendDeriv(t), dydt=h·yCurveDeriv(t).
struct FillEdges {
  float edge0;
  float edge1;
  float pf0;
  float pf1;
};

FillEdges fillEdges(float4 c, float s, float sd, float dydt) {
  float2 e = ribbonEdges(c, s);
  // Each edge's own dx/dy: its total travel scaled by this point's ds/dy.
  float2 slope = ribbonEdgeDeltas(c) * (sd / abs(dydt));
  FillEdges o;
  o.edge0 = e.x;
  o.edge1 = e.y;
  o.pf0 = sqrt(1.0 + slope.x * slope.x);
  o.pf1 = sqrt(1.0 + slope.y * slope.y);
  return o;
}

// How far a fill is faded, and how much hover darkens it. These two scalars are
// the whole of what the Canvas2D twin has to reproduce from shadeFill below —
// the rest is the channel blend, and the two backends spell that in different
// spaces (0-1 floats here, 0-255 bytes inside an `rgba()` string there). Per
// adr-051 the exportable thing is the decision, not the conversion, so they are
// factored out here and lifted into TS by `//! js-export`.
//
// One expression covers both fill branches: BASE writes `fillShade` straight
// out as its alpha, CIGAR uses it as the ground pre-blend factor. They were
// separately-spelled but identical before, which is exactly the shape that
// drifts.
//
// The cap is a cap on the BOOST, not on the alpha: `max(a, ...)` is what keeps
// hover from running backwards. Without it, the ×5/0.35 pair reduces the alpha of
// anything already above 0.35 — so with the opacity slider anywhere past that
// (it reaches 1.0; the default is 0.25), hovering made a ribbon the FAINTEST thing
// on screen instead of the most findable, and hoverDarken's 0.7 on the rgb could
// not make up for it. Below 0.35 the max is inert, so the low display alphas a
// whole-genome view actually uses are untouched.
//
// Composited for a tomato ribbon, the default strand color, over white: at the
// 0.25 default hovering gives (255,216,209) -> (228,190,183), and at 1.0
// (255,99,71) -> (178,69,50), which is the strongest cue of any setting rather
// than the weakest as was once feared. The weak point is displayAlpha EXACTLY
// 0.35, where hovering lands on the same color as hovering at 0.25 because both
// clamp here: the un-hovered ribbon has already reached the alpha the boost
// would take it to, so only hoverDarken is left and the red channel moves
// 27/255. Still visible, and a narrow band, so it is left alone, but that is the
// opacity to look at if this is ever revisited. `browser-tests/hover-probe.ts`
// renders it.
public float fillShade(float colorAlpha, float displayAlpha, bool isHovered) {
  float a = colorAlpha * displayAlpha;
  return isHovered ? max(a, min(a * 5.0, 0.35)) : a;
}

public float hoverDarken(bool isHovered) { return isHovered ? 0.7 : 1.0; }

// Fill fragment output: feature color with hover darkening + alpha boost, with
// coverage folded into the alpha (straight, not premultiplied — the HAL's
// default blend is src-alpha / one-minus-src-alpha).
// CIGAR kinds are indel quads drawn over a visible base block. They are
// pre-blended with u.ground at `shade` and output opaque, so they fade like
// they're over the band's ground while fully covering the base block. Opaque
// whatever the ribbon's own fade: writing at the faded alpha mixed the indel
// back toward the base block's color. The cost is that a wedge also covers any
// earlier ribbon under its own, a pale hole where ribbons overlap; tiling the
// base around indels, as 'matches' mode does, would let a wedge composite.
float4 shadeFill(float4 color, float hoverLevel, float coverage, float kind,
                 Uniforms u) {
  float3 rgb = color.rgb;
  // Markers carry their own fixed alpha (0.25) and ignore colorBy, global
  // display alpha, and hover — matching the legacy fixed context lines.
  if (isMarkerKind(kind)) {
    return float4(rgb, color.a * coverage);
  }
  float shade = fillShade(color.a, u.alpha, hoverLevel >= 1.0);
  float darken = hoverDarken(hoverLevel >= 2.0);
  if (isCigarKind(kind)) {
    // Pre-blend with the ground so the indel fades against it regardless of
    // what the base block drew, at the same alpha the BASE branch would have
    // used. Darkening applies inside the blend — darken first, then blend — so
    // the hovered color matches what the pre-shader renderer produced.
    //
    // This is what makes the band's clear load-bearing rather than cosmetic:
    // the branch below composites at `shade` against whatever is there, this
    // one bakes the same blend in and writes opaque, and the two agree only
    // when "whatever is there" is `u.ground`. Both backends guarantee it — see
    // LinearSyntenyDisplay/syntenyGroundClear.
    rgb = rgb * darken * shade + u.ground * (1.0 - shade);
    return float4(rgb, coverage);
  }
  return float4(rgb * darken, shade * coverage);
}

// Clicked-feature outline: a 1 CSS px line, i.e. half-max STROKE_HALF_PX either
// side of the edge. STROKE_PERP_PX is the room the geometry leaves for it on top
// of the ramp's own aaHalfPx pad — see the geometry functions' extraPerpPx.
static const float STROKE_HALF_PX = 0.5;
public static const float STROKE_PERP_PX = 1.0;
// Exported so the Canvas2D twin strokes its clicked outline at the same weight
// off the same number. Both now take the color from `u.ink` / getContrastText,
// so only the alpha was left to drift.
public static const float STROKE_ALPHA = 0.4;

// Extra horizontal vertex pad (px) covering perpCoverage's `expand` term, which
// pushes both edges outward by up to 0.5 PERPENDICULAR px — i.e. up to
// perpFactor·0.5 horizontal px — to hold a sub-pixel-thin ribbon at a locatable
// 1px. Both fill passes used to pad only for the AA ramp, so on a steep thin
// ribbon the geometry cropped that very band: measured 8.4px of lost coverage in
// straight mode and 90px in curve mode on a 3000px-run / 20px-tall ribbon. The
// visible result was that the 1px floor silently didn't hold at steep slopes —
// exactly the whole-genome case it exists for — and the sides came out
// hard-cut instead of antialiased.
//
// Bounded by the MINIMUM horizontal width over `[s0, s1]`, the X-blend range the
// calling quad's own fragments span (see ribbonWidths, which is where the "only
// the two ends matter" argument lives), so a ribbon wider than perpFactor px
// gets no extra pad at all and the per-segment saving in syntenyFillCurve is
// untouched.
// SYNC: mirrored by `padExtra` in syntenyFillPad.test.ts.
public float thinRibbonPad(float perpFactor, float4 c, float s0, float s1) {
  float2 w = ribbonWidths(c, s0, s1);
  float wMin = w.x * w.y < 0.0 ? 0.0 : min(abs(w.x), abs(w.y));
  return max(perpFactor * 0.5 - 0.5 * wMin, 0.0);
}

// Float32 headroom on both pads below, and nothing else.
//
// It was 1.0, described as a fourth term for "AA fade at the boundary" — which
// term (1) already covers: the ramp is aaHalfPx PERPENDICULAR px, and
// perpFactor·aaHalfPx is exactly that projected onto x.
// `syntenyFillPad.test.ts` measures the two pads against the coverage footprint
// at every row of every shape it sweeps and the worst case comes out at exactly
// -slack, i.e. the whole pixel went unused in all of them. On the thin
// near-vertical ribbons a whole-genome view is mostly made of, 1px on each side
// of a ~2px-wide quad was most of what the rasterizer walked: dropping it to
// float slop cuts their rasterized area to 83.7% with the footprint still fully
// contained. The vertex pad and the fragment's edges are computed from the
// same float32 corners, so the two only disagree by arithmetic rounding, which
// at |x| ~ 4000px is ~1e-4.
static const float PAD_SLACK_PX = 0.25;

// The two ribbon edges at X-blend `s`, ordered left/right — they swap on a
// crossed "bowtie" ribbon, which is why the geometry sorts them here rather than
// assuming an order. Straight mode passes s=t, curve mode s=sBlend(t).
public float2 edgeSpan(float4 c, float s) {
  float2 e = ribbonEdges(c, s);
  return float2(min(e.x, e.y), max(e.x, e.y));
}

// Everything the two fill passes share. They differ only in geometry — one quad
// vs 8 tessellated bezier segments — so the varyings, the vertex prologue, and
// the whole fragment live here and each pass is left holding just its own
// polygon. Mirrors the rowRect module's split (render-core).
public struct FillVsOut {
  public float4 position : SV_Position;
  public nointerpolation float4 color : COLOR0;
  public nointerpolation float hoverLevel : COLOR1;
  // Per-instance corner positions in CSS-pixel screen X, exactly as
  // computeCorners produces them: (x, y) belong to the top view, (z, w) to the
  // bottom — i.e. x1..x4 in order.
  public nointerpolation float4 corners : COLOR2;
  // Local position within the instance: localPos.x = screen X (CSS px),
  // localPos.y = vertical offset from yTop in CSS px (≈[0, height], extended
  // ~1px at the ends for the AA fade).
  public float2 localPos : COLOR3;
  // The raw KIND tag, so the fragment calls isCigarKind/isMarkerKind instead of
  // each pass re-spelling them as separate float flags.
  public nointerpolation float kind : COLOR4;
};

// Vertex prologue: fills everything independent of the pass's geometry and
// returns false when the instance is culled, with `o` already zeroed to a
// degenerate vertex. `c` is the projected corner set the caller builds its
// polygon from.
public bool fillVsBegin(Instance inst, Uniforms u, out FillVsOut o,
                        out float4 c) {
  o.position = float4(0.0);
  o.color = unpackRGBA(inst.color);
  o.hoverLevel = hoverLevel(
    inst.featureId, u.hoveredFeatureId,
    inst.bp1, inst.bp2, inst.bp3, inst.bp4,
    u.hoveredStretch.x, u.hoveredStretch.y,
    u.hoveredStretch.z, u.hoveredStretch.w);
  o.corners = float4(0.0);
  o.localPos = float2(0.0);
  o.kind = inst.kind;
  c = computeCorners(inst, u);
  if (isCulled(c, computeCullCorners(inst, u), inst.kind, u)
      || isInstanceInvisible(o.color.a,
                             isMarkerKind(inst.kind) ? 1.0 : u.alpha)) {
    return false;
  }
  o.corners = c;
  return true;
}

// Vertex epilogue: place the vertex at screen (vx, yTop + y) and record the
// local position the fragment measures coverage from. Setting both here is what
// makes localPos.y affine in screen y with unit slope — the property
// fillFs's constant vertical AA relies on.
public void fillVsEmit(inout FillVsOut o, float vx, float y, Uniforms u) {
  o.localPos = float2(vx, y);
  o.position = screenToClip(float2(vx, u.yTop + y), u.resolution);
}

// The entire fill fragment. `s` is the pass's X-blend at this fragment, `sd`
// its ds/dt and `dydt` its dy/dt (straight: t, 1, height; curve: sBlend(t),
// sBlendDeriv(t), height·yCurveDeriv(t)). fillEdges turns those into each
// edge's own X and foreshortening.
//
// BASE ribbons and CIGAR indel tiles run the identical analytic per-edge AA, so
// both trace the smooth bezier edges with antialiased rather than stair-stepped
// sides. The ONLY thing the kind decides here is how much of the density
// width-fade applies, which thinWidthFade answers inside perpCoverage.
public float4 fillFs(FillVsOut i, float s, float sd, float dydt, Uniforms u) {
  FillEdges e = fillEdges(i.corners, s, sd, dydt);
  float dpr = u.devicePixelRatio;
  float coverage =
    perpCoverage(i.localPos.x, e.edge0, e.edge1, e.pf0, e.pf1, i.kind,
                 u.fadeThinAlignments >= 0.5, dpr)
    * vertCoverage(i.localPos.y, u.height, dpr);
  if (coverage <= 0.0) {
    discard;
  }
  return shadeFill(i.color, i.hoverLevel, coverage, i.kind, u);
}

// Clicked-feature outline: a 1px antialiased black stroke on BOTH ribbon edges,
// measured against the SAME analytic edges fillFs clips to, from the SAME
// geometry. The outline therefore cannot drift from the shape it outlines.
//
// It used to stroke a chord approximation instead: each edge tessellated into
// 16 straight pieces, expanded along the chord normal. Straight ribbons were
// exact, but on a curve the chords sit off the analytic bezier by up to 11.7px
// (worst over a 3000-case sweep of run/height; 3.7px on a 1400px-run, 400px-tall
// track), so the hairline visibly cut the corner across the ribbon it marked.
// Reparametrising the tessellation to cluster segments where |s''| peaks only
// got that to 3.65px — the chords were the wrong primitive, not badly placed.
//
// Both edges in one pass over the ribbon geometry: no per-edge tessellation, no
// chord normals, and 48 verts/instance in curve mode instead of 192.
public float4 strokeFs(FillVsOut i, float s, float sd, float dydt, Uniforms u) {
  FillEdges e = fillEdges(i.corners, s, sd, dydt);
  // True perpendicular distance to each edge (see perpCoverage — dividing by
  // the edge's own foreshortening is what makes 1.0 mean one on-screen pixel at
  // every slope).
  float d0 = abs(i.localPos.x - e.edge0) / e.pf0;
  float d1 = abs(i.localPos.x - e.edge1) / e.pf1;
  // A stroke of fixed CSS width (half-max at STROKE_HALF_PX, so 1 CSS px wide
  // at any dpr) with a one-output-pixel ramp. The ramp reaches zero at
  // STROKE_HALF_PX + aaHalfPx, which the geometry's aaHalfPx + extraPerpPx pad
  // holds since STROKE_HALF_PX ≤ STROKE_PERP_PX.
  float dpr = u.devicePixelRatio;
  float band = max(strokeCoverage(STROKE_HALF_PX, d0, dpr),
                   strokeCoverage(STROKE_HALF_PX, d1, dpr));
  // Capped at the ribbon's top and bottom by the SAME vertical AA fillFs
  // applies, so the outline ends exactly where the fill does.
  float alpha = band * vertCoverage(i.localPos.y, u.height, dpr)
              * STROKE_ALPHA;
  if (alpha <= 0.0) {
    discard;
  }
  return float4(u.ink, alpha);
}

// Only the clicked feature's BASE silhouette is outlined — never the indel
// tiles (kind >= KIND_CIGAR_MIN) nor KIND_MARKER context ticks (interior lines,
// not part of the silhouette). A feature drawn as match tiles reaches here as
// one hull record, which `packClickedOutlineInstances` packs for its tiles.
public bool isClickedSilhouette(Instance inst, Uniforms u) {
  return u.clickedFeatureId > 0.0
    && abs(inst.featureId - u.clickedFeatureId) < 0.5
    && !isCigarKind(inst.kind)
    && !isMarkerKind(inst.kind);
}

// ---------------------------------------------------------------------------
// Ribbon geometry. Two functions, one per mode — no `isCurve` branch. Each is
// shared by that mode's fill pass and its clicked-outline pass, which draw the
// SAME polygon and differ only in the fragment; that is what guarantees the
// outline traces the fill.
//
// `extraPerpPx` widens the polygon by that many PERPENDICULAR px on each side.
// The fill passes 0 (the pad already covers coverage's own footprint); the
// outline passes STROKE_PERP_PX, because its stroke reaches STROKE_HALF_PX past
// the aaHalfPx that is all the fill pad guarantees OUTSIDE each edge.
// ---------------------------------------------------------------------------

public static const uint CURVE_SEGMENTS = 8u;

// One quad as a 4-vert triangle strip: 0=TL, 1=TR, 2=BL, 3=BR.
public void straightGeometry(inout FillVsOut o, float4 c, uint vid,
                             float extraPerpPx, Uniforms u) {
  bool isTop = vid < 2u;
  bool isRight = (vid & 1u) == 1u;

  // The quad's two rows sit one OUTPUT pixel beyond each end of the ribbon
  // (y = -rowPad and y = height + rowPad) so vertCoverage has somewhere to
  // ramp, and the blend extrapolates to match: s = -rowPad/height at the top
  // row, 1 + rowPad/height at the bottom. In straight mode x is affine in t and t is affine in screen y, so
  // those two blends put the quad's sides exactly ON the ribbon's own edge
  // lines, offset by `pad`. Containment is then a property of `pad` alone, at
  // every row, with nothing left for the endpoints to get wrong.
  //
  // Holding the rows at s=0 and s=1 while moving them in y is what this
  // replaced, and it SHEARED the quad: the sides then ran over height+2 px of y
  // while the ribbon ran over height, so at y=0 the boundary already sat
  // ΔspanL/(height+2) along the ribbon's travel — up to a full perpendicular
  // pixel, which is the whole footprint. It ate the outer AA over roughly the
  // top and bottom quarter of every slanted ribbon (and, where the 1px minimum
  // footprint was the only thing drawing it, the ribbon): measured 11.5% of a
  // sub-pixel steep ribbon's total ink and 11.7% of a 3000px-run / 20px-tall
  // one, hard-cut rather than faded. syntenyFillPad.test.ts could not see it —
  // it modelled the quad as spanning exactly [y(t0), y(t1)] — and now models the
  // rows the shader actually emits.
  float rowPad = aaPx(u.devicePixelRatio);
  float dy = rowPad / u.height;
  float sTop = -dy;
  float sBot = 1.0 + dy;
  // Ordered left/right, so a crossed ribbon still gets a forward-facing quad.
  float2 span = edgeSpan(c, isTop ? sTop : sBot);

  // Perpendicular pad (in horizontal pixels). Accommodates:
  //   (1) the AA ramp's perpendicular reach, half an OUTPUT pixel:
  //       perpFactor·aaHalfPx.
  //   (2) perpCoverage's sub-pixel `expand`, via thinRibbonPad — zero for any
  //       ribbon wider than perpFactor px.
  //   (3) the caller's extraPerpPx, projected onto x at this slope.
  //
  // Term (1) scales with the slope of the STEEPER edge, not the centerline
  // average. The average under-pads whichever edge travels further on a
  // width-changing ribbon (measured: 0.94px of the AA ramp cropped on corners
  // (100, 900, 1200, 1180) at h=100, 4.5px on a crossed steep one), which is
  // the same reasoning that put maxEdgeDx in the curve pad below.
  //
  // CIGAR indel tiles use the same padded polygon as BASE — they share the
  // analytic edge + ramped AA path (fillFs), so their perpendicular
  // edges antialiase against the base block instead of stair-stepping.
  float2 d = ribbonEdgeDeltas(c);
  float slope = max(abs(d.x), abs(d.y)) / u.height;
  float perpFactor = sqrt(1.0 + slope * slope);
  float pad = perpFactor * (aaHalfPx(u.devicePixelRatio) + extraPerpPx)
            + thinRibbonPad(perpFactor, c, sTop, sBot) + PAD_SLACK_PX;

  fillVsEmit(o,
             isRight ? span.y + pad : span.x - pad,
             isTop ? -rowPad : u.height + rowPad,
             u);
}

// CURVE_SEGMENTS trapezoids (6 verts each) hugging the local bezier strip. The
// fragment clips to the true bezier analytically, so the visible edge is the
// smooth curve regardless of the segment count — 8 is plenty. (An earlier
// attempt drew indel tiles from the raw chord geometry to get MSAA seam-tiling,
// but the chords visibly faceted slanted ribbons, so indels went back on the
// analytic curve.) Halving to 4 makes the bulge term dominate the pad; doubling
// to 16 gives diminishing returns.
public void curveGeometry(inout FillVsOut o, float4 c, uint vid,
                          float extraPerpPx, Uniforms u) {
  uint seg = vid / 6u;
  uint vertInSeg = vid % 6u;
  bool isTop = (vertInSeg == 0u || vertInSeg == 1u || vertInSeg == 4u);
  bool isRight = (vertInSeg == 1u || vertInSeg == 4u || vertInSeg == 5u);

  float invN = 1.0 / float(CURVE_SEGMENTS);
  float t0 = float(seg) * invN;
  float t1 = float(seg + 1u) * invN;
  float t = isTop ? t0 : t1;

  float s0 = sBlend(t0);
  float s1 = sBlend(t1);
  float2 span = edgeSpan(c, isTop ? s0 : s1);
  float y = u.height * yCurve(t);

  // The straight pass extrapolates its rows' blend to match their AA offset;
  // this one does not, and does not need to. The x-curve is momentarily
  // vertical at t=0 and t=1, so the first and last segment's rows barely move in
  // x — the shear that costs straight mode a perpendicular pixel is under
  // 0.26·Δ/h here against a pad of 0.28·Δ/h before the bulge term. Both are
  // per output pixel: the row offset and term (1) scale by 1/dpr together. Undoing it
  // would mean inverting yCurve per vertex, i.e. a Newton solve on all 48.
  //
  // Perpendicular pad (in horizontal pixels). Accommodates:
  //   (1) the AA ramp's perpendicular reach, half an OUTPUT pixel:
  //       perpFactor·aaHalfPx, at THIS segment's steepest slope.
  //   (2) perpCoverage's sub-pixel `expand`, via thinRibbonPad — zero for any
  //       ribbon wider than perpFactor px, so it costs the common case nothing.
  //   (3) the caller's extraPerpPx, projected onto x at this segment's slope.
  //   (4) bezier bulge within the segment: max|s''|·dt²/8 in s-units, scaled
  //       by max edge Δ.
  //
  // Term (1) is per-segment. It used to use the ribbon-wide maximum, which
  // over-pads every segment but the middle one: local dx/dy peaks at 2× the
  // chord slope only near t=0.5, and falls to 0 at the ends where the x-curve
  // is momentarily vertical. Bounding it per segment is exact (the ratio below
  // is unimodal, so its max over the segment is a single evaluation) and cuts
  // the rasterized-then-discarded area of a thin steep ribbon by a measured
  // 10-17% (`syntenyFillPad.test.ts` computes both).
  //
  // Term (4) is deliberately still the ribbon-wide bound. Do NOT try to make it
  // per-segment via |s''(t)| = |6-12t| (which is 0 at t=0.5, so it looks like
  // free savings): that bounds the curve's deviation from its chord in *t*, but
  // this quad interpolates x linearly in *screen y*, and y(t) is itself
  // nonlinear, so the y-reparameterization adds deviation the t-chord bound
  // misses. It under-pads for real — corners (0, 300, 1400, 1500) at h=400
  // clip the analytic edge by 0.27px. The test pins that counterexample.
  //
  // CIGAR indel tiles use the same pad as BASE — they clip to the smooth
  // analytic curve in the fragment, not to this trapezoid geometry.
  //
  // The pad protects the EDGES, so it scales with the larger edge Δ, not the
  // centerline's (they differ on a width-changing ribbon, where the centerline
  // average under-pads the wider edge).
  float2 d = ribbonEdgeDeltas(c);
  float maxEdgeDx = max(abs(d.x), abs(d.y));
  // dx/dy = (Δ/h)·sBlendDeriv(t)/yCurveDeriv(t). That ratio is unimodal with
  // its peak of 2.0 at t=0.5, so its maximum over the segment is at whichever
  // in-range t sits closest to 0.5.
  float tPeak = clamp(0.5, t0, t1);
  float segSlope = maxEdgeDx / u.height * sBlendDeriv(tPeak)
                 / yCurveDeriv(tPeak);
  float perpFactor = sqrt(1.0 + segSlope * segSlope);
  float bulgeX = maxEdgeDx * invN * invN * 0.75;
  float pad = perpFactor * (aaHalfPx(u.devicePixelRatio) + extraPerpPx)
            + thinRibbonPad(perpFactor, c, s0, s1) + bulgeX + PAD_SLACK_PX;

  // AA y-pad only at the first segment's top and last segment's bottom; the
  // shared boundaries between adjacent segments must match exactly.
  float rowPad = aaPx(u.devicePixelRatio);
  if (seg == 0u && isTop) { y -= rowPad; }
  if (seg == CURVE_SEGMENTS - 1u && !isTop) { y += rowPad; }

  fillVsEmit(o, isRight ? span.y + pad : span.x - pad, y, u);
}

// Recover the bezier parameter t from a fragment's vertical position. 2 Newton
// iterations on the strictly-monotonic y(t) = h·(t³ − 1.5t² + 1.5t) converge to
// sub-pixel accuracy from t₀ = yFrac (f' ≥ 0.75 on [0,1]). Measured: 1 iteration
// leaves 5.8px of x error on a 3000px-run ribbon, 2 leaves 0.01px, 3 gains
// nothing. Do NOT replace this with a t varying interpolated between the
// segment's t0/t1 — t is nonlinear in screen y, and at 8 segments that is 17px
// out. (`s = 3t − 2·yFrac` is an exact identity here, but feeding it the
// approximate t triples the residual, where sBlend(t) only multiplies it by
// sBlendDeriv ≤ 1.5.)
public float curveParamAtY(float yLocal, Uniforms u) {
  float yFrac = clamp(yLocal / u.height, 0.0, 1.0);
  float t = yFrac;
  for (int i = 0; i < 2; i++) {
    t = t - (yCurve(t) - yFrac) / yCurveDeriv(t);
  }
  return clamp(t, 0.0, 1.0);
}

// Coverage at the ribbon's top and bottom cuts: one output pixel of AA at each.
// Both vertex shaders set localPos.y = screenY - u.yTop exactly, so localPos.y
// is affine in screen y with unit slope — the ramp is one output pixel wide by
// construction, no derivative to take.
//
// A band written as the difference of two ramps is exactly the area it covers at
// every height with the LINEAR ramp, and only there: the cubic this used to call
// paints a half-pixel-tall ribbon at 0.688 where 0.500 is the coverage, so a
// ribbon thinner than one output pixel came out over-inked rather than faint.
//
// Shared by fillFs and strokeFs rather than spelled in both: the outline
// has to end exactly where the fill does, and two copies of the same two ramps
// is precisely the shape that drifts.
public float vertCoverage(float yLocal, float h, float dpr) {
  return slabCoverage(yLocal, yLocal - h, dpr);
}

// ---------------------------------------------------------------------------
// Corners -> edges. The one statement of which corner belongs to which ribbon
// edge, and the two quantities derived from it.
// ---------------------------------------------------------------------------

// The two ribbon edges at X-blend `s`, as (edge0, edge1) and NOT sorted — they
// swap on a crossed "bowtie" ribbon, which is what edgeSpan's min/max is for.
// Straight mode passes s=t, curve mode s=sBlend(t).
//
// Edge 0 runs x1 -> x4, edge 1 runs x2 -> x3. That pairing used to be written
// twice — here for the vertex polygon and again inside fillEdges for the
// fragment's analytic clip — and the two have to agree or the geometry crops the
// shape the fragment draws. Nothing would have caught them diverging:
// syntenyFillPad.test.ts builds its model polygon from its own copy of
// fillEdges, so it assumes the agreement instead of checking it. Stating the
// pairing once removes the question.
//
// The lerp loses x precision with a corner 1e7 px off screen, and that was
// declined as invisible: the error lives only where the edge is near
// horizontal, and the perpendicular coverage divides it by the slope. A real-GPU
// capture of a separately weighted blend against this one differed by 1/255 in
// a dozen pixels (ADR-067).
float2 ribbonEdges(float4 c, float s) {
  return float2(lerp(c.x, c.w, s), lerp(c.y, c.z, s));
}

// Each edge's total top-to-bottom travel in x: (x4-x1, x3-x2). Taken as the
// difference of the two endpoints ribbonEdges itself reports, which is exact
// (lerp at s=1 minus lerp at s=0) and keeps the pairing above the only place a
// corner is matched to an edge.
float2 ribbonEdgeDeltas(float4 c) {
  return ribbonEdges(c, 1.0) - ribbonEdges(c, 0.0);
}

// The ribbon's SIGNED horizontal width at two X-blend values, as (w(s0), w(s1)).
// Signed on purpose — opposite signs mean the edges cross, so the width passes
// through zero somewhere between, which is the bowtie case thinRibbonPad has to
// pad for. Width is edge1 - edge0 = lerp(x2-x1, x3-x4, s), affine in s, so these
// two ends bound it everywhere between and no interior sample is needed.
//
// The blends are the CALLER'S, not 0 and 1, because a quad has to be padded for
// the widths its own fragments see and no others. Straight mode's rows sit an AA
// pixel beyond each end (s slightly outside [0,1]); a curve segment sees only
// its own slice. Reading the whole ribbon for both under-padded the first and
// over-padded the second.
float2 ribbonWidths(float4 c, float s0, float s1) {
  float2 a = ribbonEdges(c, s0);
  float2 b = ribbonEdges(c, s1);
  return float2(a.y - a.x, b.y - b.x);
}

// The floor below which an instance draws nothing, generated for synteny-core's
// `isInstanceInvisible` to be pinned against (syntenyShaderParity.test.ts).
// The vertex prologue culls under it too, so an indel can write opaque without a
// hidden ribbon's wedge painting ground, and a faded-out ribbon draws no
// clicked outline.
public bool isInstanceInvisible(float colorAlpha, float displayAlpha) {
  return colorAlpha * 255.0 * displayAlpha < 3.0;
}

// 0 for an instance of another feature, 1 for the hovered feature, 2 for the
// part the pointer is on, the instances inside the hovered stretch. The feature
// takes the alpha boost and the pointed-at part adds the darkening, so sweeping
// along a ribbon never loses which feature it is.
public float hoverLevel(float featureId, float hoveredFeatureId, float bp1,
                        float bp2, float bp3, float bp4, float lo1, float hi1,
                        float lo2, float hi2) {
  bool isFeature = hoveredFeatureId > 0.0
    && abs(featureId - hoveredFeatureId) < 0.5;
  bool isInside = min(bp1, bp2) >= lo1 && max(bp1, bp2) <= hi1
    && min(bp3, bp4) >= lo2 && max(bp3, bp4) <= hi2;
  return !isFeature ? 0.0 : isInside ? 2.0 : 1.0;
}

// The feature-base corners `isCulled` tests per edge, projected as
// computeCorners projects the instance's own.
public float4 computeCullCorners(Instance inst, Uniforms u) {
  return float4(inst.cullBp1 * u.bpPerPxInv0 + u.panPx0,
                inst.cullBp2 * u.bpPerPxInv0 + u.panPx0,
                inst.cullBp3 * u.bpPerPxInv1 + u.panPx1,
                inst.cullBp4 * u.bpPerPxInv1 + u.panPx1);
}
