// The row axis resolved on the GPU. An instance carries a stable row KEY in its
// `row` lane, and the pass binds a table mapping each key to the slot it is
// drawn on, or to hidden, with an optional color override — so a reorder, a
// focus, a hide or a recolor uploads this table and no instance bytes, the
// property a y domain already has as a uniform (GRAMMAR_OF_GRAPHICS.md, rule 3).
//
// The table is an RGBA8 texture of two planes, one texel per key, keys wrapped
// onto rows of ROW_TABLE_MAX_WIDTH past it (the WebGL2 floor on a texture
// dimension). The slot plane holds the slot's low 24 bits in rgb and 255 in
// alpha where the key is drawn, SPARSE_ROW_ALPHA where it is drawn and its
// row leaves room for a wider rect floor, 0 where it is hidden; the color plane below it
// holds the override, straight alpha, and alpha 0 where the instance keeps its
// own color. `marks/rowTable.ts` writes it through the texel twins exported
// here, and is the painter's and hit test's reading of the same bytes.
//
// Sampled at texel centres with `SampleLevel`, never `Load`: this slangc emits
// `textureLoad` on the sampler variable for `Load`, which is invalid WGSL. The
// texel index arithmetic is unsigned and the filter below is `nearest`, so the
// read-back is the byte the builder wrote — `rowTableWidth` is the key count
// itself below the cap, and `(x + 0.5) / w` at a non-power-of-two width does
// not round-trip through the sampler's fixed point, so a linear tap would blend
// two keys' slot bytes into a slot belonging to neither. A module can take a
// sampler as a parameter but not declare the binding for its importer, so each
// pass reading a table declares its own `Sampler2D<float4> rowTable` and
// inherits the filter from here.
//! texture-filter: rowTable nearest
//! export-consts: ROW_TABLE_MAX_WIDTH, SPARSE_ROW_ALPHA
//! js-export: rowTableWidth, rowTablePlaneHeight, rowTableTexelX, rowTableTexelY, rowBandTopPx
//! js-skip: byteOf — recovers a byte from a sampled texel; the TS side reads the table's bytes directly
//! oracle-skip: byteOf — the probe feeds it negative channels, where slangc's C++ float-to-uint conversion is undefined and wraps while WGSL and the twin clamp to 0; a sampled channel is in [0, 1], and wgslToJs.test.ts referees the clamp
module rowTable;

public static const uint ROW_TABLE_MAX_WIDTH = 2048u;

// The slot plane's alpha for a drawn key whose row's rects leave room
// (`marks/sparseSpans.ts`), which a rect floors at SPARSE_RECT_MIN_WIDTH_PX.
// Past the 0.5 a hidden key reads under, by a margin no sampling erodes.
public static const uint SPARSE_ROW_ALPHA = 192u;

public struct RowPlacement {
  public bool hidden;
  public uint slot;
  public float4 color;
  // Whether `color` is the table's override rather than the instance's own.
  public bool overridden;
  // Whether the key's row leaves room for a rect's wider floor.
  public bool sparse;
};

public uint rowTableWidth(uint keys) {
  return max(min(keys, ROW_TABLE_MAX_WIDTH), 1u);
}

public uint rowTablePlaneHeight(uint keys) {
  uint w = rowTableWidth(keys);
  return max((keys + w - 1u) / w, 1u);
}

public uint rowTableTexelX(uint key, uint keys) {
  return key % rowTableWidth(keys);
}

// The key's row in the slot plane; the color plane's is one plane height on.
public uint rowTableTexelY(uint key, uint keys) {
  return key / rowTableWidth(keys);
}

// Where the band of `slot` starts, in CSS px below the canvas top: every
// mark placing an instance through the table stacks its bands this way.
public float rowBandTopPx(float rowOffsetPx, float rowHeight, uint slot) {
  return rowOffsetPx + rowHeight * float(slot);
}

uint byteOf(float channel) {
  return uint(channel * 255.0 + 0.5);
}

// The key's placement: its slot and color through the table of `keys` keys,
// or the identity — its `row` as the slot, its own color — where `keys` is
// negative, which is what a pass with no table binds.
public RowPlacement rowTableLookup(
  Sampler2D<float4> table, uint key, int keys, float4 own
) {
  RowPlacement p;
  p.hidden = false;
  p.slot = key;
  p.color = own;
  p.overridden = false;
  p.sparse = false;
  if (keys < 0) {
    return p;
  }
  uint n = uint(keys);
  if (key >= n) {
    p.hidden = true;
    return p;
  }
  uint h = rowTablePlaneHeight(n);
  float u = (float(rowTableTexelX(key, n)) + 0.5) / float(rowTableWidth(n));
  float rows = float(2u * h);
  uint y = rowTableTexelY(key, n);
  float4 s = table.SampleLevel(float2(u, (float(y) + 0.5) / rows), 0.0);
  if (s.a < 0.5) {
    p.hidden = true;
    return p;
  }
  p.slot = byteOf(s.r) | (byteOf(s.g) << 8) | (byteOf(s.b) << 16);
  p.sparse = byteOf(s.a) == SPARSE_ROW_ALPHA;
  float4 c = table.SampleLevel(float2(u, (float(y + h) + 0.5) / rows), 0.0);
  p.overridden = c.a > 0.0;
  p.color = p.overridden ? c : own;
  return p;
}
