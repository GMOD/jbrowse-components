// The `line` mark shape's step variant: a stroke that holds each instance's
// value across its span and steps to the next at the shared edge. Each
// instance draws three quads: a rise at `x` from the previous instance's value
// to its own, a level at its own value across [x, x2), and a drop at `x2` to the
// `origin` where no next instance abuts it, which draws the rise there itself.
//
// The quads meet edge to edge, so a joint inks once at any alpha: a level runs
// square-capped from its own rise to where the next one starts, a rise covers
// the level it leaves and stops at the edge of its own, and a bin with a gap on
// both sides starts its drop where its rise ends. Two verticals still overlap,
// and blend twice, where a joined bin or a gap is narrower than the stroke.
//
// They stay flat fills at four samples, since two ramps on a shared edge
// composite to less than full ink. A max blend, which would let them overlap and
// ramp as `lineCenterMark.slang`'s capsules do, mixes per channel where two
// series of one mark hold the same value, which steps do for long stretches.
//
// The band is the instance's `row`, read through the bound row table as
// `barMark` reads it: a key resolved to its slot and color, or dropped off
// clip space where the table hides it. A pass binding none (`rowTableKeys` −1)
// draws `row` as the band.
//! targets: wgsl, glsl
//! js-skip: riseYPx — where one quad stops so that the next starts; the painter strokes a polyline and the hit test takes the quads' union, so neither has the cut

import hpmath;
import markColor;
import rowTable;
import valueScale;
import lineCommon;

static const uint STEP_LINE_SEGMENTS = 3u;
static const uint STEP_LINE_QUAD_VERTS = 6u;
public static const uint VERTS_PER_INSTANCE = STEP_LINE_SEGMENTS * STEP_LINE_QUAD_VERTS;

struct LineStepInstance {
  uint  x     : ATTR0;
  uint  x2    : ATTR1;
  float y     : ATTR2;
  uint  color : ATTR3;
  uint  row   : ATTR4;
  // The neighbours' values, GAP_Y where the neighbour does not abut.
  float prevY : ATTR5;
  float nextY : ATTR6;
};

[[vk::binding(1, 0)]] ConstantBuffer<Uniforms> u;
[[vk::binding(2, 0)]] Sampler2D<float4> colorRamp;
[[vk::binding(4, 0)]] Sampler2D<float4> rowTable;

struct VsOut {
  float4 position : SV_Position;
  nointerpolation float4 color : COLOR0;
  // the y range the fragment's color is read in: a rise's own span, or a
  // level run's value placed unclamped
  nointerpolation float2 colorLine : TEXCOORD0;
  nointerpolation float4 cutYsLo : TEXCOORD1;
  nointerpolation float4 cutYsHi : TEXCOORD2;
  float yPx : TEXCOORD3;
  nointerpolation float colorAlongY : TEXCOORD4;
  nointerpolation float bandTop : TEXCOORD5;
};

// A neighbour's y: its value's, or the origin's where it is a gap.
float neighbourYPx(float neighbour, float bandTop) {
  return lineValueYPx(neighbour < GAP_Y * 0.5 ? u.origin : neighbour, bandTop, u);
}

// The y at `qy` of a rise from `fromPx` to its instance's own level: from the far
// side of the one to the near side of the other.
float riseYPx(float fromPx, float levelPx, float hw, float qy) {
  float toward = levelPx < fromPx ? -hw : hw;
  return lerp(fromPx - toward, levelPx - toward, qy);
}

[shader("vertex")]
VsOut vs_main(LineStepInstance inst, uint vid : SV_VertexID) {
  VsOut o;
  RowPlacement place = rowTableLookup(rowTable, inst.row, u.rowTableKeys,
    markScaleColor(colorRamp, inst.color, u.rampMode, u.rampMin, u.rampMax, u.rampMidNorm, u.colorCutCount, u.colorCuts[0], u.colorCuts[1], u.colorBands, u.noValueColor));
  if (place.hidden) {
    o.position = float4(2.0, 2.0, 0.0, 1.0);
    o.color = float4(0.0);
    o.colorLine = float2(0.0);
    o.cutYsLo = float4(0.0);
    o.cutYsHi = float4(0.0);
    o.colorAlongY = 0.0;
    o.yPx = 0.0;
    o.bandTop = 0.0;
    return o;
  }
  float sx1 = guardBandClipX(lineBpToClipX(inst.x, u), u.viewportWidth);
  float sx2 = guardBandClipX(lineBpToClipX(inst.x2, u), u.viewportWidth);
  float bandTop = rowBandTopPx(u.rowOffsetPx, u.rowHeight, place.slot);
  float yPx = lineValueYPx(inst.y, bandTop, u);
  float prevPx = neighbourYPx(inst.prevY, bandTop);
  float nextPx = neighbourYPx(inst.nextY, bandTop);
  bool risesFromOrigin = inst.prevY < GAP_Y * 0.5;
  bool joined = inst.nextY > GAP_Y * 0.5;
  float hw = u.lineWidth * 0.5;
  float hwx = pxToClipLen(hw, u.viewportWidth);
  float cap = sx2 < sx1 ? -hwx : hwx;

  uint seg = vid / STEP_LINE_QUAD_VERTS;
  float2 q = quadLocal(vid);
  float sx;
  float sy;
  float2 colorLine;
  if (seg == 0u) {
    sx = lerp(sx1 - hwx, sx1 + hwx, q.x);
    sy = riseYPx(prevPx, yPx, hw, q.y);
    colorLine = float2(min(prevPx, yPx), max(prevPx, yPx));
  } else if (seg == 1u) {
    sx = lerp(sx1 - cap, joined ? sx2 - cap : sx2 + cap, q.x);
    sy = lerp(yPx + hw, yPx - hw, q.y);
    float colorYPx = lineColorYPx(inst.y, bandTop, u);
    colorLine = float2(colorYPx, colorYPx);
  } else {
    float riseEnd = sx1 + cap;
    float from = sx2 - cap;
    if (risesFromOrigin) { from = cap < 0.0 ? min(from, riseEnd) : max(from, riseEnd); }
    sx = joined ? sx2 : lerp(from, sx2 + cap, q.x);
    sy = riseYPx(nextPx, yPx, hw, q.y);
    colorLine = float2(min(yPx, nextPx), max(yPx, nextPx));
  }
  o.position = float4(sx, yPxToClipY(sy, u.canvasHeight), 0.0, 1.0);
  o.color = place.color;
  o.colorLine = colorLine;
  o.cutYsLo = lineCutYsPx(0, bandTop, u);
  o.cutYsHi = lineCutYsPx(4, bandTop, u);
  // a level run under a ramp is its own value's color, which the vertex
  // resolved exactly; read back off its y it would lose float32 precision
  bool levelRamp = seg == 1u && u.rampMode != RAMP_THRESHOLD;
  o.colorAlongY =
    !levelRamp && lineReadsColorAlongY(place.overridden, u) ? 1.0 : 0.0;
  o.yPx = sy;
  o.bandTop = bandTop;
  return o;
}

// Under a threshold the color is read at the fragment's own y along a rise, so a
// step across a cut changes color at the cut, and at the value's y along a level
// so a thick line lying on a cut stays one color.
[shader("fragment")]
float4 fs_main(VsOut v) : SV_Target {
  float4 color = v.color;
  if (v.colorAlongY >= 0.5) {
    color = lineColorAtYPx(
      clamp(v.yPx, v.colorLine.x, v.colorLine.y), v.cutYsLo, v.cutYsHi, v.bandTop, u, colorRamp);
  }
  return color;
}
