---
name: wiggle-instance-records-carry-per-row-constants
description: Wiggle's GPU instance records carry each row's color per instance, so every record is bigger than it needs to be and a recolor re-encodes every loaded region; a per-row color texture would fix both.
---

# Wiggle instance records carry per-row constants

Wiggle's fill, line and band passes should read the row table the span pass
reads (`packages/render-core/src/marks/rowTable.ts`, `shaders/rowTable.slang`,
[ADR-165](../../architecture-decision-records/adr-165-the-row-axis-rides-a-table-the-vertex-stage-samples.md))
in place of a color per instance. The encoder side of the same constant is
settled
([ADR-198](../../architecture-decision-records/adr-198-a-constant-color-rides-as-a-scalar.md),
[ADR-227](../../architecture-decision-records/adr-227-the-wiggle-display-keeps-its-shapes-and-shares-render-cores-kernels.md));
this is wiggle's own GPU records.

## What it buys

- **Bytes, exact**: fill 20 → 16, step line 32 → 24, center line 36 → 28, band
  44 → 36. Fill cannot reach 12, because `rowIndex` stays per instance.
- **Interaction**: color is in `gpuProps`, so a color change re-encodes every
  loaded region, 45-250 ms of fill or 60-500 ms of line per region at 1000
  sources. A table makes it one 8,000-byte upload. A sort or subtrack toggle
  still re-encodes unless the instance carries the payload's source index and
  the table maps it to row and visibility.
- At 1000 sources a 1500 px screen of raw-section data was the case over the
  256 MiB `maxBufferSize` floor (FST scan at 319 bp/px, 266 MiB of fill);
  ADR-129's synthetic tiers already bring it to 34 MiB.

## What it takes

- Four wiggle shaders, density's second texture, and the Canvas2D painters
  reading the table where they read `source.color`. The worker ships no
  positive/negative split, so the table arrives with shader-side sign coloring
  for xyplot and scatter too, `table[row][score >= origin]`.
- The step line binds no sampler and takes the first; fill, the center line,
  band, density and scatter sample `colorRamp` there and take the second.
- Density and scatter draw off the fill pass's buffer (`bufferOf: fill`), so
  dropping `color` from that record drops it from both.
- Whiskers scatter's per-instance tints (`colorsAbgr`) need a band index in the
  row word, or keep a color lane.
- `Sampler2D.Load` emits invalid WGSL with this slangc; `SampleLevel` at the
  texel centre with a `nearest` binding works.

## Ruled out

- **A uniform array in place of the texture**: WebGL2's 16,384-byte block and
  std140 padding cap it near 1,000 rows, and a 16 KB block costs ~33 MB of
  uniform ring per HAL on WebGPU.
- **Positive-only specialisation**: worker and Canvas2D arms sit inside the
  control's spread, and the table removes `negColor` for every track.
- **A smaller record as an encode speed-up**: step 44 → 32 and center 44 → 36
  encoded 0-11% faster, inside noise.
- **Literal word offsets in the packers**: the 20-40% they gain in the bench is
  an unbundled node run's. In copies of the loops bundled and minified by
  esbuild, the generated `INSTANCE_OFFSET_*` objects, locals, module constants
  and literals pack in the same time (node 24, 2026-12-22).

`plugins/wiggle/benches/instanceBuffer.bench.ts` and
`runInstanceBufferScenarios.sh` measure the rest, unbundled; on a shared box treat an
encode delta under 25% as unresolved.

## The same pattern elsewhere

Byte counts from a survey, not audited, except the first. The variant cell's is
the biggest, and a per-variant span texture needs exact u32 through RGBA8.

| record | stride | repeated constant | share |
| --- | --- | --- | --- |
| multi-sample variant cell | 20 | span and shape per variant, on every sample's cell | 60% |
| variant matrix cell | 12 | featureIndex per column | 33% |
| synteny ribbon | 32 | alignmentLength, color per feature | 25-50% |
| Manhattan point | 24 | row always 0, glyph | 33% |
| MAF / multi-row rect | 16 | row | 25-50% |
| dotplot | 20 | color per feature | 20% |
| alignments gap / clip | 20 / 16 | gapType constant per buffer | 20-25% |
