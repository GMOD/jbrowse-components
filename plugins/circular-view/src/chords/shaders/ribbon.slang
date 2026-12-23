// The ribbon: one alignment across the circle, from its span on one genome to
// its mate's span on the other, the dotplot's segment under the polar stage.
// `x1`..`x2` is the span, `y1`..`y2` the mate's, each in genomic order on the
// unrolled axis, and `strand` says which ends pair: a forward alignment joins
// start to start, so its two curves do not cross, and a reverse one twists.
//
// One instance is a triangle strip: a cap over the span's arc, the band between
// the two curves, and a cap over the mate's arc, joined by repeated vertices.
// The band's vertices pair the curves at one parameter and grow a device half
// pixel outward across the band, and each fragment measures its distance from
// both curves across it, so a ribbon thinner than a pixel draws as the fraction
// it covers. A twisted ribbon's curves cross, and its band narrows to its neck
// there, each curve walking evenly to the crossing and changing sides past it,
// so the band does not fold over itself and blend twice. A cap fans from the two
// corners of the band's end rung, so the two share that edge and no vertex lies
// along it. The band can still reach over a cap, and blends twice there: past
// about 160 degrees of end a curve can bow under the end's chord (ADR-177). A
// cap's polygon circumscribes the arc and the rim's coverage is measured radially,
// which also trims whatever of the band reaches past the rim.
//
// Two ends that overlap, as a self-alignment's do, leave no band between two caps.
// The strip is then a fan over the rim they cover, and each fragment works out
// whether the ribbon's outline fills it.
//! targets: wgsl, glsl
//! topology: triangle-strip
//! blend: premultiplied
//! coverage: analytic
//! js-skip: pinchedParam — where the strip's vertices go along the curves, and the painter traces the curves themselves

import antialias;
import colorPack;
import hpmath;
import chordStage;

public static const uint RIBBON_BAND_SEGMENTS = 32u;
public static const uint RIBBON_CAP_SEGMENTS = 8u;
static const uint CAP_VERTS = (RIBBON_CAP_SEGMENTS + 1u) * 2u;
static const uint BAND_VERTS = (RIBBON_BAND_SEGMENTS + 1u) * 2u;
// the band starts after the first cap and its two join vertices, the second
// cap after the band and two more
static const uint BAND_FIRST = CAP_VERTS + 2u;
static const uint CAP2_FIRST = BAND_FIRST + BAND_VERTS + 2u;
public static const uint VERTS_PER_INSTANCE = CAP2_FIRST + CAP_VERTS;
// what a cap reports as its band, so the band's coverage is 1 across it
static const float NO_BAND_PX = 1.0e6;
// what a ribbon whose ends overlap reports as its band: its fragments take the
// coverage of its outlines instead
static const float OVERLAP_BAND_PX = -1.0;
static const uint FAN_SEGMENTS = VERTS_PER_INSTANCE / 2u - 1u;
// a little under half the circle: both curves turn inside the rim two ends cover
// while that rim, and the ends' own turns together, stay under half
static const float MAX_FAN_RADIANS = 3.1;
// how near two ends' caps come before the curves bow into each other's
static const float TOUCHING_DEVICE_PX = 12.0;
// a neck thinner than this inks nothing an eye could find
static const float MIN_NECK_PX = 1.0 / 64.0;
static const float PI = 3.141592653589793;
static const float TWO_PI = 2.0 * PI;

struct RibbonInstance {
  float x1      : ATTR0;
  float x2      : ATTR1;
  float y1      : ATTR2;
  float y2      : ATTR3;
  uint  xGaps  : ATTR4;
  uint  yGaps  : ATTR5;
  float strand  : ATTR6;
  uint  color   : ATTR7;
};

[[vk::binding(1, 0)]] ConstantBuffer<ChordStageUniforms> u;

struct VsOut {
  float4 position   : SV_Position;
  float4 color      : COLOR0;
  // CSS px from the circle's centre, for the rim
  float2 fromCenter : TEXCOORD0;
  // CSS px across the band from the first curve, and the band's width there
  float  across     : TEXCOORD1;
  float  bandPx     : TEXCOORD2;
  // the thin fade and the focus, one value per instance
  float  fade       : TEXCOORD3;
  // the four angles the boundary visits, for a ribbon whose ends overlap
  nointerpolation float4 ends : TEXCOORD4;
};

// Each end's two angles on the stage, before the floor widens them.
float4 footAngles(RibbonInstance inst) {
  return float4(
      footRadians(inst.x1, float(inst.xGaps), u.radiansPerBp, u.gapRadians),
      footRadians(inst.x2, float(inst.xGaps), u.radiansPerBp, u.gapRadians),
      footRadians(inst.y1, float(inst.yGaps), u.radiansPerBp, u.gapRadians),
      footRadians(inst.y2, float(inst.yGaps), u.radiansPerBp, u.gapRadians));
}

// The four angles the boundary visits: along the span, across to the mate,
// along the mate's span, and back.
float4 ribbonAngles(RibbonInstance inst, float4 feet) {
  float2 a = widenedSpan(feet.x, feet.y, u.radiusPx);
  float2 m = widenedSpan(feet.z, feet.w, u.radiusPx);
  float4 angles = inst.strand < 0.0 ? float4(a.x, a.y, m.x, m.y)
                                    : float4(a.x, a.y, m.y, m.x);
  return angles + u.offsetRadians;
}

// The rung across one end, grown along the end's chord by the ramp's reach:
// `first` where the band's first curve meets the rim, `second` where its second
// does.
struct EndRung {
  float2 first;
  float2 second;
  float widthPx;
};

EndRung endRung(float firstAngle, float secondAngle) {
  float2 l = polarPoint(u.radiusPx, firstAngle);
  float2 q = polarPoint(u.radiusPx, secondAngle);
  EndRung r;
  r.widthPx = length(q - l);
  float2 grow = (q - l) / max(r.widthPx, 1.0e-6) * aaHalfPx(u.devicePixelRatio);
  r.first = l - grow;
  r.second = q + grow;
  return r;
}

// One cap vertex: the nearer of its rung's corners, or a point out past the arc
// by the ramp's reach.
float2 capVertex(EndRung rung, float firstAngle, float secondAngle, uint i) {
  uint k = i / 2u;
  if ((i & 1u) == 0u) {
    return k * 2u < RIBBON_CAP_SEGMENTS ? rung.first : rung.second;
  }
  float turn = secondAngle - firstAngle;
  float t = float(k) / float(RIBBON_CAP_SEGMENTS);
  float reach = (u.radiusPx + aaHalfPx(u.devicePixelRatio)) /
                cos(abs(turn) / float(RIBBON_CAP_SEGMENTS) * 0.5);
  return polarPoint(reach, firstAngle + turn * t);
}

// The band's two bounding curves: the first leaves the span's end for the
// mate, the second, walked backwards, leaves the span's start for the mate's
// other end. The second turns as the reverse of the first's `outTurn` does.
struct RibbonCurves {
  float2 p0;
  float2 c0;
  float2 p1;
  float2 q0;
  float2 c1;
  float2 q1;
};

RibbonCurves ribbonCurves(float a1, float a2, float m1, float m2, float outTurn) {
  float r = u.radiusPx;
  float br = u.bezierRadiusPx;
  RibbonCurves c;
  c.p0 = polarPoint(r, a2);
  c.c0 = turnControlPoint(a2, outTurn, r, br);
  c.p1 = polarPoint(r, m1);
  c.q0 = polarPoint(r, m2);
  c.c1 = turnControlPoint(m2, turnNearest(-outTurn, m2, a1), r, br);
  c.q1 = polarPoint(r, a1);
  return c;
}

float2 firstCurve(RibbonCurves c, float t) {
  return quadBezier(c.p0, c.c0, c.p1, t);
}

float2 secondCurve(RibbonCurves c, float t) {
  return quadBezier(c.q0, c.c1, c.q1, 1.0 - t);
}

// The band's normal where it pairs the first curve at `tl` with the second at
// `tq`, across the two tangents averaged: the pairing slides along the curves
// where their speeds differ, so the pair itself is no measure of the width.
float2 bandNormal(RibbonCurves c, float tl, float tq) {
  float2 dl = quadBezierTangent(c.p0, c.c0, c.p1, tl);
  float2 dq = -quadBezierTangent(c.q0, c.c1, c.q1, 1.0 - tq);
  float2 ul = dl / max(length(dl), 1.0e-6);
  float2 sum = ul + dq / max(length(dq), 1.0e-6);
  float2 along = length(sum) > 1.0e-3 ? sum / length(sum) : ul;
  return float2(-along.y, along.x);
}

// One rung of the band, left to right.
struct BandRung {
  float2 left;
  float2 right;
  float2 dir;
  float  widthPx;
};

BandRung bandRung(RibbonCurves c, float tl, float tq) {
  BandRung r;
  r.left = firstCurve(c, tl);
  r.right = secondCurve(c, tq);
  r.dir = bandNormal(c, tl, tq);
  r.widthPx = dot(r.right - r.left, r.dir);
  if (r.widthPx < 0.0) {
    r.dir = -r.dir;
    r.widthPx = -r.widthPx;
  }
  return r;
}

// A twisted ribbon's neck, as the four angles of an untwisted one.
float4 neckAngles(float4 ends) {
  float own = 0.5 * (ends.x + ends.y);
  float mate = 0.5 * (ends.z + ends.w);
  float half = neckHalfRadians(ends.y - ends.x, ends.w - ends.z, u.radiusPx) *
               (ends.y < ends.x ? -1.0 : 1.0);
  return float4(own - half, own + half, mate - half, mate + half);
}

// The neck's two curves, turning the way the ribbon's own `outTurn` does.
RibbonCurves neckCurves(float4 ends, float outTurn) {
  float4 n = neckAngles(ends);
  return ribbonCurves(n.x, n.y, n.z, n.w, turnNearest(outTurn, n.y, n.z));
}

float bandWidthAt(RibbonCurves c, float t) {
  return dot(secondCurve(c, t) - firstCurve(c, t), bandNormal(c, t, t));
}

float perpDot(float2 a, float2 b) {
  return a.x * b.y - a.y * b.x;
}

// Newton's method on the two curves from `at`, each one's parameter.
float2 refineCrossing(RibbonCurves c, float2 at, int steps) {
  for (int k = 0; k < steps; k++) {
    float2 f = firstCurve(c, at.x) - secondCurve(c, at.y);
    float2 dl = quadBezierTangent(c.p0, c.c0, c.p1, at.x);
    float2 dq = quadBezierTangent(c.q0, c.c1, c.q1, 1.0 - at.y);
    float det = perpDot(dl, dq);
    if (abs(det) > 1.0e-6) {
      at = clamp(at + float2(perpDot(dq, f), perpDot(f, dl)) / det,
                 float2(0.0), float2(1.0));
    }
  }
  return at;
}

bool curvesMeet(RibbonCurves c, float2 at) {
  return length(firstCurve(c, at.x) - secondCurve(c, at.y)) < 0.25;
}

// Where a twisted ribbon's two curves cross, as each one's parameter there.
// The curves' chords cross exactly when the ribbon's ends interleave on the
// circle, and Newton's method starts where the chords do. Curves within a
// pixel of each other for a stretch can leave that start unconverged, so a
// bisection on the band's signed width starts it again, and a crossing
// neither finds within a quarter pixel leaves the band as it was.
bool curvesCross(RibbonCurves c, out float2 at) {
  at = float2(0.0);
  float2 d1 = c.p1 - c.p0;
  float2 d2 = c.q0 - c.q1;
  float den = perpDot(d1, d2);
  if (abs(den) < 1.0e-6) {
    return false;
  }
  float2 w = c.q1 - c.p0;
  float2 chords = float2(perpDot(w, d2), perpDot(w, d1)) / den;
  if (any(chords < float2(0.0)) || any(chords > float2(1.0))) {
    return false;
  }
  at = refineCrossing(c, chords, 3);
  if (curvesMeet(c, at)) {
    return true;
  }
  bool startNegative = bandWidthAt(c, 0.0) < 0.0;
  float lo = 0.0;
  float hi = 1.0;
  for (int k = 0; k < 8; k++) {
    float mid = 0.5 * (lo + hi);
    if ((bandWidthAt(c, mid) < 0.0) == startNegative) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  at = refineCrossing(c, float2(0.5 * (lo + hi)), 4);
  return curvesMeet(c, at);
}

// A twisted band's parameter on one curve at `s` of the way along the strip,
// so that both curves reach their crossing `crossAt` at the strip's `pinchAt`
// and each walks evenly either side of it.
float pinchedParam(float s, float pinchAt, float crossAt) {
  return s <= pinchAt ? crossAt * s / pinchAt
                      : crossAt + (1.0 - crossAt) * (s - pinchAt) / (1.0 - pinchAt);
}

// The stretch of rim a ribbon's two ends cover together, as where it starts and
// how far it runs; no run where more than TOUCHING_DEVICE_PX parts them.
float2 overlapSpan(float4 ends) {
  float ownStart = min(ends.x, ends.y);
  float ownSpan = abs(ends.y - ends.x);
  float mateSpan = abs(ends.w - ends.z);
  float ahead = min(ends.z, ends.w) - ownStart;
  ahead -= TWO_PI * floor(ahead / TWO_PI);
  float touching = TOUCHING_DEVICE_PX * aaPx(u.devicePixelRatio) / u.radiusPx;
  bool mateStartsInOwn = ahead <= ownSpan + touching;
  bool ownStartsInMate = ahead + mateSpan >= TWO_PI - touching;
  if (!mateStartsInOwn && !ownStartsInMate) {
    return float2(0.0);
  }
  float start = ownStartsInMate ? ahead - TWO_PI : 0.0;
  float end = max(ownSpan, (mateStartsInOwn ? ahead : start) + mateSpan);
  return float2(ownStart + start, end - start);
}

// One vertex of the fan that holds a ribbon with overlapping ends: from the
// deeper of the control point and the chord of the widest curve the ends could
// have, a little further in, out past the rim they cover, or the whole disc from
// its centre. `turned` is the two ends' turns together.
float2 fanVertex(float2 span, float turned, uint i) {
  float r = u.radiusPx;
  float pad = aaHalfPx(u.devicePixelRatio);
  bool whole = max(span.y, abs(turned)) > MAX_FAN_RADIANS;
  if ((i & 1u) == 1u) {
    float half = span.y * 0.5;
    float depth = max((r - u.bezierRadiusPx) * sin(half), r * (1.0 - cos(half)));
    return whole ? float2(0.0)
                 : polarPoint(r - depth - 2.0 * pad, span.x + half);
  }
  uint k = i / 2u;
  float slack = whole ? 0.0 : 2.0 * pad / r;
  float turn = whole ? TWO_PI : span.y + 2.0 * slack;
  // the disc's last vertex is its first
  float t = whole && k == FAN_SEGMENTS ? 0.0 : float(k) / float(FAN_SEGMENTS);
  return polarPoint((r + pad) / cos(turn / float(FAN_SEGMENTS) * 0.5),
                    span.x - slack + turn * t);
}

// How much of the pixel at `p` lies in the lens between the curve that leaves
// `from` for `turn` and the rim it turns over. About its own bisector the curve
// is a parabola: `drop` and `bow` are how far below the rim's top its ends and
// its control point sit, and `half` how far to either side its ends are.
float lensCoverage(float2 p, float from, float turn) {
  float r = u.radiusPx;
  float angle = abs(turn) * 0.5;
  float2 up = polarPoint(1.0, from + turn * 0.5);
  float half = max(r * sin(angle), 1.0e-4);
  float drop = 2.0 * r * sin(angle * 0.5) * sin(angle * 0.5);
  float bow = (r - u.bezierRadiusPx) * sin(angle);
  float across = perpDot(up, p);
  float x = across / half;
  float curve = 0.5 * (drop + bow + (drop - bow) * x * x);
  float slope = (drop - bow) * x / half;
  float inside = edgeCoverage(
      (curve - r + dot(up, p)) / sqrt(1.0 + slope * slope), u.devicePixelRatio);
  // under half the circle the lens is no wider than its curve; past it the lens
  // holds all that lies over the curve's middle, which a curve folded onto its
  // bisector would cut in two
  return angle < PI * 0.5
             ? min(inside, slabCoverage(across + half, across - half, u.devicePixelRatio))
             : max(inside, edgeCoverage(0.5 * (drop + bow) - r + dot(up, p),
                                        u.devicePixelRatio));
}

// How much of the pixel at `p` an outline fills by the nonzero rule. The outline
// winds round every point `rounds` times, and once more or less round a point in
// each curve's lens, against the way the curve turns. Within a pixel the two
// lenses are taken as cut by parallel edges, on one side or facing each other.
float outlineCoverage(float2 p, float4 ends, float outTurn) {
  float backTurn = turnNearest(-outTurn, ends.w, ends.x);
  float rounds = round((ends.y - ends.x + outTurn + ends.w - ends.z + backTurn) / TWO_PI);
  float outWinds = -sign(outTurn);
  float backWinds = -sign(backTurn);
  float outLens = lensCoverage(p, ends.y, outTurn);
  float backLens = lensCoverage(p, ends.w, backTurn);
  bool sameSide = cos(ends.y + outTurn * 0.5 - ends.w - backTurn * 0.5) > 0.0;
  float both = sameSide ? min(outLens, backLens) : max(outLens + backLens - 1.0, 0.0);
  return (rounds + outWinds + backWinds != 0.0 ? both : 0.0) +
         (rounds + outWinds != 0.0 ? outLens - both : 0.0) +
         (rounds + backWinds != 0.0 ? backLens - both : 0.0) +
         (rounds != 0.0 ? 1.0 - outLens - backLens + both : 0.0);
}

// A ribbon with overlapping ends, as the painter traces it: its band, and a
// twisted one's neck.
float overlapCoverage(float2 p, float4 ends) {
  float outTurn = chordTurn(ends.y, ends.z);
  float ownTurn = ends.y - ends.x;
  float mateTurn = ends.w - ends.z;
  float ink = outlineCoverage(p, ends, outTurn);
  float neckPx = 2.0 * neckHalfRadians(ownTurn, mateTurn, u.radiusPx) * u.radiusPx;
  if ((ownTurn < 0.0) != (mateTurn < 0.0) && neckPx > MIN_NECK_PX) {
    float4 neck = neckAngles(ends);
    ink = max(ink, outlineCoverage(p, neck, turnNearest(outTurn, neck.y, neck.z)));
  }
  return ink;
}

VsOut place(float2 p, float across, float bandPx, uint color, float fade) {
  VsOut o;
  o.ends = float4(0.0);
  float2 css = float2(u.centerX, u.centerY) + p;
  o.position = screenToClip(css, float2(u.canvasWidth, u.canvasHeight));
  o.color = unpackRGBA(color);
  o.fromCenter = p;
  o.across = across;
  o.bandPx = bandPx;
  o.fade = fade;
  return o;
}

[shader("vertex")]
VsOut vs_main(RibbonInstance inst, uint vid : SV_VertexID) {
  float4 feet = footAngles(inst);
  float fade = ribbonThinFade(abs(feet.y - feet.x) * u.radiusPx,
                              abs(feet.w - feet.z) * u.radiusPx,
                              MIN_RIBBON_END_PX, u.thinFadeFloor) *
               focusAlpha(float(inst.xGaps), float(inst.yGaps), u.focusGaps);
  float4 g = ribbonAngles(inst, feet);
  float2 overlap = overlapSpan(g);
  if (overlap.y > 0.0) {
    VsOut o = place(fanVertex(overlap, g.y - g.x + g.w - g.z, vid), 0.0,
                    OVERLAP_BAND_PX, inst.color, fade);
    o.ends = g;
    return o;
  }
  float a1 = g.x;
  float a2 = g.y;
  float m1 = g.z;
  float m2 = g.w;
  // each join repeats the vertex either side of it
  uint i = vid;
  if (i == CAP_VERTS) { i = CAP_VERTS - 1u; }
  if (i == BAND_FIRST - 1u) { i = BAND_FIRST; }
  if (i == CAP2_FIRST - 2u) { i = CAP2_FIRST - 3u; }
  if (i == CAP2_FIRST - 1u) { i = CAP2_FIRST; }

  EndRung own = endRung(a2, a1);
  EndRung mate = endRung(m1, m2);
  if (i < CAP_VERTS) {
    return place(capVertex(own, a2, a1, i), 0.5 * NO_BAND_PX, NO_BAND_PX,
                 inst.color, fade);
  }
  if (i >= CAP2_FIRST) {
    return place(capVertex(mate, m1, m2, i - CAP2_FIRST), 0.5 * NO_BAND_PX,
                 NO_BAND_PX, inst.color, fade);
  }
  uint b = i - BAND_FIRST;
  uint k = b / 2u;
  bool onLeft = (b & 1u) == 0u;
  float pad = aaHalfPx(u.devicePixelRatio);
  if (k == 0u) {
    return onLeft ? place(own.first, -pad, own.widthPx, inst.color, fade)
                  : place(own.second, own.widthPx + pad, own.widthPx,
                          inst.color, fade);
  }
  float outTurn = chordTurn(a2, m1);
  RibbonCurves c = ribbonCurves(a1, a2, m1, m2, outTurn);
  float2 at;
  bool twisted = curvesCross(c, at);
  if (k == RIBBON_BAND_SEGMENTS) {
    float2 corner = onLeft == twisted ? mate.second : mate.first;
    return place(corner, onLeft ? -pad : mate.widthPx + pad, mate.widthPx,
                 inst.color, fade);
  }
  float s = float(k) / float(RIBBON_BAND_SEGMENTS);
  float padL = pad;
  float padR = pad;
  BandRung rung;
  if (twisted) {
    uint pinch = clamp(uint(floor(float(RIBBON_BAND_SEGMENTS) * (at.x + at.y) * 0.5 + 0.5)),
                       1u, RIBBON_BAND_SEGMENTS - 1u);
    float sx = float(pinch) / float(RIBBON_BAND_SEGMENTS);
    float sn = pinchedParam(s, sx, 0.5 * (at.x + at.y));
    float2 x = 0.5 * (firstCurve(c, at.x) + secondCurve(c, at.y));
    rung = bandRung(neckCurves(g, outTurn), sn, sn);
    // so that a wide ribbon's lobes, which fan from the crossing, do not reach
    // over each other there
    padL = min(pad, rung.widthPx);
    padR = padL;
    if (k == pinch) {
      rung.left = x - rung.dir * rung.widthPx * 0.5;
      rung.right = x + rung.dir * rung.widthPx * 0.5;
    } else {
      BandRung lobe = bandRung(c, pinchedParam(s, sx, at.x), pinchedParam(s, sx, at.y));
      if (lobe.widthPx > rung.widthPx) {
        rung = lobe;
        // the curves change sides at the crossing
        if (k > pinch) {
          rung.left = lobe.right;
          rung.right = lobe.left;
          rung.dir = -lobe.dir;
        }
        // a rung near the crossing grows no further than the crossing, or one
        // lobe's outward half pixel reaches over the other's
        padL = min(pad, length(rung.left - x));
        padR = min(pad, length(rung.right - x));
      }
    }
  } else {
    rung = bandRung(c, s, s);
  }
  return onLeft ? place(rung.left - rung.dir * padL, -padL, rung.widthPx,
                        inst.color, fade)
                : place(rung.right + rung.dir * padR, rung.widthPx + padR,
                        rung.widthPx, inst.color, fade);
}

[shader("fragment")]
float4 fs_main(VsOut v) : SV_Target {
  float dpr = u.devicePixelRatio;
  float band = v.bandPx < 0.0 ? overlapCoverage(v.fromCenter, v.ends)
                              : slabCoverage(v.across, v.across - v.bandPx, dpr);
  float rim = edgeCoverage(u.radiusPx - length(v.fromCenter), dpr);
  float a = v.color.a * u.alpha * v.fade * band * rim;
  if (a <= 0.0) discard;
  return float4(v.color.rgb * a, a);
}
