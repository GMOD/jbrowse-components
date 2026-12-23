---
status: Accepted
summary: "The variant display's `cell` and `matrixCell` passes, and `spanMark`, draw rows at fractional y on the 4x MSAA target so rows stop blinking on resize; Canvas2D, SVG export and hit tests keep `rowSnap`."
---

# ADR-256: Variant rows draw at fractional y on four samples

## Status

Accepted (2026-10-31), Colin's call after seeing rows blink on resize in the
one-sample build.

## Context

- On 2026-10-30 both variant passes declared `//! coverage: analytic` and
  snapped row edges to the device grid (`rowSnap.slang`), so the display drew at
  one sample and allocated no MSAA target. The handoff had named the trade:
  four samples blend up to four rows in a pixel, one sample shows one.
- **Snapped rows blink on resize.** Where rows share a pixel (rows under one
  device px, or the cell pass's 2 CSS px floor overlapping the rows below), the
  last row drawn takes the whole pixel. A resize moves each row's snapped top by
  whole pixels at different moments, so a different row wins, and rows appear
  and vanish.
- **Measured.** A CPU model of a 400-row cohort resized 1 px at a time, rows
  0.375–2.5 CSS px, 15% alt cells drawn after reference: rows flipping between
  visible and hidden per step, snapped at one sample against fractional at four:
  matrix 35.3 / 1.3 at dpr 1 and 6.1 / 0.6 at dpr 2; cell 31.8 / 2.2 at dpr 1.
  Drawing the real WGSL through `scripts/gpu-pixels` as a resize slit-scan shows
  the same: snapped rows break into dashes, fractional rows run smooth. Rows at
  least a device px tall that do not overlap (the matrix at dpr 2) only step by
  whole pixels, and do not blink.

## Decision

- **Both passes drop `//! coverage: analytic`** and draw on the 4x target. Rows
  sit at `row * rowHeight - scrollTop`, `drawnCellHeightPx` tall.
- **x stays on the device grid** (`snapCellEdgePx`, `matrixCell`'s pixel-centre
  columns); only rows changed. Where matrix columns outnumber device px, each
  pixel takes a column's ink by how much of it the column covers
  (`denseColumnInk`), the density fade's rule at genomic positions, so a crowded
  row does not stripe and shades by the share of its columns that are alt. Rows
  under a px stack their inks past that, since each keeps the height that shows a
  lone carrier: at 12.5 rows a px, columns 10% alt ink a pixel 0.87 and 30% alt
  ink it 1.00, against 0.21 and 0.50 for one row.
- **Canvas2D, the SVG export and both hit tests keep `rowSnap`.** Canvas2D has
  no samples to blend, and its `fillRect` at fractional y seams every row
  boundary. A GPU row top sits within half a device px of the snapped one the
  hit test reads.
- `matrixCell` loses its `devicePixelRatio` uniform, which only rows read.
  `variantPassCoverage.test.ts` pins both passes at four samples and their
  vertex stages free of `snappedRowTopPx`.

`spanMark` places its rows through `rowRectClipPos`, at fractional y, with no
`devicePixelRatio` uniform, so a MAF fitted to height, whose sub-pixel rows are
by design (`autoRowHeight`), blends them at four samples rather than dashing on
and off on a resize. Its Canvas2D painter keeps `rowSnap`, as the variant
painters do. `markPassCoverage.test.ts` pins the vertex stage free of
`snappedRowTopPx`.

The `cell` pass's `drawnCellHeightPx` is `max(rowHeight, 2 - rowHeight)`. Rows
of a pixel or more draw their own height and do not overlap the row below, so
the overlap in Context is left only where rows are under a pixel, and those
blend at four samples. There the mark climbs back toward 2 CSS px as rows thin,
so a lone carrier stays visible at any device pixel ratio. A plain 1px floor,
`max(rowHeight, 1)` as `matrixCell` has, is rejected: on a 3,202-row cohort
figure it thinned the one-carrier lines from 2px to 1px and doubled the soft
left edge of an inversion on sub-pixel rows.

## Rejected

- **Blend sub-pixel rows by coverage at one sample.** OVER compositing turns
  two rows meeting mid-pixel into alpha 0.75, and n rows of coverage 1/n into
  1 − (1 − 1/n)ⁿ, about 0.63, so a dense cohort fades and the background shows
  through.
- **Weight each row by its draw position in the pixel** (alpha 1/k makes OVER an
  exact average). Cells draw reference before alt (`computeVariantCells.ts`), so
  a cell cannot know its position among the rows sharing its pixel.
- **Switch to four samples only when rows go sub-pixel.** The sample count is
  fixed when the backend is created (`deriveSampleCount`), and the row height
  changes after.

## Consequences

- **The MSAA target is back** for variant tracks: about 16 bytes per device px
  of canvas, data or not. A 1500x500 CSS px track at dpr 2 holds about 46 MiB;
  the 1266x4090 CSS px one measured in
  [ARCHITECTURAL_LIMITS.md](../reference/ARCHITECTURAL_LIMITS.md) held 340 MiB.
  A track scrolled out of the page still hands its target back.
- The Canvas2D fallback still snaps, so it still blinks on resize.
- A row boundary pixel blends two genotype colors again, as before 2026-10-30.
- The `variant-*` pixel fixtures score against fractional rows and carry no
  one-sample budget.

## Revisit if

- Rows are averaged into device-px bins before upload, one color per pixel row
  from all the rows it covers. That draws the blend MSAA gives, at one sample,
  and without the four-row limit.
