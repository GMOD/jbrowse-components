// The circle's polar stage for the marks drawn across it, and the curve they
// bow along. A foot is a position on the unrolled genome axis — every slice's
// bases laid end to end, a reversed slice counted backwards and an elided one at
// its middle — and the count of slice gaps before it. Its angle is affine in
// the two, so a zoom writes `radiansPerBp` and `gapRadians`, a rotation writes
// `offsetRadians`, and neither uploads a buffer.
//! js-export: footRadians, chordTurn, turnNearest, polarPoint, turnControlPoint, chordControlPoint, widenedSpan, neckHalfRadians, chordIsSpeck, ribbonThinFade, focusAlpha
//! export-consts: MIN_RIBBON_END_PX, DIMMED_OPACITY
//! js-skip: ribbonEndPad — reached as a private helper inside the generated widenedSpan, which is the only question a painter asks of it
//! oracle-skip: chordControlPoint — the probe's ends sit hundreds of radians apart, where chordTurn's float32 range reduction leaves 1e-5 rad on the turn and the radius scales it past the tolerance; a stage's angles stay within a few turns, and turnControlPoint and chordTurn, which it composes, are each refereed
module chordStage;

static const float TWO_PI = 6.283185307179586;
static const float PI = 3.141592653589793;

// The narrowest a ribbon end draws, in CSS px of arc, so a 5 kb alignment on a
// chromosome-scale circle keeps a sliver to see and to point at.
public static const float MIN_RIBBON_END_PX = 2.0;

// The opacity a mark keeps while the view points at something it does not
// touch.
public static const float DIMMED_OPACITY = 0.15;

public struct ChordStageUniforms {
  // the circle's centre in the canvas's CSS px frame
  public float centerX;
  public float centerY;
  public float canvasWidth;
  public float canvasHeight;
  // the stage's scale: radians per base of the unrolled axis, and per gap
  public float radiansPerBp;
  public float gapRadians;
  // the figure's rotation, clockwise from +x
  public float offsetRadians;
  // CSS px: where the feet sit, and how far toward the centre an antipodal
  // curve's control point reaches
  public float radiusPx;
  public float bezierRadiusPx;
  // the alpha every instance draws at, over its color's own
  public float alpha;
  // a chord's stroke, CSS px
  public float strokeWidthPx;
  public float devicePixelRatio;
  // the least alpha the thin fade leaves a ribbon; 1 is no fade
  public float thinFadeFloor;
  // the slice the pointer is on, as a foot's gap count names it; -1 for none
  public float focusGaps;
};

public float footRadians(float x, float gaps, float radiansPerBp, float gapRadians) {
  return x * radiansPerBp + gaps * gapRadians;
}

// The signed turn from `from` to `to` the short way round, in [-π, π).
public float chordTurn(float from, float to) {
  float t = to - from;
  return t - TWO_PI * floor((t + PI) / TWO_PI);
}

public float2 polarPoint(float radius, float radians) {
  return float2(radius * cos(radians), radius * sin(radians));
}

// A curve's control point for a signed turn from `from`, on the bisector of
// the arc it turns through. Its depth is the sine of half the turn, the two
// ends' straight-line distance over the diameter: an antipodal pair bows to
// `bezierRadius`, and a pair a pixel apart stays at the rim rather than
// drawing a spoke to the middle and back.
public float2 turnControlPoint(float from, float turn, float radius, float bezierRadius) {
  return polarPoint(radius - (radius - bezierRadius) * sin(abs(turn) * 0.5),
                    from + turn * 0.5);
}

public float2 chordControlPoint(float from, float to, float radius, float bezierRadius) {
  return turnControlPoint(from, chordTurn(from, to), radius, bezierRadius);
}

// The turn from `from` to `to` the way round nearest `near`, which is how a
// ribbon's return curve and its neck follow its first curve. Each taken the
// short way, near-antipodal curves turn opposite ways and bow either side of
// the centre.
public float turnNearest(float near, float from, float to) {
  return near + chordTurn(near, to - from);
}

public float2 quadBezier(float2 p0, float2 c, float2 p1, float t) {
  float s = 1.0 - t;
  return s * s * p0 + 2.0 * s * t * c + t * t * p1;
}

public float2 quadBezierTangent(float2 p0, float2 c, float2 p1, float t) {
  return 2.0 * (1.0 - t) * (c - p0) + 2.0 * t * (p1 - c);
}

// How far each side of a ribbon end grows so the end spans at least
// `minWidthPx` of arc at `radius`, about where it sits. An elided slice places
// both of an end's bases at its middle, and this keeps a ribbon into it drawn.
public float ribbonEndPad(float a, float b, float radius, float minWidthPx) {
  return max(0.0, minWidthPx / max(radius, 1.0) - abs(b - a)) * 0.5;
}

// A span's two angles grown to `MIN_RIBBON_END_PX` of arc at `radius` about
// where it sits, in its own direction, so a reversed slice's span keeps its
// first base at the larger angle. A span of no width grows as a forward one
// does.
public float2 widenedSpan(float a, float b, float radius) {
  float pad = ribbonEndPad(a, b, radius, MIN_RIBBON_END_PX);
  float dir = b < a ? -1.0 : 1.0;
  return float2(a - dir * pad, b + dir * pad);
}

// Half the arc a twisted ribbon's neck spans at either rim. Its two curves cross
// halfway, and a ribbon near the floor thins to nothing for much of its length
// there, so the shape is its twisted band and a neck down the middle: as wide as
// the band where both ends draw at the floor, and narrowing as the wider of them
// grows. `ownTurn` and `mateTurn` are the ends' angles as drawn.
public float neckHalfRadians(float ownTurn, float mateTurn, float radius) {
  return 0.5 * MIN_RIBBON_END_PX * MIN_RIBBON_END_PX /
         (radius * radius * max(abs(ownTurn), abs(mateTurn)));
}

// The alpha a ribbon keeps under the thin fade: its two ends' true width over
// the width they draw at once floored to `minEndPx`, so a thousand sub-pixel
// alignments over one pixel add up to the ink they cover rather than to a
// solid band, and never under `floor`, so a lone one stays findable.
public float ribbonThinFade(float anchorPx, float matePx, float minEndPx, float floor) {
  float drawn = max(anchorPx, minEndPx) + max(matePx, minEndPx);
  return clamp((anchorPx + matePx) / drawn, floor, 1.0);
}

// Two chord ends under a pixel apart: every deletion and insertion of a
// whole-genome callset, and an antialiased speck on the rim under the ideogram.
public bool chordIsSpeck(float a, float b, float radius) {
  return abs(chordTurn(a, b)) * radius < 1.0;
}

// A mark with an end on the focused slice keeps its alpha, and every other
// dims, so a chromosome under the pointer shows only its own links.
public float focusAlpha(float aGaps, float bGaps, float focusGaps) {
  return focusGaps < 0.0 || aGaps == focusGaps || bGaps == focusGaps
             ? 1.0
             : DIMMED_OPACITY;
}
