---
name: ggjbrowse-rough-edges
description: Small ggjbrowse defects and layout options from the 2026-10-11 API and gallery reviews, how tall a deep pileup exports, and the missing r-universe build. Read before a ggjbrowse review round, so it does not re-find them.
---

# ggjbrowse rough edges

Each waits on ggjbrowse's owner; re-check on its main.

- `inherit.aes = FALSE` drops plot-level aesthetics; a join on `features` does not
  reach `geom_jbrowse_glyphs`' other tables.
- Its tests have no junction under 1% of depth and no RR-type split read, for
  lack of a bundled file.
- An interchromosomal tick stands the band's height in R (`tick_paths`,
  `R/geoms-alignments.R`), where the engine stops it at `glyph.tickStemPx`
  (`plugins/alignments/src/tables.ts`); R does not read that field yet.
- Two tracks on different contigs with the same span stack under one label.
- At 1 px a row the browser blends a bar into a tint; R draws fine stripes.
- The strand facet could stack every section's coverage above its reads, an option
  in both apps.
- A deep pileup exports every row (HG002 300x drew 9,474 px). The exporter should
  write the display's height and ggjbrowse crop to it.
- No r-universe build: needs a `GMOD/gmod.r-universe.dev` registry and the GitHub
  app on the org, which takes an admin.
- `jbrowse_features()`'s roxygen should say a VCF's `display` is
  `LinearVariantDisplay`: record settings under `records`, with `encoding`,
  `filter`, `heightMode`, `height`, `growMaxHeight` top-level; a top-level
  `labels` or `mark` does nothing. The size preset is `compactness` and
  `collapsed` now; a `displayMode` still lifts.
  `tests/testthat/test-alignments.R:620`, which expects `displayMode = "huge"`
  refused, must expect the error under `compactness`, the key the lift writes
  it to. Records color by SV class, and
  rows follow the band's layout.
