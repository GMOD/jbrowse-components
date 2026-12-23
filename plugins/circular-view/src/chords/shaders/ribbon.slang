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
// about 160 degrees of end a curve can bow under the end's chord, and two ends on
// overlapping arcs draw both caps over the overlap (ADR-177). A cap's polygon
// circumscribes the arc and the rim's coverage is measured radially, which also
// trims whatever of the band reaches past the rim.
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

// A twisted ribbon's neck, as the two curves of an untwisted one that turns the
// way the ribbon's own `outTurn` does.
RibbonCurves neckCurves(float a1, float a2, float m1, float m2, float outTurn) {
  float own = 0.5 * (a1 + a2);
  float mate = 0.5 * (m1 + m2);
  float half = neckHalfRadians(a2 - a1, m2 - m1, u.radiusPx) *
               (a2 < a1 ? -1.0 : 1.0);
  return ribbonCurves(own - half, own + half, mate - half, mate + half,
                      turnNearest(outTurn, own + half, mate - half));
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

VsOut place(float2 p, float across, float bandPx, uint color, float fade) {
  VsOut o;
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
    rung = bandRung(neckCurves(a1, a2, m1, m2, outTurn), sn, sn);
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
  float band = slabCoverage(v.across, v.across - v.bandPx, dpr);
  float rim = edgeCoverage(u.radiusPx - length(v.fromCenter), dpr);
  float a = v.color.a * u.alpha * v.fade * band * rim;
  if (a <= 0.0) discard;
  return float4(v.color.rgb * a, a);
}
