---
title: Variant track
description: VCF variant track config, SVTYPE coloring, and sample rows
guide_category: Track types
---

A `VariantTrack` with a `VcfTabixAdapter` handles single- and multi-sample VCFs.
Color variants with a `jexl:` expression on the display's `encoding.color`; a
multi-sample VCF draws its genotypes as rows under the records, and an LD track
draws a cohort's linkage.

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "my_track",
  "name": "My Variants",
  "assemblyNames": ["hg19"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://yourhost/file.vcf.gz"
  }
}
```

The `uri` shorthand resolves a sibling `.tbi`; add `"csi": true` for a `.csi`
([the `uri` shorthand](/docs/config_guides/file_types#the-uri-shorthand)).

## Coloring variants

`encoding.color` takes a `jexl:` expression over the record. INFO fields parse
as arrays, so `feature.INFO.SVTYPE[0]` is the first value; the
[cookbook](/docs/cookbook#variant-tracks) has the SV-type lookup table and a
`filter` example.

### Helper functions for jexl color expressions

The variants plugin registers these for `encoding.color` and `filter`:

<!-- BEGIN GENERATED JEXL_CATEGORY variant-functions -->

```jexl
jexl: maf(feature) // minor allele frequency over the called alleles
jexl: missingness(feature) // fraction of alleles with no call, so ./1 counts half
jexl: impact(feature) // HIGH, MODERATE, LOW or MODIFIER, from SnpEff ANN / VEP CSQ
jexl: consequence(feature) // e.g. missense_variant, from the same annotation — the MOST SEVERE one alone
jexl: 'missense_variant' in consequences(feature) // every consequence term on the record, across all transcripts (bcftools INFO/CSQ ~ "missense_variant")
jexl: impactColor(feature) // the color `encoding: { color: 'impact' }` paints the variant's most severe tier
jexl: alleleLength(feature) >= 50 // longest allele in bp, so an insertion is not measured by its reference span
jexl: svType(feature) == 'DEL' // SV class, read off a symbolic ALT before falling back to INFO/SVTYPE (bcftools INFO/SVTYPE)
jexl: nAlt(feature) == 1 // ALT alleles the record declares, i.e. biallelic-only (bcftools N_ALT)
jexl: genotypeCount(feature, 'het') > 0 // samples in a genotype class — ref, alt, hom, het or mis (bcftools N_PASS(GT="het"))
```

<!-- END GENERATED JEXL_CATEGORY variant-functions -->

With those functions available, a track colors by allele frequency with no
preprocessing. A `jexl:` expression as the `encoding.color` object's `field`
computes the value, and a `threshold` scale bins it, with a key naming each bin:

```json addtrack
{
  "trackId": "my_maf_track",
  "name": "Variants colored by allele frequency",
  "uri": "https://yourhost/file.vcf.gz",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "encoding": {
      "color": {
        "field": "jexl:maf(feature)",
        "scale": {
          "type": "threshold",
          "domain": [0.01, 0.05],
          "range": ["#ccc", "#74a9cf", "#045a8d"]
        },
        "legend": { "title": "Minor allele frequency" }
      }
    }
  }
}
```

<Figure src="/img/config_guides/variant_maf_color.png" caption="SNVs over IGF1 in a canid cohort, the records and the genotype cells shaded by minor allele frequency through a threshold scale, with its key."/>

## Variant display configuration

`LinearVariantDisplay` draws the records as a feature track does and, under
them, a multi-sample VCF's genotypes, one row per sample, each variant at its
genomic position or, with `variantLayout: 'columns'`, in equal-width columns.
Preset its slots in a `displays` array; they are listed on
[](/docs/config/linearvariantdisplay).

### Configuring default display settings

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "diversity_panel",
  "name": "Diversity Panel",
  "uri": "https://yourhost/diversity.vcf.gz",
  "assemblyNames": ["hg38"],
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "genotypes": { "reference": { "show": true } },
      "filter": [{ "field": "minorAlleleFrequency", "gte": 0.05 }],
      "rows": { "field": "sample", "axis": { "labels": true } }
    }
  ]
}
```

- **`genotypes.reference.show`** on paints reference alleles too; off (the
  default) leaves the row solid gray with only ALT alleles on top, which keeps
  overlapping variants readable
- **`rows.field`** is `sample` (one row per sample, darker for homozygous) or
  `haplotype` (one row per phased haplotype, named `<sample> HP1`,
  `<sample> HP2`, counting from 1). Each haplotype row is matched to its
  sample's name, so the rest of `rows` applies in both modes
- **`filter`** is a list of [field tests](/docs/config/fieldpredicate):
  `minorAlleleFrequency` with `gte` hides variants below an allele-frequency
  floor, `missingness` with `lte` hides those above a no-call ceiling, and a
  `jexl:` string is an expression a variant must pass

### Coloring cells by the variant

`encoding.color` paints every cell with an alt allele by the variant itself. A
`value`, a CSS color or a jexl expression, paints every alt cell of a variant,
the [helper functions](#helper-functions-for-jexl-color-expressions) included. A
`field` gives each of its values a color, with a key. Three fields are the track
menu's **Color by** presets: `impact` for
[consequence impact](/docs/user_guides/multivariant_track#coloring-by-consequence-impact-snpeffvep-annotations),
`svType` for [SV type](/docs/user_guides/multivariant_track#coloring-by-sv-type)
and `phaseSet` for the phase set in phased mode. Any other field is read off the
record, such as `INFO.CLNSIG` or `QUAL`, and a variant with no value keeps the
default alt color.

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "diversity_panel",
  "name": "Diversity Panel",
  "uri": "https://yourhost/diversity.vcf.gz",
  "assemblyNames": ["hg38"],
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "encoding": { "color": "impact" }
    }
  ]
}
```

A number cuts into ranges with a `threshold` scale: `scale.domain` lists the cut
points and `scale.range` one color per range, one more than the cuts. Allele
frequency split into ultra-rare, rare, low-frequency and common:

```json
"displays": [
  {
    "type": "LinearVariantDisplay",
    "encoding": {
      "color": {
        "field": "INFO.AF",
        "scale": {
          "type": "threshold",
          "domain": [0.001, 0.01, 0.05],
          "range": ["#b2182b", "#ef8a62", "#67a9cf", "#2166ac"]
        }
      }
    }
  }
]
```

### Auto-coloring samples by metadata

Point the adapter's `samplesTsvLocation` at a TSV whose first column holds the
VCF sample names, under a header cell JBrowse does not read, with any further
columns as metadata:

```tsv
name	population	region	phenotype
SAMPLE001	EUR	Western	case
SAMPLE002	AFR	Eastern	control
SAMPLE003	EUR	Western	control
SAMPLE004	EAS	Pacific	case
```

`rows.color` on the display names one of those columns, and each distinct value
gets a different palette color:

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "population_vcf",
  "name": "Population VCF",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "VcfTabixAdapter",
    "uri": "https://yourhost/samples.vcf.gz",
    "samplesTsvLocation": {
      "uri": "https://yourhost/sample_metadata.tsv"
    }
  },
  "displays": [
    {
      "type": "LinearVariantDisplay",
      "rows": { "color": "population" }
    }
  ]
}
```

<Figure src="/img/config_guides/variant_rows_color.png" caption="The same callset with `rows.color` naming a column of the samples table. The strip beside the genotype rows colors each sample by body size."/>

- **A column `rows.color` names that the TSV lacks** logs a console warning and
  skips the coloring
- **Sample names match exactly.** A TSV matching some of the VCF's samples draws
  those and reports the ones it dropped; one matching none fails the track. The
  usual cause is a prefixed or suffixed id, `1000GP_HG00096` against a header
  naming `HG00096`
- **A blank cell is no value** for that sample
- **A `label` column names each sample's row and a `color` column colors it.**
  `sampleName`, `HP` and `sole` are fields the display writes on its haplotype
  rows, so a column by one of those names is ignored, with a warning

## Linkage disequilibrium (LD) display

JBrowse draws a triangular heatmap of pairwise r² (or D') between variants, read
from a table PLINK writes. Compute it over a single population panel: r² is a
correlation across the samples in the file, so a pooled multi-population callset
averages the block away.

<Figure src="/img/ld/lct_haploblock.png" caption="An LD triangle of pairwise r² at LCT/MCM6 over the haplotype matrix it summarises."/>

An `LDTrack` draws the table. `PlinkLDAdapter` reads a plain `.ld`;
`PlinkLDTabixAdapter` reads a bgzipped, tabix-indexed `.ld.gz` and fetches only
the visible region. Filtering by allele frequency, Hardy-Weinberg or call rate
happens in `plink` when it writes the table. The
[GWAS track guide](/docs/config_guides/gwas_track#preparing-the-ld-file) has the
`plink` command, and the same file drives LD coloring on a GWAS track.

```json addtrack
{
  "trackId": "ld_plink",
  "name": "Linkage disequilibrium",
  "uri": "https://yourhost/study.ld.gz",
  "assemblyNames": ["hg38"]
}
```

### Which metric, and how far to thin

[`encoding.color.field`](/docs/config/ldcolor/#slot-field) switches between two
reads of the same block, `r2` on a red ramp and `dprime` on a blue one unless
`encoding.color.scale.scheme` names another:

- **D'** measures whether recombination has been seen between two markers, so it
  saturates near 1 wherever no recombinant haplotype has turned up. It recovers
  where crossing over stops, which finds an inversion's breakpoints
- **r²** measures how well one marker predicts the other, which also requires
  the two to be at similar frequency, so it draws the sharper boundary. It shows
  whether one marker can stand in for another

A `threshold` scale cuts the statistic into intervals, each one color. These are
LocusZoom's r² bins, the ones a GWAS track colors its points by
([](/docs/config_guides/gwas_track)), so a triangle under a Manhattan plot
shares its key:

```json addtrack
{
  "trackId": "ld_plink_bins",
  "name": "Linkage disequilibrium, r² bins",
  "uri": "https://yourhost/study.ld.gz",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "encoding": {
      "color": {
        "field": "r2",
        "scale": {
          "type": "threshold",
          "domain": ["0.2", "0.4", "0.6", "0.8"],
          "range": ["#357ebd", "#46b8da", "#5cb85c", "#eea236", "#d43f3a"]
        },
        "legend": { "descending": true }
      }
    }
  }
}
```

Clicking a cell makes its SNP the index SNP: its row and column of the triangle
light up, its LD to every other variant. Click empty space, or use **Clear index
SNP** in the track menu, to clear it.

Thinning is set by plink's `--maf` when the table is written, reducing the dense
callset to the common, block-tagging variants. A `--maf` high enough to remove
the tagging variants themselves makes the block fade. Several haplotypes at one
locus fragment the block too, since no single pair of biallelic markers tags
them all, so a soft sweep reads patchier than its strength suggests.

## See also

- [](/docs/user_guides/variant_track)
- [](/docs/user_guides/multivariant_track)
- [Structural variant visualization](/docs/user_guides/sv_visualization)
