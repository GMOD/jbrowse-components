---
name: genotype-quality-masks-a-call-as-no-call
description: A multi-sample variant display draws a GQ 3 het in the same allele color as a GQ 99 one. An opt-in `genotypeQualityThreshold` that draws a low-GQ genotype as a no-call reuses the no-call path end to end, and de novo review waits on it.
---

# Genotype quality masks a call as a no-call

A GQ 3 het draws in the color of a GQ 99 one. Read
`plugins/variants/src/CLAUDE.md` first. The GT-only path (`processGenotypes`)
never surfaces GQ; it needs `feature.get('samples')`, as `makePhaseSetReader`
takes.

- `genotypeQualityThreshold`, default 0 (off): below it a genotype renders as
  no-call grey, reusing that path end to end with no shader or legend work, where
  dimming would not. A masked cell must reach the main-thread hue (ADR-203) as a
  no-call.
- A fetch input (`rpcProps()`), through `executeVariantCellData.ts` into
  `computeVariantCells.ts`; a slider in `filterMenuItems` with presets 20 and 30.

Deferred: whether a masked het counts toward the MAF filter; VAF coloring from AD.
Reviewing a site bcftools' `INFO/MERR` flags (ADR-279) waits on this.
