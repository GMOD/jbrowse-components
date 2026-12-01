---
name: r-export
description: The R script export — a view's tracks as ggjbrowse reader calls plus one jbrowse_stack() call; what each display exports, the settled decisions, and how to verify a change. Read before changing it.
audience: internal
kind: spec
---

# R script export

The linear genome view's **Export image...** dialog, set to **R**, downloads a
`.R` that redraws the view in R through
[ggjbrowse](https://github.com/GMOD/ggjbrowse), JBrowse's own engine in R
([TABLES.md](TABLES.md)):

- **In:** the view's open tracks and the regions on screen.
- **Out:** a short script: one ggjbrowse reader per track, `fig <-
  jbrowse_stack(...)`, `print(fig)`, `ggsave()`. It shows the figure when
  sourced (`source()` prints nothing without `print`) and writes `figure.png`
  under `Rscript`.

## What exports

| Display                   | Reader               | Adapters                                     |
| ------------------------- | -------------------- | -------------------------------------------- |
| `LinearBasicDisplay`      | `jbrowse_features`   | GFF3, GTF, BED (each plain or tabix), BigBed |
| `LinearVariantDisplay`    | `jbrowse_variants`   | VCF (plain or tabix)                         |
| `LinearWiggleDisplay`     | `jbrowse_wiggle`     | BigWig, multi-BigWig                         |
| `LinearAlignmentsDisplay` | `jbrowse_alignments` | BAM, CRAM                                    |

A `LinearVariantDisplay` drawing no genotype rows (`drawsGenotypeRows` false: a VCF
with no samples, a one-sample VCF with `genotypes.show` unset, or rows hidden)
reads through `jbrowse_features` instead, its `records` settings handed over
as the feature track's top-level ones (`recordsAsFeatureDisplay`), at the
height its records draw (`recordsAlone`), so an unwritten opening
height still reaches R. With the rows hidden it goes as `heightMode: 'fit'`,
since the band over hidden rows always fits its records into its height.

Any other display, a file opened from disk in jbrowse-web (a `blob:` URL R
cannot reach), and a setting ggjbrowse draws otherwise (a `mateRefName`
color) land in the script header.

## Settled decisions

- **ggjbrowse is the product; the export is a doorway to it.** R users start in
  R, and the browser already gives an instant figure (Export image, as SVG or
  PNG); what R adds happens in the user's own session. No in-browser R (webR)
  unless ggjbrowse users ask for it.
- **R is the point, not an implementation choice.** No Python or Vega-Lite
  output in its place; judge a change by whether the emitted script gets more
  useful inside R (a `geom_*` added, a theme, a joined table, patchwork), not by
  toolchain weight.
- **Readers plus one composing call.** The script holds no layers, scales or
  patchwork of its own: an earlier exporter spelled every panel out in
  TypeScript and drifted from ggjbrowse's own `autoplot()`. Composition lives in
  ggjbrowse (`jbrowse_stack`), once. The header shows how to restyle every band
  (`fig & ...`, since `+` reaches only the last) and how to take one apart;
  `rScriptRun.ci.test.ts` runs both.
- **The engine reads, from the config as written.** A display's written
  config (`getSnapshot`, defaults left out) goes to the reader's `display`
  argument, so a setting the browser gains needs no exporter change and the
  script spells out only what the user set. The exporter passes the adapter as
  a path where ggjbrowse would pick that adapter from the extension, and as its
  config, locations resolved, where the adapter has a setting (a BigBed's
  `aggregateField`, a multi-BigWig's subadapters) or a name hiding its format.
- **Mark displays are not exported.** They come back through an engine marks
  table built on `CoreGetEncodedLayers` / `markLayerRequest` and one generic
  `geom_jbrowse_marks()`, not a hand translator from a `LinearMarkDisplay` config
  to ggplot code.

## What the script has to hold

- **A feature track exports at the view's resolved `heightMode` and `height`**,
  since the written config omits the default `fit` and ggjbrowse's own default
  is `grow`.
- **Every reader takes the view's assembly**, so the engine reads each file
  under that file's spelling of a contig and every reader takes the view's
  canonical `locus`.
- **`width` is the view's pixels** (`bp / bpPerPx`), set once and passed to every
  reader, so labels, chevrons and BigWig zoom level resolve as the view did.
- **The figure is as tall as the view's bands and as wide as its pixels**
  (`jbrowse_height(fig)`, `jbrowse_width(fig)` at 96 px an inch): a 2,500 px view
  saved 10 inches wide drew its feature labels at 3 pt.
- **The script pins its ggjbrowse** (`GGJBROWSE_VERSION`) as a floor, since an
  exact match would stop every exported script the day ggjbrowse ships its next
  release. Bump it to a release whose engine fixes reach a figure, even with no
  reader argument changed.

## Verify a change

- `npx jest plugins/linear-genome-view/src/LinearGenomeView/rExport`.
  `rScriptRun.ci.test.ts` runs each emitted script under Rscript and skips
  without R and ggjbrowse, except under `REQUIRE_R=1` (the `R export` workflow).
- `readerSlots.test.ts` checks `READERS`, `SEQUENCE_ADAPTERS` and the table
  above against the committed schema.
- Drive the real app too, on the dev server
  ([DRIVING_THE_APP.md](DRIVING_THE_APP.md)), with `Rscript` on the download. The
  live path is where the normalized adapter config, aliases and `blob:` files
  differ from a fixture.
