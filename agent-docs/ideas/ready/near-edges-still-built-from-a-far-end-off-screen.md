---
name: near-edges-still-built-from-a-far-end-off-screen
description: Where a visible edge still carries the float32 rounding of an end 1e7 px off screen past the guard band — variant cells, sloped segments (whiskers band, linked-read and centre lines), the Canvas2D/SVG painters — and why each needs more than `guardBandClipX`.
---

# Near edges still built from a far end off screen

**Ruling**: clamp in the Canvas2D painters, which the hit test cannot see since
it works in bp. Build the llvmpipe far-corner fixture for variant cells first.
The whiskers band changes only if it clears ADR-067's bar on pixel churn.

`guardBandClipX` (`hpmath.slang`) pulls an axis-aligned span's end to 1024 px past
the view ([BP_PRECISION](../../reference/BP_PRECISION.md)). Not reached, with an
end 1e7 to 1e8 px off screen at the deepest zoom:

- **Variant cells** (`variant.slang`): `x1Px + q.x * wPx`, so a left end far off
  puts the right edge off on every adapter. The clamp fits the rects and not the
  inversion glyph, whose slope comes from `widthPx`.
- **Sloped geometry**: the whiskers band (`wiggleBand.slang`) `lerp`s its near
  corner off the far one, off on NVIDIA-class adapters; `linkedReadLine.slang`'s
  fragment interpolates along-distances, unmeasured past 5e6 px. The fix is a
  corner select or per-end distances.
- **Canvas2D**: Chrome's `fillRect` rounds x and width to float32 separately, 0.3
  px off at 1e7 px and 3.3 at 1e8. Wiggle passes unclamped spans
  (`wiggleDrawFunctions.ts`). Open: whether SVG export inherits it.
