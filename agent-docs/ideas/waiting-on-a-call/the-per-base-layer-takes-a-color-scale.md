---
name: the-per-base-layer-takes-a-color-scale
description: "`pileup.bases.encoding.color` holds a `field` alone, so no config recolors a modification type or moves the end of the base-quality ramp. A scale there waits on a request or on the dark-theme palette call. Two reviews corrected the mechanism, recorded here so it is not re-derived."
---

# The per-base layer takes a color scale

`pileup.bases.encoding.color` names a field and no `scale`, by design
(ADR-149). Modification colors come from a fixed table the worker packs
(`getColorForModification`); base quality paints cividis to
`BASE_QUALITY_RAMP_MAX`. Two reviews on 2026-11-17 said park it until someone
asks to recolor modifications or move the ramp's end, or
[dark-theme-palette-gaps](dark-theme-palette-gaps.md) is answered "relight".

## The surface

```jsonc
"color": { "field": "modifications",
           "scale": { "domain": ["m", "unmodified"], "range": ["#c0392b", "#2c7fb8"] } }
"color": { "field": "baseQuality", "scale": { "scheme": "viridis", "domainMax": 93 } }
```

`modifications` and `bisulfite` take `domain` and `range`; `baseQuality` takes
`scheme` and `domainMax` (255 keeps the read fill); `base` takes none, since the
wall, mismatches and coverage alleles paint one theme variable. `value`, `names`,
`reverse` and `domainMin` are out. Probability stays the alpha, so a `range`
color's own alpha is ignored. It amends ADR-149 and ADR-241.

## Places a main-thread bake leaves the old color, silently

- `GpuAlignmentsRenderer.ts` re-uploads only when `readYs` changes, so a recolor
  reaches Canvas2D and SVG and not the GPU. Needs the colors in the memo, a
  narrow re-upload and an upload-count test.
- `tables.ts` reads the worker tier; `modTooltipIndex.ts` interns the worker's
  colors; the key's swatches read the fixed table (`detectedModificationsOf`).
- `setBases` replaces the color object whole on a field switch, erasing a written
  `range`.

Also: one level table per payload (`modificationTypes` is per lane and region in
arrival order); the bake is its own computed, not `groupLayoutContext`,
`rpcProps()` or the read bake; the scale stays out of `baseLayer`, which
`rpcProps` ships; coverage bars take their level key as a separate lane into a
copy of `modCovPackedBuffer`; both intern tables become one; painters take a
per-display ramp. The work-moving step lands as the surface's first commit.

Gate: ms per bake in the style of `benches/tagColorBake.bench.ts` on
`200x.longread.mod.bam`; alpha rebuilt from the probability byte may differ by
one step, unmeasured; GPU and Canvas2D parity on distinct colors.
