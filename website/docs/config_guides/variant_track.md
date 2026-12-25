---
title: Variant track
description: VCF variant track config, SVTYPE coloring, and sample rows
guide_category: Track types
---

A `VariantTrack` draws the records of a VCF, and under them a multi-sample VCF's
genotypes, one row per sample:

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

- The index is the `.tbi` beside the file. Add `"csi": true` for a `.csi`
  ([the `uri` shorthand](/docs/config_guides/file_types#the-uri-shorthand))
- A BCF with its `.csi` opens through [`BcfAdapter`](/docs/config/bcfadapter)

## Coloring variants

`encoding.color` names a field, and each of its values takes a color, with a
key:

```json addtrack
{
  "type": "VariantTrack",
  "trackId": "diversity_panel_impact",
  "name": "Diversity Panel, by impact",
  "uri": "https://yourhost/diversity.vcf.gz",
  "assemblyNames": ["hg38"],
  "displayDefaults": { "encoding": { "color": "impact" } }
}
```

<Figure caption="1000 Genomes records and genotypes colored by SnpEff consequence impact." src="/img/variants/consequence_impact_1000g.png" />

| `encoding.color`          | Colors by                                                                                                                                       |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `"impact"`                | [consequence impact](/docs/user_guides/multivariant_track#coloring-by-consequence-impact-snpeffvep-annotations), from SnpEff or VEP annotations |
| `"svType"`                | [SV type](/docs/user_guides/multivariant_track#coloring-by-sv-type)                                                                             |
| `"phaseSet"`              | the phase set, on the genotype cells under `"rows": "haplotype"`                                                                                |
| `"INFO.CLNSIG"`, `"QUAL"` | any other field of the record                                                                                                                   |
| `{ "value": "jexl:…" }`   | a jexl expression returning a color, or one CSS color                                                                                           |

### Coloring cells by the variant

The records and the genotype cells share the one color. A cell with an alt
allele takes its variant's color, lighter for a heterozygote, and a variant with
no value keeps the default alt color.

### Coloring by a number

A number cuts into ranges with a `threshold` scale, one color more than the cuts
in `scale.domain`. Allele frequency split into ultra-rare, rare, low-frequency
and common:

```json
"displayDefaults": {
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
```

### Helper functions for jexl color expressions

These work in `encoding.color` and `filter`. In a jexl expression an INFO field
is an array, so `feature.INFO.SVTYPE[0]` is its first value:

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

A `jexl:` expression as the color's `field` computes the value a scale reads, so
a VCF with no `AF` can still color by allele frequency:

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

[](/docs/config/linearvariantdisplay) lists every setting.

### Configuring default display settings

A panel with reference alleles drawn, variants under 5% hidden and the sample
names shown:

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

- **`genotypes.reference.show`**, off by default, draws each reference call as a
  cell. Off, a row is solid gray with the alt alleles on top, which keeps
  overlapping variants readable
- **`rows.field`** is `sample`, or `haplotype` for one row per phased haplotype,
  named `<sample> HP1`, `<sample> HP2` and so on. The rest of `rows` still goes
  by the sample's name
- **`filter`** is a list of [field tests](/docs/config/fieldpredicate).
  `minorAlleleFrequency` with `gte` sets an allele-frequency floor,
  `missingness` with `lte` a no-call ceiling, and a `jexl:` string is an
  expression a variant must pass
- **`variantLayout`** set to `columns` draws the variants in equal-width
  columns, where the default places each at its genomic position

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

`rows.color` names one of those columns, and each distinct value gets a color:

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

An `LDTrack` draws a triangle of pairwise r² (or D') between variants, from a
table PLINK writes:

```json addtrack
{
  "trackId": "ld_plink",
  "name": "Linkage disequilibrium",
  "uri": "https://yourhost/study.ld.gz",
  "assemblyNames": ["hg38"]
}
```

<Figure src="/img/ld/lct_haploblock.png" caption="An LD triangle of pairwise r² at LCT/MCM6 over the haplotype matrix it summarises."/>

- **The `plink` command** is in the
  [GWAS track guide](/docs/config_guides/gwas_track#preparing-the-ld-file), and
  the same file colors a GWAS track by LD
- **Use one population.** r² is a correlation across the samples in the file, so
  a pooled callset averages the block away
- **Two adapters**: `PlinkLDTabixAdapter` for a bgzipped, tabix-indexed
  `.ld.gz`, which fetches the region in view, and `PlinkLDAdapter` for a plain
  `.ld`
- **Filters** on allele frequency, Hardy-Weinberg or call rate are `plink`
  options, applied when it writes the table

### Which metric, and how far to thin

[`encoding.color`](/docs/config/ldcolor/#slot-field) is `r2`, on a red ramp, or
`dprime`, on a blue one:

- **D'** measures whether recombination has been seen between two markers, so it
  saturates near 1 wherever no recombinant haplotype has turned up. It recovers
  where crossing over stops, which finds an inversion's breakpoints
- **r²** measures how well one marker predicts the other, which also requires
  the two to be at similar frequency, so it draws the sharper boundary. It shows
  whether one marker can stand in for another

A `threshold` scale gives each interval one color. With LocusZoom's r² bins, a
triangle under a [Manhattan plot](/docs/config_guides/gwas_track#example) shares
its key:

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

Clicking a cell makes its SNP the index SNP and lights up its LD to every other
variant. Click empty space, or use **Clear index SNP** in the track menu, to
clear it.

Two things make a block fainter than the linkage behind it:

- **`--maf`**, plink's option for thinning a dense callset to common variants,
  set high enough to remove the ones that tag the block
- **Several haplotypes at one locus**, since no single pair of biallelic markers
  tags them all, so a soft sweep looks patchier than its strength suggests

## See also

- [](/docs/user_guides/variant_track)
- [](/docs/user_guides/multivariant_track)
- [Structural variant visualization](/docs/user_guides/sv_visualization)
