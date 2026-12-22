---
title: Variant track
description: VCF variant display
guide_category: Track types
---

A variant track displays VCF records, one glyph per call, with one row per
sample under them when the VCF has genotypes, and a click opens a per-sample
genotype table. The track menu's **Display types** switches to marks, which join
each breakend to its mate. **Color by** buckets variants by SnpEff/VEP
consequence severity or SV type with one click, and **Color by → Field...**
colors by any record or INFO field (e.g. minor allele frequency).

<Figure caption="Variant track marking an SNV beside the alignment track evidence." src="/img/variant_with_pileup.png" />

## Display types

In a linear genome view, the track menu's **Display types** switches between:

- **Variant display**, the default: the records, and under them one row per
  sample, each variant at its genomic position, or, with **Layout → Genotype
  matrix**, in equal-width columns so shared haplotypes and runs of homozygosity
  show whatever the spacing. See the
  [sample rows guide](/docs/user_guides/multivariant_track)
- **Custom marks display** draws the variants as the marks you configure, and
  over an SV VCF joins each breakend to its mate with nothing configured. See
  [links](/docs/config_guides/mark_display#links)

For an LD heatmap, run PLINK over the genotypes and load its pairwise r² output
as a separate track, as in the
[linkage disequilibrium tutorial](/docs/tutorials/ld_human).

In a [circular view](/docs/user_guides/circular_view) the same track gives a
chord display, drawing breakends as chords across the ring.

## Variant widget

Clicking a variant opens a widget with a per-sample genotype table.

<Figure caption="Feature details panel for an SNV (C→T), with a per-sample genotype table in the SAMPLES section." src="/img/variant_panel.png" />

The SAMPLES section lists every sample's genotype (GT) and other per-sample
fields, with a plain-text or regex filter box per column. Type '1' in the
genotype filter to keep only samples with the first alternate allele (0|1 or
1|1). The [1000 Genomes SV tutorial](/docs/tutorials/sv_multisamples) filters a
trio's genotypes this way to check whether a call is inherited.

## Coloring variants

**Color by** in the track menu:

- **Consequence impact** buckets each variant by the severity of its most severe
  predicted consequence, read from SnpEff `ANN` or VEP `CSQ` in the INFO field:
  HIGH red, MODERATE orange, LOW yellow, MODIFIER grey
- **SV type** colors by structural-variant class, one fixed color per class;
  copy-number alleles count as a deletion (`<CN0>`), copy-number variable
  (`<CN1>`) or duplication (`<CN2>` and up)
- **Field...** takes a field name and colors by its value, one palette color per
  value, with a key: a record field such as `type` or `FILTER`, or a path into
  INFO such as `INFO.SVCLASS`

The presets draw a dismissable color key naming the classes present, and color
the genotype cells too, where
[consequence impact](/docs/user_guides/multivariant_track#coloring-by-consequence-impact-snpeffvep-annotations)
and [SV type](/docs/user_guides/multivariant_track#coloring-by-sv-type) list the
terms in each tier and the color per class.

For anything else, set the display's `encoding.color` to a
[jexl](/docs/config_guides/jexl) expression, with helpers for minor allele
frequency, missingness and consequence impact; see
[helper functions for jexl color expressions](/docs/config_guides/variant_track#helper-functions-for-jexl-color-expressions).

## See also

- [](/docs/user_guides/multivariant_track)
- [Structural variant visualization](/docs/user_guides/sv_visualization)
- [](/docs/user_guides/alignments_track)
- [](/docs/user_guides/gwas_track)
- [Variant track configuration](/docs/config_guides/variant_track)
- [](/docs/config_guides/customizing_feature_colors)
