---
name: bp-precision
description: What is the absolute-uint32 coordinate convention, how do synteny and dotplot stay exact at genome scale, and what are the genome-size limits? Read when writing a Slang shader or a CPU instance packer.
kind: spec
---

# BP precision & coordinate conventions

Float32's 24-bit mantissa loses ~256 bp at 3 Gbp, and clip-space is float32
regardless; a bare uint32 position loses precision past ~16 Mbp at the float
conversion.

## The absolute-uint32 rule

**Every position array that crosses the worker boundary is absolute genomic
uint32**, never `regionStart`-relative, because region boundaries change on
zoom-out and every consumer compares against absolute bp. Reversal is the drawing
layer's job.

## LGV family: what you write

Each LGV plugin defines the same wrapper next to its uniform struct:

```slang
float bpToClipX(uint bp, Uniforms u) {
  return hpToClipX(hpSplitUint(bp), u.bpRangeX, u.zero);
}
```

**Don't call `hpToClipX` / `hpSplitUint` directly from a draw shader**: the
wrapper takes a `uint`, so it cannot be handed an already-converted float. The
per-plugin copies are deliberate: one shared wrapper needs an interface every
plugin's `Uniforms` conforms to.

**Pass each end of an axis-aligned span through `guardBandClipX` before
building anything from it.** A quad corner `lerp`ed off an end 1e8 px away, an
end built as the other plus a length, and a distance interpolated across the
quad all carry the far end's float32 rounding onto the visible edge, 3 to 5 px
on some drivers (`far-corner-*` in `scripts/gpu-pixels`). Pulled in to
`GUARD_BAND_PX` past the view, every number is small. A sloped segment keeps its
far end, since moving it moves the visible line (ADR-067).

## Synteny + dotplot: window-relative Float32 cumulative-bp

A synteny ribbon corner is **cumulative bp across all regions of its view**
(dotplot: its axis), up to Gbp and past uint32 on large assemblies. Both store each
corner relative to a per-axis fetch-time base (`base = offsetPx * bpPerPx`):

- The vertex attribute is one Float32 `bpRel = cumBp − base`; the shader computes
  screen X as `bpRel * bpPerPxInv + panPx`, with `panPx` folded on the CPU in
  float64 (`computeTransform` is the single implementation). Dotplot folds each
  axis, v flip included, into one `scale`/`offset` pair the same way.
- A per-coordinate bound is not an on-screen one. The shader has to build
  visible geometry from the near corner, never as a difference of two far ones
  (a centre ± half-length, a `lerp`). ADR-067 has the two that did and the
  residual for a segment with both ends off screen.

Subtract in Float64 and narrow the result: narrowing cumBp first rounds by ~256
bp at 3 Gbp (`dotplotPrecision.test.ts`,
`buildSyntenyGeometry.precision.test.ts`). uint32 is no alternative, since cumBp
is whole-assembly.

### `FeatPos` is absolute and is not what the ribbon is drawn from

`starts`/`ends`/`mateStarts`/`mateEnds` in `SyntenyFeatureData` are
chromosome-local and hold the original block extent, written before
`clipLargeBlockToWindow` and `clampBlockToRegions` re-anchor the drawn ribbon.
Interpolating a mate position across `start..end` shipped once and was reverted.
Use the worker round trip `SyntenyResolveMatchingRegion`, gated on
`featureData.hasCigar`.

### The same hazard on the CSS side: `staticBlocksTranslateX`

CSS cannot carry `view.offsetPx` (past 1e10 on hg38 chr1), so overlay chrome is
laid out in the *staticBlocks frame* and shifted by
`LinearGenomeView.staticBlocksTranslateX`, whose JSDoc says why. `paddingSpans`,
`gridlineTicks` and `scalebarLabels` publish `x` in that frame;
`scalebarRefNameLabels` publishes screen x.

## The readout direction: a pixel back to a base

A cursor pixel to the base under it goes through `bpAtPx` (render-core), which
multiplies before dividing and never forms the fraction; its JSDoc has the
measurements. `basePaintedAt` (`@jbrowse/core/util/Base1DUtils`) is already exact
and must not be "fixed" to match.

## Genome-size limits

- **A single reference sequence must be `< 2³²` = 4.29 Gbp.** The one hard
  assumption: every LGV-family `uint32` attribute and every
  `starts`/`ends`/`mateStarts`/`mateEnds` array in the synteny RPC stores
  chromosome-local coordinates. Only a single reference past 4.29 Gbp (certain
  lungfish/amphibian chromosomes) would wrap; out of scope.
