---
name: multi-sample-variant-display
description: Haplotype-block coloring, frequency-weighted clustering and a richer, cheaper connector-line hover for the multi-sample variant display.
---

# Multi-sample variant display

Ideas for `LinearVariantDisplay`'s genotype rows. Read
`plugins/variants/src/CLAUDE.md` first.

- **Local haplotype-block coloring.** A haplotype is a mosaic, so one distance
  over the window describes no position; `anchoredHaplotypeSort.ts` covers the
  ordering half. Per (row, column), paint the id of the set of rows identical
  around that column, as a main-thread color mode (ADR-203), so a crossover reads
  as a color change mid-row. What keeps it from HaploBlocker's confetti: carry
  colors across columns by membership overlap, require a minimum block size in
  variants and rows, and ship the single-donor version first (match length to one
  reference row, one ramp).
- **Frequency weighting for the clustering distance.** The largest LD block
  dominates the order. GCTA's `1/sqrt(2p(1-p))` is a small change in
  `genotypeMatrixEncoding.ts`; deferred because it changes results and wants a
  "Distance" choice beside the linkage.
- **Matrix connector-line hover** (`shared/ConnectorLines.tsx`) shows only the
  name and rescans every line per mousemove. Add position, ref and alt, and a
  click-through.
