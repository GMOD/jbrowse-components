// Multi-variant matrix renderer: one instance per cell (variant × sample).
// Each cell is a column by a row strip at fractional y, which the HAL's four
// samples blend where rows share a pixel (see variant.slang). A column at least
// a device px wide paints the pixels whose centers it covers, fully opaque, so
// each pixel is one pure cell color and seams stay crisp. Narrower columns,
// more variants than device px, lay ink on each pixel by how much of it they
// cover (`denseColumnInk`), so a row's shade is the share of its columns that
// are alt, wherever the columns' edges fall. Rows under a px stack their inks
// and come out darker. Color is per cell, not from a ramp: the upload carries an
// RGBA value picked by genotype.
//! targets: wgsl, glsl
//! blend: premultiplied
//! export-consts: DENSE_OPACITY
//! js-export: drawnCellHeightPx, denseInk, denseColumnInk

import colorPack;
import hpmath;

public static const uint VERTS_PER_INSTANCE = 6u;

// How opaque a pixel draws where everything sharing it is alt for the row.
static const float DENSE_OPACITY = 0.9;

// Ink of a mark holding `share` of a pixel. Inks composite by multiplying what
// they leave clear, so the shares filling a pixel reach DENSE_OPACITY however
// many marks they come in.
float denseInk(float share) {
  return 1.0 - pow(1.0 - DENSE_OPACITY, share);
}

// Ink of a column from `x1` to `x2` on the pixel from `pixel` to `pixel + 1`,
// all in device px.
float denseColumnInk(float x1, float x2, float pixel) {
  return denseInk(max(0.0, min(x2, pixel + 1.0) - max(x1, pixel)));
}

// The painted cell height. The floor avoids GPU-culled zero-height geometry at
// sub-pixel rows, where it also makes several rows share one drawn pixel.
//
// `//! js-export`ed for the same reason variant.slang exports its twin: the
// Canvas2D draw and the hit test have to land on the band the GPU drew. The
// Canvas2D path had no floor at all and the hit test picked a single row, so a
// sub-pixel matrix exported fainter than it looked and named a row it had not
// drawn on top.
float drawnCellHeightPx(float rowHeight) {
  return max(rowHeight, 1.0);
}

struct CellInstance {
  uint  featureIndex : ATTR0;
  uint  row          : ATTR1;
  uint  color        : ATTR2;
};

struct Uniforms {
  float numFeatures;
  float canvasHeight;
  float rowHeight;
  float scrollTop;
  // The device px span the HAL set as its viewport (`pxX`, `pxW`), which the
  // columns divide.
  float viewportDeviceLeft;
  float viewportDeviceWidth;
};
[[vk::binding(1, 0)]] ConstantBuffer<Uniforms> u;

struct VsOut {
  float4 position : SV_Position;
  float4 color    : COLOR0;
  nointerpolation float2 xspan : COLOR1;
};

[shader("vertex")]
VsOut vs_main(CellInstance inst, uint vid : SV_VertexID) {
  float2 q = quadLocal(vid);
  float lx = q.x, ly = q.y;

  // Column edges in device px from the viewport's left. The HAL supplies the
  // viewport's device span, because a clamped or browser-shrunk store is
  // narrower than canvasWidth * dpr.
  float widthPx = u.viewportDeviceWidth;
  // No mirror: the worker hands the features back in screen order
  // (orderByScreenPosition), so a data column index IS its screen column.
  float col = float(inst.featureIndex);
  float x1px = col / u.numFeatures * widthPx;
  float x2px = (col + 1.0) / u.numFeatures * widthPx;

  // The quad runs out to whole device px, so it covers the center of every pixel
  // the column touches, and the fragment decides what each one takes.
  float clipX = pxToClipX(lerp(floor(x1px), ceil(x2px), lx), widthPx);

  float yTop = float(inst.row) * u.rowHeight - u.scrollTop;
  float yBot = yTop + drawnCellHeightPx(u.rowHeight);
  float clipY = lerp(yPxToClipY(yBot, u.canvasHeight),
                     yPxToClipY(yTop, u.canvasHeight), ly);

  VsOut o;
  o.position = float4(clipX, clipY, 0.0, 1.0);
  o.color = unpackRGBA(inst.color);
  o.xspan = float2(x1px, x2px);
  return o;
}

[shader("fragment")]
float4 fs_main(VsOut fragIn) : SV_Target {
  // The viewport's left takes the pixel from the framebuffer's frame into the
  // span's; both are whole device px, so the difference is exact.
  float pixel = floor(fragIn.position.x) - u.viewportDeviceLeft;
  float center = pixel + 0.5;
  float2 x = fragIn.xspan;
  float ink = u.numFeatures > u.viewportDeviceWidth
    ? denseColumnInk(x.x, x.y, pixel)
    : (center >= x.x && center < x.y) ? 1.0 : 0.0;
  float a = fragIn.color.a * ink;
  return float4(fragIn.color.rgb * a, a);
}
