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

## Tandem repeat records

A record that spells its alleles as repeat copies, VCF 4.5's `<CNV:TR>`, opens a
**Tandem repeat** card above its details, with one bar per allele, the copies
colored by type and the reference's length as a line. **By allele** starts on
the longest allele, and hovering a copy gives that allele's share of the
haplotypes. **By haplotype** draws one bar per haplotype and names it on hover.
Clicking a bar narrows the **Samples** card to the samples with that allele.
This track of the _LPA_ kringle IV type 2 repeat has a phased genotype for every
HPRC release 2 haplotype that spans it:

```json addtrack loc=chr6:160,616,002-160,646,753
{
  "trackId": "hprc_kiv2_copies_all",
  "name": "LPA KIV-2 copies by unit, all HPRC haplotypes",
  "uri": "https://jbrowse.org/demos/hprc/hprc_kiv2_copies_all.vcf.gz",
  "assemblyNames": ["hg38"]
}
```

<Figure caption="The KIV-2 record's Tandem repeat card, by haplotype: one bar per haplotype's array, longest first, the copies colored by repeat type." src="/img/pangenome/hprc_kiv2_copies.png" />

For an array of your own, cut your graph to a GFA whose W lines are the
haplotypes' walks across the array and some sequence on both sides of it, which
is where the script finds the array's ends in each walk.
[`tandem-repeat-vcf.mjs`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/tandem-repeat-vcf.mjs)
splits each walk into copies and groups them into units:

```bash
# array.bed names the array on the reference: chrom, start, end, name.
# --name picks the row by that fourth column, so the two must match
node tandem-repeat-vcf.mjs array.gfa --bed array.bed --name MYREPEAT > array.vcf
```

### TRGT genotypes

[TRGT](https://github.com/PacificBiosciences/trgt) genotypes tandem repeats from
PacBio HiFi reads, and its VCF loads as any other. Run it once per sample and
join the samples with `trgt merge`:

```bash
# one run per sample: HiFi reads aligned to GRCh38, and the repeat catalogue
trgt genotype --genome GRCh38.fa --reads sample.bam \
  --repeats repeats.bed --output-prefix sample
# genotype writes its VCF unsorted, and merge reads sorted, indexed input
bcftools sort -Oz -o sample.sorted.vcf.gz sample.vcf.gz
bcftools index -t sample.sorted.vcf.gz
trgt merge --vcf *.sorted.vcf.gz --genome GRCh38.fa --output-type z --output merged.vcf.gz
```

TRGT writes each allele as its full sequence.
[`trgt-to-cnv-tr.mjs`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/trgt-to-cnv-tr.mjs)
rewrites the alleles as `<CNV:TR>` copies, so the card draws them as bars:

```bash
node trgt-to-cnv-tr.mjs merged.vcf.gz > repeats.vcf
```

[Sort, bgzip and index](/docs/quickstart_web#vcf) the output before adding it.
PacBio's published calls at the _ABCA7_ VNTR
([Dolzhenko et al. 2024](https://doi.org/10.1038/s41587-023-02057-3)), rewritten
this way, load as this track:

```json addtrack loc=chr19:1,049,000-1,050,500
{
  "trackId": "hprc_abca7_cnvtr",
  "name": "TRGT alleles at ABCA7 as repeat records, 94 HPRC samples",
  "uri": "https://jbrowse.org/demos/hprc/hprc_abca7_cnvtr.vcf.gz",
  "assemblyNames": ["hg38"]
}
```

<Figure caption="The ABCA7 VNTR's Tandem repeat card, by allele, longest first. The thin vertical line is GRCh38's length." src="/img/pangenome/hprc_abca7_tandem_repeat_alleles.png" />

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
