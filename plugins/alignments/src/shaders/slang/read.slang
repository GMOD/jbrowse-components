// Read pass: one 9-vertex "quad + optional chevron cap" per alignment
// segment. Verts 0..5 draw the body rectangle; 6..8 draw a chevron tip
// clipped to the segment's leading (fwd) or trailing (rev) edge.
//! targets: wgsl, glsl
//! js-export: showChevron, bitField, segmentMinWidthPx, flooredExonShade
//! export-consts: READ_CATEGORY_SLOTS, RC_SPLIT_INVERTED, RC_SPLIT_SAME_STRAND, RC_UNMAPPED_MATE, RC_INTERCHROM, RC_FWD_STRAND, RC_REV_STRAND, RC_PAIR_RL, RC_PAIR_RR, RC_PAIR_LL, RC_LONG_INSERT, RC_SHORT_INSERT, RC_NORMAL_INSERT, RC_PLAIN, RC_MAPQ, RC_TAG, RC_NO_TAG_VALUE, RC_MOD_FWD, RC_MOD_REV, RC_MAPQ_UNAVAILABLE, RC_SECONDARY, RC_SPLIT_INVERSION_LL, RC_SPLIT_INVERSION_RR, RC_SPLIT_DUPLICATION, RC_SPLIT_INTERCHROM, CHEVRON_DIRLESS_MIN_WIDTH_PX, PAIR_MIN_SPAN_PX, READ_OUTLINE_PX, READ_OUTLINE_SHADE, READ_OUTLINE_MIN_WIDTH_PX, READ_OUTLINE_MIN_HEIGHT_PX, SPLICED_SEGMENT_MIN_WIDTH_PX, FLOORED_EXON_MAX_DARKEN, READ_PACK_ROW_SHIFT, READ_PACK_ROW_BITS, READ_PACK_CATEGORY_SHIFT, READ_PACK_CATEGORY_BITS, READ_PACK_STRAND_SHIFT, READ_PACK_STRAND_BITS, READ_PACK_EDGE_SHIFT, READ_PACK_EDGE_BITS, READ_PACK_INTERCHROM_SHIFT, READ_PACK_FLAGS_SHIFT, READ_PACK_FLAGS_MASK

import alignmentsUniforms;
import antialias;
import colorPack;
import hpmath;
import readChevron;



public static const uint VERTS_PER_INSTANCE = 9u;
// Read color categories. SINGLE SOURCE OF TRUTH for the category vocabulary:
// `export-consts` emits these into read.generated.ts and the TS
// `READ_COLOR_CATEGORY` map (colorUtils.ts) is built from those exports, so the
// two sides cannot disagree on an index. RC_PLAIN is deliberately 0: a
// zero-filled instance buffer then paints the neutral fill rather than
// flooding the pileup with whichever category happened to land on index 0.
//
// Which category a read falls into is decided ONCE, on the CPU, by
// `readColorCategory` (colorUtils.ts) — baked per read into
// `readColorCategories` and uploaded in `inst.packedFields`. This shader only
// PAINTS a category; it does not classify. That is why there is no precedence
// chain here anymore: the ordered rules (long-read chain strand framing, split
// inversion/deletion, unmapped mate, inter-chromosomal, per-field) used to be
// hand-mirrored between this file and colorUtils.ts, and hand-mirrored ordered
// rules drift. Now the GPU, the Canvas2D/SVG fallback, and the legend all
// consume one classification.
static const uint RC_PLAIN           = 0u;
static const uint RC_SPLIT_INVERTED = 1u;
static const uint RC_SPLIT_SAME_STRAND  = 2u;
static const uint RC_UNMAPPED_MATE   = 3u;
static const uint RC_INTERCHROM      = 4u;
static const uint RC_FWD_STRAND      = 5u;
static const uint RC_REV_STRAND      = 6u;
static const uint RC_PAIR_RL         = 7u;
static const uint RC_PAIR_RR         = 8u;
static const uint RC_PAIR_LL         = 9u;
static const uint RC_LONG_INSERT     = 10u;
static const uint RC_SHORT_INSERT    = 11u;
static const uint RC_NORMAL_INSERT   = 12u;
static const uint RC_MAPQ            = 13u;
static const uint RC_TAG             = 14u;
static const uint RC_NO_TAG_VALUE    = 15u;
static const uint RC_MOD_FWD         = 16u;
static const uint RC_MOD_REV         = 17u;
// MAPQ 255 is the SAM spec's "mapping quality unavailable" sentinel, not a
// score, so it is a flat category of its own: the neutral grey rather than the
// ramp's top, keyed exactly when reads carry it.
static const uint RC_MAPQ_UNAVAILABLE = 18u;
// A secondary alignment under the plain fill: the plain read, tinted.
static const uint RC_SECONDARY = 19u;
static const uint RC_SPLIT_INVERSION_LL = 20u;
static const uint RC_SPLIT_INVERSION_RR = 21u;
static const uint RC_SPLIT_DUPLICATION = 22u;
static const uint RC_SPLIT_INTERCHROM = 23u;

// When a read's direction is uninformative (no color field, mate unmapped,
// or mate on another chromosome), only draw its strand arrow once the read is at
// least this many CSS px wide — so the arrows fade out when zoomed out far and
// return only when zoomed in. Direction-relevant reads (strand/orientation
// fields) keep the looser base gate.
static const float CHEVRON_DIRLESS_MIN_WIDTH_PX = 30.0;

// Hide arrows on paired reads whose whole pair (|insert size| on screen) shrinks
// below this many CSS px — when zoomed out the mates sit on top of each other and
// the arrows are just clutter. Applies under every color field.
static const float PAIR_MIN_SPAN_PX = 10.0;

// The read outline, which is not a stroke: the outermost READ_OUTLINE_PX of the
// glyph is repainted at READ_OUTLINE_SHADE of its own fill. No second color, no
// geometry, and it can never leave the read.
//
// Exported because `features/read/mark.ts` has to reproduce it with a
// stroke, and the three numbers were stated twice with three different answers:
// it stroked `rgba(0,0,0,0.3)` at width 0.5 CENTRED on the boundary, against
// this 1 px band inside it, and gated on width alone where this gates on both
// axes. Only the color happened to agree, and by coincidence of algebra —
// compositing black at `1 - shade` over a fill IS `fill * shade`, so the same
// rule had been written once as a multiply and once as a composite. See
// agent-docs/reference/CROSS_BACKEND_GATE.md for the 1.99% that found it.
//
// SHADE is 0.85 because that is the ink the Canvas2D spelling actually laid
// down, and it is the number the two fixes together are answerable for. That
// spelling was 0.5 px at alpha 0.3 — 0.15 px·alpha per edge — while this band
// was 1 px at 0.3, twice as much. Nobody chose that; the two were written apart
// and only ever compared on color. Conserving the ink and putting all of it
// inside the glyph is 1 px at alpha 0.15, so 0.85.
//
// It reads lighter than 0.7 without reading hazier, which is the whole point:
// what made the old outline soft was placement, not weight. A centred stroke
// spends half its width in the gap between pileup rows — and that gap takes
// it from the read above and the read below at once, which is why the boundary
// smudged. Inside the glyph, the same ink is a clean edge.
//
// The one number this does NOT reproduce is the old boundary's total darkening
// (17 + 38 + 17 grey levels across edge/gap/edge, against 32 + 32 here). Exactly
// matching that is 0.83, and the 8 levels between them are precisely the two
// half-strokes overlapping in the gap — the artifact being removed. Don't
// restore it by tuning this number.
static const float READ_OUTLINE_PX = 1.0;
static const float READ_OUTLINE_SHADE = 0.85;
// Two gates on two axes, and they are asked in two different PLACES because
// they are two different questions.
//
// WIDTH is per-read and mechanical: the inset the outline is drawn at has to
// fit. Below 2 px there is no interior left to inset into and the Canvas2D
// rect inverts. `>` because a read's width is continuous — 2.5 px is a real
// width and it passes. Per read, so the fragment stage asks it.
static const float READ_OUTLINE_MIN_WIDTH_PX = 2.0;
// HEIGHT is frame-level and about legibility: it is 4 = 4 * READ_OUTLINE_PX,
// the point where the interior (h - 2) stops being thinner than the two bands
// that frame it. Below it a row is more outline than read, and a pileup of them
// reads as a solid dark mass rather than as separated reads — which is exactly
// what the Compact preset (3 px, and `featureSpacingForHeight` gives it no gap
// either) would have looked like on Canvas2D.
//
// `>=` on purpose: fit mode divides pixels by rows, so this is a real number,
// and 4 itself must pass. Do not "simplify" it to `> 3` — that silently admits
// every fitted height in (3, 4), which is the band this gate exists to exclude.
//
// Asked ONCE, on the host, by `shouldOutlineReads` — which is what `u.showStroke`
// carries, and is shared with the Canvas2D painter. The fragment stage asked it
// again for a while, off a `featSize.y` that is `u.featHeight` for every read in
// the frame, so the second test could never bind; three copies of the number
// then drifted to 4/2/2 behind it, because a test that cannot fail is not a
// test. One asker, and the varying it needed is a scalar again.
static const float READ_OUTLINE_MIN_HEIGHT_PX = 4.0;

static const float SPLICED_SEGMENT_MIN_WIDTH_PX = 3.0;
static const float FLOORED_EXON_MAX_DARKEN = 0.38;
static const float FLOORED_EXON_DARKEN_STEPS = 4.0;

static const uint SAM_FLAG_PAIRED = 1u;
static const uint SAM_FLAG_MATE_UNMAPPED = 8u;

static const uint READ_PACK_ROW_SHIFT = 0u;
static const uint READ_PACK_ROW_BITS = 16u;
static const uint READ_PACK_CATEGORY_SHIFT = READ_PACK_ROW_SHIFT + READ_PACK_ROW_BITS;
static const uint READ_PACK_CATEGORY_BITS = 5u;
static const uint READ_PACK_STRAND_SHIFT = READ_PACK_CATEGORY_SHIFT + READ_PACK_CATEGORY_BITS;
static const uint READ_PACK_STRAND_BITS = 2u;
static const uint READ_PACK_EDGE_SHIFT = READ_PACK_STRAND_SHIFT + READ_PACK_STRAND_BITS;
static const uint READ_PACK_EDGE_BITS = 2u;
static const uint READ_PACK_INTERCHROM_SHIFT = READ_PACK_EDGE_SHIFT + READ_PACK_EDGE_BITS;
static const uint READ_PACK_FLAGS_SHIFT = READ_PACK_INTERCHROM_SHIFT + 1u;
static const uint READ_PACK_FLAGS_MASK = SAM_FLAG_PAIRED | SAM_FLAG_MATE_UNMAPPED;

[[vk::binding(1, 0)]] ConstantBuffer<Uniforms> u;

struct Instance {
  uint  startOff     : ATTR0;   // absolute genomic bp
  uint  endOff       : ATTR1;   // absolute genomic bp
  float insertSize   : ATTR2;
  uint  fillColor    : ATTR3;   // ABGR u32 under RC_MAPQ and RC_TAG; 0 = not set
  uint  packedFields : ATTR4;
};

uint bitField(uint word, uint shift, uint bits) {
  return (word >> shift) & ((1u << bits) - 1u);
}

float segmentMinWidthPx(uint edgeFlags) {
  return edgeFlags == 3u ? 1.0 : SPLICED_SEGMENT_MIN_WIDTH_PX;
}

float flooredExonShade(float trueWidthPx, uint edgeFlags) {
  float stretch = 1.0 - smoothstep(1.0, SPLICED_SEGMENT_MIN_WIDTH_PX, trueWidthPx);
  float level = floor(stretch * FLOORED_EXON_DARKEN_STEPS + 0.5);
  return edgeFlags == 3u
      ? 1.0
      : 1.0 - FLOORED_EXON_MAX_DARKEN * level / FLOORED_EXON_DARKEN_STEPS;
}

struct VsOut {
  float4 position : SV_Position;
  float4 color    : COLOR0;
  // Body: x is CSS px from the read's start edge (negative in the pad), y the
  // row-local 0..1. Cap: CSS px to each slanted edge.
  float2 localPos : COLOR1;
  // Width of this read in CSS px between its guard-banded ends, for the
  // outline's inset and its width gate. The height half of this used to ride
  // along and was `u.featHeight` every time — see READ_OUTLINE_MIN_HEIGHT_PX.
  nointerpolation float featWPx  : COLOR2;
  // Which edge the arrowhead caps: 0/±1 on the body quad, 2 on the cap
  // triangle. `nointerpolation` unlike the others is safe per PRIMITIVE rather
  // than per instance — verts 0-5 are two triangles that agree and 6-8 are one
  // that does — so a vertex layout that split a triangle across the two values
  // would have to drop the flat qualifier with it.
  nointerpolation float edgeFlag : COLOR3;
};

// --- color painting ---
//
// No classification here — see the RC_* block above. Everything below maps an
// already-decided category to pixels.

// Flat palette lookup: the CPU wrote one color per category into
// `u.readCategoryColor` (see alignmentsUniforms.slang), so there is nothing to
// decide here and nothing that can drift from the legend.
float3 categoryPaletteColor(uint cat, Uniforms u) {
  return u.readCategoryColor[min(cat, READ_CATEGORY_SLOTS - 1u)].xyz;
}

// --- direction markers ---

// Whether a read draws its strand arrowhead.
//
// Base gate: tall rows, and either chain mode (long reads stay wide even when
// zoomed out) or >0.1 px/bp. Direction-uninformative reads (a plain fill, mate
// unmapped, or mate on another chromosome) additionally require enough
// on-screen width, so their arrows disappear when zoomed out far instead of
// cluttering the view. Paired reads whose mates have collapsed together on
// screen drop the arrow entirely — at that zoom it is noise.
//
// `//! js-export`ed: features/read/mark.ts carried a five-argument copy
// of exactly this, under a "Mirror of read.slang `showChev`" comment, and an
// arrow drawn by one backend but not the other is a difference between what is
// on screen and what an SVG export contains.
bool showChevron(bool chainMode, float pxPerBp, float featHeight,
                 uint colorCategory, uint flags, uint interchrom,
                 float insertSize, float featWPx) {
  bool baseShow = (chainMode || pxPerBp > 0.1) && featHeight >= 3.0;
  bool dirMoot = colorCategory == RC_PLAIN || colorCategory == RC_SECONDARY
      || (flags & SAM_FLAG_MATE_UNMAPPED) != 0u
      || interchrom != 0u;
  bool isPaired = (flags & SAM_FLAG_PAIRED) != 0u;
  bool pairTooTight = isPaired && abs(insertSize) * pxPerBp < PAIR_MIN_SPAN_PX;
  return baseShow && !pairTooTight
      && (!dirMoot || featWPx > CHEVRON_DIRLESS_MIN_WIDTH_PX);
}

// RC_MAPQ and RC_TAG resolve per read, so `packReadSegments` packs their color
// into `fillColor`; an unset tag color falls back to RC_TAG's own palette slot.
float3 getReadColor(uint cat, uint fillColor, Uniforms u) {
  if ((cat == RC_MAPQ || cat == RC_TAG) && fillColor != 0u) {
    return unpackRGBA(fillColor).xyz;
  }
  return categoryPaletteColor(cat, u);
}

[shader("vertex")]
VsOut vs_main(Instance inst, uint vid : SV_VertexID) {
  VsOut o;

  uint row = bitField(inst.packedFields, READ_PACK_ROW_SHIFT, READ_PACK_ROW_BITS);
  uint category = bitField(
      inst.packedFields, READ_PACK_CATEGORY_SHIFT, READ_PACK_CATEGORY_BITS);
  int strand = int(bitField(
      inst.packedFields, READ_PACK_STRAND_SHIFT, READ_PACK_STRAND_BITS)) - 1;
  uint edgeFlags = bitField(
      inst.packedFields, READ_PACK_EDGE_SHIFT, READ_PACK_EDGE_BITS);
  uint interchrom = bitField(inst.packedFields, READ_PACK_INTERCHROM_SHIFT, 1u);
  uint flags = (inst.packedFields >> READ_PACK_FLAGS_SHIFT) & READ_PACK_FLAGS_MASK;

  uint v = vid % 9u;
  float sx1 = guardBandClipX(bpToClipX(inst.startOff, u), u.canvasW);
  // Floored and anchored on the segment's start, as `pileupCellX` anchors a
  // cell and the Canvas2D painter its rect: a read narrower than a pixel is
  // otherwise a quad the rasterizer covers on some pans and not others, while
  // the painter — and so the SVG export — always drew it.
  float trueSx2 = guardBandClipX(bpToClipX(inst.endOff, u), u.canvasW);
  float sx2 = extendToMinWidthX(
      sx1, trueSx2, segmentMinWidthPx(edgeFlags), u.canvasW);

  float2 yy = pileupY(float(row), u);
  float syTop = yy.x;
  float syBot = yy.y;

  float featWPx = clipLenToPx(sx2 - sx1, u.canvasW);
  o.featWPx = featWPx;

  bool showChev = showChevron(
    u.chainMode == 1, u.pxPerBp, u.featHeight, category,
    flags, interchrom, inst.insertSize, featWPx);

  // Which edge the arrowhead caps, asked ONCE: the body quad spends the answer
  // as `ef` (which side skips its outline) and the cap verts as their geometry,
  // and a read whose chevron is suppressed must get the same answer from both or
  // the body hides an outline edge no cap covers.
  int capsEdge = showChev ? chevronCapsEdge(strand, edgeFlags) : 0;
  bool drawFwd = capsEdge > 0;
  bool drawRev = capsEdge < 0;

  float sx, sy, lx, ly;
  float ef = 0.0;

  if (v < 6u) {
    if (drawFwd)      { ef = 1.0; }
    else if (drawRev) { ef = -1.0; }
    // A read's ends sit at fractional px and the display draws at one sample,
    // so the fragment inks its own x coverage. Each antialiased end grows a
    // full output pixel, the ramp's last inked centre plus its half; the end a
    // chevron caps stays hard, flush against the cap.
    float padPx = aaPx(u.devicePixelRatio);
    float padStart = drawRev ? 0.0 : padPx;
    float padEnd = drawFwd ? 0.0 : padPx;
    float2 q = quadLocal(v);
    lx = lerp(-padStart, featWPx + padEnd, q.x);
    ly = q.y;
    sx = sx1 + pxToClipLen(lx, u.canvasW);
    sy = lerp(syBot, syTop, ly);
  } else if (drawFwd || drawRev) {
    ef = 2.0;
    // The arrowhead with both slanted edges moved out one output pixel, so
    // their ramps fit; the fragment cuts the overhang at the row's top and
    // bottom. `localPos` is (px beyond the capped edge, px from mid-row).
    float padPx = aaPx(u.devicePixelRatio);
    float halfH = u.featHeight * 0.5;
    float slant = sqrt(halfH * halfH + CHEVRON_PX * CHEVRON_PX);
    float cornerDy = halfH + padPx * slant / CHEVRON_PX;
    float apexDx = CHEVRON_PX + padPx * slant / halfH;
    float midPx = pileupRowCenterPx(float(row), u);
    float sxEdge = drawFwd ? sx2 : sx1;
    float dir = drawFwd ? 1.0 : -1.0;
    float2 corner = float2(0.0, -cornerDy);
    float2 apex = float2(apexDx, 0.0);
    float2 otherCorner = float2(0.0, cornerDy);
    float2 local = v == 6u ? corner
        : (v == 7u) == drawFwd ? otherCorner
        : apex;
    lx = local.x;
    ly = local.y;
    sx = sxEdge + dir * pxToClipLen(lx, u.canvasW);
    sy = yPxToClipY(midPx + ly, u.canvasH);
  } else {
    // No cap on this read — fold its three verts to one zero-area (culled)
    // point. Both ways of having no cap land here: the zoom gates said no, or
    // this segment is not the end the arrow belongs on.
    lx = 0.5; ly = 0.5; sx = sx1; sy = syTop;
  }

  o.localPos = float2(lx, ly);
  o.edgeFlag = ef;
  o.position = float4(flipX(sx, u), sy, 0.0, 1.0);
  float shade = flooredExonShade(clipLenToPx(abs(trueSx2 - sx1), u.canvasW), edgeFlags);
  o.color = float4(getReadColor(category, inst.fillColor, u) * shade, 1.0);
  return o;
}

[shader("fragment")]
float4 fs_main(VsOut fragIn) : SV_Target {
  float dpr = u.devicePixelRatio;
  float edgeDist;
  float coverage;
  if (fragIn.edgeFlag > 1.5) {
    float dx = fragIn.localPos.x;
    float dy = fragIn.localPos.y;
    float toUpper = chevronEdgeDistPx(dx, dy, u.featHeight);
    float toLower = chevronEdgeDistPx(dx, -dy, u.featHeight);
    edgeDist = min(toUpper, toLower);
    float inRow = abs(dy) <= u.featHeight * 0.5 ? 1.0 : 0.0;
    coverage = edgeCoverage(toUpper, dpr) * edgeCoverage(toLower, dpr) * inRow;
  } else {
    // Whichever side the chevron joins on hands its outline to the cap.
    float dxL = fragIn.localPos.x;
    float dxR = fragIn.featWPx - fragIn.localPos.x;
    if (fragIn.edgeFlag > 0.5)  { dxR = 999.0; }
    if (fragIn.edgeFlag < -0.5) { dxL = 999.0; }
    float dy = min(fragIn.localPos.y, 1.0 - fragIn.localPos.y) * u.featHeight;
    edgeDist = min(min(dxL, dxR), dy);
    coverage = edgeCoverage(dxL, dpr) - edgeCoverage(-dxR, dpr);
  }
  // No height gate: `u.showStroke` already carries it, frame-level.
  bool outlined = u.showStroke == 1
      && edgeDist < READ_OUTLINE_PX
      && fragIn.featWPx > READ_OUTLINE_MIN_WIDTH_PX;
  float3 rgb = outlined
      ? fragIn.color.rgb * READ_OUTLINE_SHADE
      : fragIn.color.rgb;
  return float4(rgb, fragIn.color.a * coverage);
}
