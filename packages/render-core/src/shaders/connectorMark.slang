// The `connector` mark shape: one instance is a stroked cubic between two
// placed points, `x` on the displayed region whose payload holds the instance
// and `x2` on the region `x2Region` names, each at the centre of its own row.
// Both place through a uniform table of the view's displayed regions, so a
// pan or zoom writes the table and no buffer. The curve is the breakpoint and
// read-pair connector both views draw: its handles leave each end along the
// read's direction on screen, flipped at a split junction's leading end, and
// the pair of controls lifts into a bow over a shared row or drops by `bend`
// px into a dip, the depth a caller sizes to the room it has.
//
// The hull is a triangle strip along the part of the curve the canvas shows,
// inflated by the half stroke and one antialiasing ramp, and the fragment fades
// on its distance across, which the strip's straight sections carry exactly. An
// instance can end in an open arrowhead.
//! targets: wgsl, glsl
//! topology: triangle-strip
//! coverage: analytic
//! export-consts: CONNECTOR_CURVE_SEGMENTS, CONNECTOR_BOW, CONNECTOR_MAX_REACH_PX, CONNECTOR_APEX_RATIO, CONNECTOR_MAX_HANDLE_PX, CONNECTOR_MINUS_1, CONNECTOR_MINUS_2, CONNECTOR_LEADING_2, CONNECTOR_STRAIGHT, CONNECTOR_ARROW, CONNECTOR_RUN_FIRST, CONNECTOR_RUN_LAST
//! js-export: connectorBudgetPx, connectorHandlePx, connectorLiftPx, connectorTangent, connectorArrowFits, connectorVisibleT
//! js-skip: connectorPastT — one end's half of connectorVisibleT, which its twin carries; nothing outside it wants one end

import antialias;
import colorPack;
import hpmath;
import viewRegion;

public static const uint CONNECTOR_CURVE_SEGMENTS = 48u;
static const uint CURVE_VERTS = (CONNECTOR_CURVE_SEGMENTS + 1u) * 2u;
// Each arrowhead arm's block of the strip: the join's repeated vertex, then its
// quad with the first corner doubled, so both joins are degenerate triangles.
static const uint ARM_VERTS = 6u;
public static const uint VERTS_PER_INSTANCE = CURVE_VERTS + 2u * ARM_VERTS;

// The `bend` lane's value for a connector that bows up over its row rather
// than dipping by a set depth.
public static const float CONNECTOR_BOW = -1.0e30;
// Every shaping term stays under this fraction of the span the curve covers,
// so a handle never folds the cubic back over itself.
static const float CONNECTOR_SPAN_FACTOR = 0.3;
public static const float CONNECTOR_MAX_HANDLE_PX = 200.0;
// The handles are horizontal, so a tall vertical gap only widens the bulge;
// past this it earns no more.
static const float CONNECTOR_MAX_VERTICAL_SPAN_PX = 150.0;
// A symmetric cubic's extreme sits 3/4 of the way from its ends to its
// controls, so a dip asked to reach a depth puts the controls 4/3 past it.
public static const float CONNECTOR_APEX_RATIO = 0.75;
static const float CONNECTOR_MAX_BOW_PX = 30.0;
// The deepest a dip may reach below its ends, a ceiling on `bend`.
public static const float CONNECTOR_MAX_REACH_PX = 110.0;
// A dip reaches no deeper than a quarter of its ends' screen separation, so
// zoomed out it flattens toward a line rather than drawing a U or a spike.
// Every kind, maps-back loops and inversion hooks included, with no floor: an
// exemption for loops was tried and reverted, since a deep curve a few px wide
// reads as a misshapen spike.
static const float CONNECTOR_DIP_PER_WIDTH = 0.25;

// The `bits` lane.
public static const uint CONNECTOR_MINUS_1 = 1u;
public static const uint CONNECTOR_MINUS_2 = 2u;
public static const uint CONNECTOR_LEADING_2 = 4u;
public static const uint CONNECTOR_STRAIGHT = 8u;
public static const uint CONNECTOR_ARROW = 16u;
// An elbow: a run along the first end's row then a turn onto the second's, or
// a turn first and a run along the second end's row.
public static const uint CONNECTOR_RUN_FIRST = 32u;
public static const uint CONNECTOR_RUN_LAST = 64u;

struct ConnectorInstance {
  uint  x        : ATTR0;
  uint  x2       : ATTR1;
  uint  x2Region : ATTR2;
  uint  row      : ATTR3;
  uint  row2     : ATTR4;
  float bend     : ATTR5;
  float width    : ATTR6;
  uint  color    : ATTR7;
  uint  bits     : ATTR8;
};

struct Uniforms {
  float  canvasHeight;
  float  canvasWidth;
  float  devicePixelRatio;
  // Canvas y of row 0's centre, and the px between two rows' centres.
  float  rowOffsetPx;
  float  rowPitchPx;
  float  maxHandlePx;
  float  arrowPx;
  // How far along the view the table's window starts, for `viewRegionSlot`.
  uint   regionShift;
  uint   regionCount;
  float  zero;
  // The table entry of the region whose payload is drawing, which every
  // instance's `x` is on.
  float4 ownEntry;
  float4 regionTable[VIEW_REGION_MAX];
};
[[vk::binding(1, 0)]] ConstantBuffer<Uniforms> u;

struct VsOut {
  float4 position : SV_Position;
  float4 color    : COLOR0;
  // Signed px from the centreline.
  float  across   : COLOR1;
  nointerpolation float halfWidthPx : COLOR2;
};

// How much shaping a curve may spend: a share of the distance it covers.
public float connectorBudgetPx(float dx, float dy) {
  float h = min(abs(dy), CONNECTOR_MAX_VERTICAL_SPAN_PX);
  return sqrt(dx * dx + h * h) * CONNECTOR_SPAN_FACTOR;
}

public float connectorHandlePx(float budget, float maxHandlePx) {
  return min(maxHandlePx, budget);
}

// How far both controls rise above their ends, negative for a dip. A bow fades
// as the rows separate, since a cross-row curve already has height; a dip is
// not held to the budget, because a vertical offset cannot fold the curve, but
// to the width between its ends.
public float connectorLiftPx(float budget, float dx, float dy, float bend) {
  float widthCap = abs(dx) * CONNECTOR_DIP_PER_WIDTH;
  return bend < -1.0e29
    ? min(budget, max(0.0, CONNECTOR_MAX_BOW_PX - abs(dy)))
    : -min(min(bend, widthCap), CONNECTOR_MAX_REACH_PX) / CONNECTOR_APEX_RATIO;
}

// The screen sign of an end's handle: along the read's direction at a trailing
// end, against it at a split junction's leading end, mirrored on a reversed
// region.
public float connectorTangent(float strand, float leading, float reversed) {
  return strand * (leading != 0.0 ? -1.0 : 1.0) * (reversed != 0.0 ? -1.0 : 1.0);
}

// An arrowhead only where its ends sit two arms apart on screen: zoomed out, a
// flattened loop's arms would be wider than the loop.
public float connectorArrowFits(float dx, float arrowPx) {
  return abs(dx) >= 2.0 * arrowPx ? 1.0 : 0.0;
}

// The t past which a connector stays further than `reachPx` from one of its
// ends, `d1`, `d2` and `d3` being how far its other three points stand from
// that end toward the far one. With s = 1 - t the curve is
// 3s²t·d1 + t²(3s·d2 + t·d3) from it, and over any range of t the bracket is no
// less than at one of the range's two ends, so a quadratic bounds it from below.
// The second solve takes the bracket over the first one's answer, which a far
// end makes short. Both controls stand on the end an elbow turns at, which leaves
// t³·d3 alone.
float connectorPastT(float d1, float d2, float d3, float reachPx) {
  float quad = min(3.0 * d2, d3);
  if (quad <= 0.0) {
    return min(d1, d2) >= 0.0 && d3 > 0.0 ? min(1.0, pow(reachPx / d3, 1.0 / 3.0)) : 1.0;
  }
  float back = 3.0 * max(-d1, 0.0);
  float t = min(1.0, (back + sqrt(back * back + 4.0 * quad * reachPx)) / (2.0 * quad));
  quad = min(3.0 * d2, 3.0 * (1.0 - t) * d2 + t * d3);
  return min(1.0, (back + sqrt(back * back + 4.0 * quad * reachPx)) / (2.0 * quad));
}

// The first and last t of the stretch of the curve the canvas shows, given its
// four points' x: 0 and 1 where both ends are on it. Every segment is spent on
// that stretch, since a far end thousands of px off would leave a hook at the
// near one a single chord.
public float2 connectorVisibleT(float x0, float x1, float x2, float x3, float halfWidthPx, float canvasWidth) {
  float dir = x3 < x0 ? -1.0 : 1.0;
  // the half stroke and the widest `aaHalfPx`
  float pad = halfWidthPx + 2.0;
  float reach0 = max((dir > 0.0 ? canvasWidth - x0 : x0) + pad, 0.0);
  float reach3 = max((dir > 0.0 ? x3 : canvasWidth - x3) + pad, 0.0);
  float d3 = dir * (x3 - x0);
  return float2(
    1.0 - connectorPastT(dir * (x3 - x2), dir * (x3 - x1), d3, reach3),
    connectorPastT(dir * (x1 - x0), dir * (x2 - x0), d3, reach0));
}

struct Cubic {
  float2 p0;
  float2 p1;
  float2 p2;
  float2 p3;
};

float2 cubicAt(Cubic c, float t) {
  float s = 1.0 - t;
  return s * s * s * c.p0 + 3.0 * s * s * t * c.p1 + 3.0 * s * t * t * c.p2
    + t * t * t * c.p3;
}

float2 cubicDirection(Cubic c, float t) {
  float s = 1.0 - t;
  float2 d = 3.0 * s * s * (c.p1 - c.p0) + 6.0 * s * t * (c.p2 - c.p1)
    + 3.0 * t * t * (c.p3 - c.p2);
  float len = length(d);
  if (len > 1e-6) { return d / len; }
  float2 chord = c.p3 - c.p0;
  float chordLen = length(chord);
  return chordLen > 1e-6 ? chord / chordLen : float2(1.0, 0.0);
}

float bitSet(uint bits, uint bit) {
  return (bits & bit) != 0u ? 1.0 : 0.0;
}

Cubic placeCubic(ConnectorInstance inst, float4 entry2) {
  Cubic c;
  c.p0 = float2(viewRegionPx(inst.x, u.ownEntry, u.zero),
                u.rowOffsetPx + float(inst.row) * u.rowPitchPx);
  c.p3 = float2(viewRegionPx(inst.x2, entry2, u.zero),
                u.rowOffsetPx + float(inst.row2) * u.rowPitchPx);
  if ((inst.bits & CONNECTOR_STRAIGHT) != 0u) {
    c.p1 = c.p0;
    c.p2 = c.p3;
    return c;
  }
  if ((inst.bits & (CONNECTOR_RUN_FIRST | CONNECTOR_RUN_LAST)) != 0u) {
    c.p1 = (inst.bits & CONNECTOR_RUN_FIRST) != 0u ? float2(c.p3.x, c.p0.y)
                                                   : float2(c.p0.x, c.p3.y);
    c.p2 = c.p1;
    return c;
  }
  float2 d = c.p3 - c.p0;
  float budget = connectorBudgetPx(d.x, d.y);
  float handle = connectorHandlePx(budget, u.maxHandlePx);
  float lift = connectorLiftPx(budget, d.x, d.y, inst.bend);
  float t1 = connectorTangent(1.0 - 2.0 * bitSet(inst.bits, CONNECTOR_MINUS_1),
                              0.0, u.ownEntry.w < 0.0 ? 1.0 : 0.0);
  float t2 = connectorTangent(1.0 - 2.0 * bitSet(inst.bits, CONNECTOR_MINUS_2),
                              bitSet(inst.bits, CONNECTOR_LEADING_2),
                              entry2.w < 0.0 ? 1.0 : 0.0);
  c.p1 = float2(c.p0.x + handle * t1, c.p0.y - lift);
  c.p2 = float2(c.p3.x + handle * t2, c.p3.y - lift);
  return c;
}

struct StripVertex {
  float2 screen;
  float across;
};

StripVertex curveVertex(Cubic c, float2 visibleT, uint seg, float side, float hw) {
  float t = lerp(visibleT.x, visibleT.y, float(seg) / float(CONNECTOR_CURVE_SEGMENTS));
  float2 dir = cubicDirection(c, t);
  StripVertex v;
  v.across = side * hw;
  v.screen = cubicAt(c, t) + float2(-dir.y, dir.x) * v.across;
  return v;
}

// An open arrowhead's arm `a` at the `x2` end, pointing the way the read
// continues: from the tip back and off the row by `arrowPx`.
float2 armEnd(Cubic c, uint a, float strand2, bool reversed2) {
  float back = (reversed2 ? -strand2 : strand2) * -u.arrowPx;
  return c.p3 + float2(back, a == 0u ? -u.arrowPx : u.arrowPx);
}

StripVertex armCorner(Cubic c, uint a, uint corner, float hw, float strand2, bool reversed2) {
  float2 end = armEnd(c, a, strand2, reversed2);
  float2 axis = end - c.p3;
  float len = max(length(axis), 1e-6);
  float2 dir = axis / len;
  StripVertex v;
  v.across = (corner % 2u == 0u) ? -hw : hw;
  float at = corner >= 2u ? len : 0.0;
  v.screen = c.p3 + dir * at + float2(-dir.y, dir.x) * v.across;
  return v;
}

VsOut placedVertex(ConnectorInstance inst, uint vid, float4 entry2) {
  Cubic c = placeCubic(inst, entry2);
  float halfWidth = 0.5 * flooredStrokeWidthPx(inst.width, u.devicePixelRatio);
  float hw = halfWidth + aaHalfPx(u.devicePixelRatio);
  float2 visibleT = connectorVisibleT(c.p0.x, c.p1.x, c.p2.x, c.p3.x, halfWidth, u.canvasWidth);
  bool arrow = (inst.bits & CONNECTOR_ARROW) != 0u
    && connectorArrowFits(c.p3.x - c.p0.x, u.arrowPx) != 0.0;
  float strand2 = 1.0 - 2.0 * bitSet(inst.bits, CONNECTOR_MINUS_2);
  bool reversed2 = entry2.w < 0.0;

  StripVertex v;
  if (vid < CURVE_VERTS) {
    v = curveVertex(c, visibleT, vid / 2u, (vid % 2u == 0u) ? -1.0 : 1.0, hw);
  } else {
    uint j = vid - CURVE_VERTS;
    uint a = j / ARM_VERTS;
    uint k = j % ARM_VERTS;
    // The block starts from the vertex before it: the curve's last, or the
    // first arm's last corner.
    StripVertex start = a == 0u
      ? curveVertex(c, visibleT, CONNECTOR_CURVE_SEGMENTS, 1.0, hw)
      : (arrow ? armCorner(c, 0u, 3u, hw, strand2, reversed2)
               : curveVertex(c, visibleT, CONNECTOR_CURVE_SEGMENTS, 1.0, hw));
    if (k == 0u || !arrow) {
      v = start;
    } else {
      v = armCorner(c, a, k <= 2u ? 0u : k - 2u, hw, strand2, reversed2);
    }
  }

  VsOut o;
  o.position = float4(v.screen.x / u.canvasWidth * 2.0 - 1.0,
                      yPxToClipY(v.screen.y, u.canvasHeight), 0.0, 1.0);
  o.color = unpackRGBA(inst.color);
  o.across = v.across;
  o.halfWidthPx = halfWidth;
  return o;
}

[shader("vertex")]
VsOut vs_main(ConnectorInstance inst, uint vid : SV_VertexID) {
  VsOut o;
  o.position = float4(-2.0, -2.0, 0.0, 1.0);
  o.color = float4(0.0);
  o.across = 0.0;
  o.halfWidthPx = 0.0;
  uint far = viewRegionSlot(inst.x2Region, u.regionShift);
  if (far < u.regionCount) {
    o = placedVertex(inst, vid, u.regionTable[far]);
  }
  return o;
}

[shader("fragment")]
float4 fs_main(VsOut fragIn) : SV_Target {
  float alpha = strokeCoverage(fragIn.halfWidthPx, abs(fragIn.across), u.devicePixelRatio);
  return float4(fragIn.color.rgb, fragIn.color.a * alpha);
}
