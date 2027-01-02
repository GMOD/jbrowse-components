---
title: GWAS track
description:
  Preparing GWAS and LD files and configuring GWASTrack, GWASAdapter, and
  LinearManhattanDisplay
guide_category: Track types
---

A `GWASTrack` draws association results as a Manhattan plot, from a bgzipped,
tabix-indexed table:

```json addtrack
{
  "type": "GWASTrack",
  "trackId": "my_gwas",
  "name": "My GWAS",
  "assemblyNames": ["hg19"],
  "adapter": {
    "type": "GWASAdapter",
    "uri": "https://yourhost/results.sorted.txt.gz",
    "scoreColumn": "neg_log_pvalue"
  }
}
```

<Figure src="/img/gwas/manhattan.png" caption="A GWAS track as a Manhattan plot, each point a variant at its -log₁₀(p)."/>

- A PLINK `.ld` file adds [colors by linkage disequilibrium](#example) to an
  index SNP
- The plot is a [mark display](/docs/config_guides/mark_display) with a point
  per SNP at its score, so its marks, scales, facets and rows all apply
- A `FeatureTrack` can draw the same plot from
  [any numeric column](#any-scored-feature-file)

## Preparing the GWAS file

`GWASAdapter` reads a BED-like file with a `#`-prefixed header row:

```text
#chrom  chromStart  chromEnd  name      neg_log_pvalue
chr1    109817590   109817591 rs4970383 1.234
chr1    110162459   110162460 rs4971059 7.891
```

- The score column is in **-log₁₀(p) units**. For a raw p-value column set
  [`scoreTransform`](/docs/config/gwasadapter/#slot-scoretransform) to
  `negLog10`, and for a natural-log one, such as Pan-UKBB's `ln P`, to
  `negLog10FromLn`
- The fourth column, `name`, is the SNP id the LD file is matched on. A point
  whose id the LD file lacks takes the r² at its position, unless the ids show
  that it is a different variant.

Prefix the header so tabix skips it, then sort, bgzip and index:

```bash
sed '1s/^/#/' results.tsv | jbrowse sort-bed | bgzip > results.sorted.txt.gz
tabix -p bed results.sorted.txt.gz
```

`jbrowse sort-bed` is `sort -k1,1 -k2,2n` under `LC_ALL=C` with every `#` line
kept on top. A `.txt.gz` or `.txt.bgz` auto-detects as `GWASAdapter` in the Add
track dialog; another extension such as `.bed.gz` needs the adapter picked by
hand.

A table with one 1-based position column in place of `chromStart` and
`chromEnd`, as FinnGen writes, needs no conversion: index that column, here the
second, as both start and end.

```bash
tabix -s 1 -b 2 -e 2 results.sorted.txt.gz
```

## Preparing the LD file

LD data is PLINK's `--r2` table, from a binary fileset (`--bfile study`) or a
VCF (`--vcf study.vcf.gz`):

```bash
# "dprime" adds the D' column (DP)
plink --bfile study --r2 dprime with-freqs \
  --ld-window 99999 --ld-window-kb 1000 --ld-window-r2 0 \
  --out study
```

- **`--ld-window-r2 0`** keeps every pair; PLINK otherwise drops pairs below
  r²=0.2. The `--ld-window*` flags bound how far apart paired SNPs may be, so
  tune them to the span you want drawn
- **`dprime`** also switches r² to the haplotype-frequency estimate, so the R2
  column of a run with it and a run without it are two different statistics
- **This is PLINK 1.9**; plink2 replaced `--r2` with `--r2-phased` and
  `--r2-unphased`

A regional `study.ld` loads as-is with
[`PlinkLDAdapter`](/docs/config/plinkldadapter). For chromosome-scale or
genome-wide LD, bgzip and tabix it and use
[`PlinkLDTabixAdapter`](/docs/config/plinkldtabixadapter), which fetches only
the pairs in view; its page has the retab, `sort-bed` and `tabix` commands and
why the header is commented with `#`.

## Example

Points colored by r² to an index SNP, in LocusZoom's five bins, with the index
as a pink diamond. The `ldAdapter` gives each SNP two fields, `r2` and
`ld_role`, for the marks to read:

```json addtrack
{
  "type": "GWASTrack",
  "trackId": "sle_gwas",
  "name": "SLE GWAS",
  "assemblyNames": ["hg19"],
  "adapter": {
    "type": "GWASAdapter",
    "uri": "https://yourhost/sle.bed.gz",
    "scoreColumn": "neg_log_pvalue",
    "ldAdapter": {
      "type": "PlinkLDAdapter",
      "uri": "https://yourhost/sle.ld"
    }
  },
  "displayDefaults": {
    "marks": [
      {
        "mark": "point",
        "filter": [{ "field": "ld_role", "noneOf": ["index"] }],
        "encoding": {
          "y": "score",
          "color": {
            "field": "r2",
            "scale": {
              "type": "threshold",
              "domain": [0.2, 0.4, 0.6, 0.8],
              "range": ["#357ebd", "#46b8da", "#5cb85c", "#eea236", "#d43f3a"]
            },
            "legend": {
              "title": "r² to index SNP",
              "descending": true,
              "invalid": "No LD data"
            }
          }
        }
      },
      {
        "mark": "point",
        "filter": [{ "field": "ld_role", "equal": "index" }],
        "encoding": {
          "y": "score",
          "color": { "value": "#c951c9" },
          "shape": {
            "field": "ld_role",
            "scale": {
              "domain": ["index"],
              "range": ["diamond"],
              "names": ["Index SNP"]
            },
            "legend": { "title": "" }
          }
        }
      }
    ]
  }
}
```

<Figure caption="LD coloring at STAT4: the index SNP is the diamond, and the other points are colored by their r² to it." src="/img/gwas/locuszoom_ld.png" />

- For an indexed `.ld.gz`, use `PlinkLDTabixAdapter` as the `ldAdapter`
- **LD → Color by LD to index SNP** in the track menu writes the same two marks,
  keeping the point's size and any other marks
- The index is the highest-scoring SNP on screen when the plot first reads LD.
  Right-clicking a point makes it the index instead

To open on an index you choose, give its position as `indexSnp`, a 1-based
`chr:bp`, on the track's entry in a
[session spec](/docs/urlparams#advanced-track-configuration):

```json
{
  "views": [
    {
      "type": "LinearGenomeView",
      "assembly": "hg19",
      "loc": "2:191,700,000-192,400,000",
      "tracks": [
        {
          "trackId": "sle_gwas",
          "indexSnp": "2:191958656"
        }
      ]
    }
  ]
}
```

## Several studies

**To read one locus in a few studies**, give each a separate `GWASTrack` with
the `ldAdapter` and marks above, so each has the axis its peak needs.

Write the same `indexSnp` on each track's entry in the session spec, or
right-click a point and pick **Color all GWAS tracks by LD to...**. Otherwise
each track picks its own top hit, and the colors refer to different SNPs.

**To compare many studies**, stack them in one track, with a `GWASAdapter` per
study in a `MultiWiggleAdapter` and `rows` drawing a row per `source`:

```json addtrack
{
  "type": "GWASTrack",
  "trackId": "three_traits",
  "name": "BMI, type 2 diabetes and height",
  "assemblyNames": ["hg19"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "subadapters": [
      {
        "type": "GWASAdapter",
        "source": "BMI",
        "uri": "https://yourhost/bmi.bed.gz"
      },
      {
        "type": "GWASAdapter",
        "source": "Type 2 diabetes",
        "uri": "https://yourhost/t2d.bed.gz"
      },
      {
        "type": "GWASAdapter",
        "source": "Height",
        "uri": "https://yourhost/height.bed.gz"
      }
    ]
  },
  "displayDefaults": {
    "height": 360,
    "rows": "source",
    "encoding": {
      "y": {
        "scale": { "type": "symlog", "constant": 5 },
        "rules": [{ "value": 7.3, "label": "p = 5e-8" }]
      }
    },
    "marks": [
      { "mark": "point", "encoding": { "y": "score", "color": "source" } }
    ]
  }
}
```

- The rows share one axis, and `symlog` keeps a weak peak readable beside a
  strong one. Its `constant` is the score below which the axis stays close to
  linear, which keeps the noise low
- The rule marks genome-wide significance on every row
- Leaving `rows` out overlays the studies
- **A file with a p-value column per ancestry**, as Pan-UKB writes, is listed
  once per column, each entry with a different `scoreColumn` and `source`

**To color a stack by LD**, use the two LD marks from
[the example above](#example):

- Give each study's `GWASAdapter` an `ldAdapter`, the same file for all or a
  panel per ancestry. A study without one draws grey
- The track has one index SNP, the top hit across those studies or the
  `indexSnp` you write

**Create multi-row track...** in the track selector stacks the GWAS tracks you
select on the same `symlog` axis, with no significance line. The stack is
colored by LD if any of them has the two LD marks; other custom marks are left
out.

## Any scored feature file

A selection scan, a QTL table or any BED-like file with a numeric column draws
as a Manhattan plot on a `FeatureTrack`, with no `GWASTrack`. It is also under
the track menu's **Display types**:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "fst_scan",
  "name": "Fst scan",
  "uri": "https://yourhost/fst.bed.gz",
  "assemblyNames": ["hg38"],
  "displays": [
    {
      "type": "LinearManhattanDisplay",
      "marks": [
        {
          "mark": "point",
          "encoding": { "y": "fst", "color": "population" }
        }
      ],
      "encoding": { "y": { "rules": [0.25] } }
    }
  ]
}
```

- **`y`** is the column plotted. The default `score` is the BED score column, or
  the one the adapter's `scoreColumn` names. A feature with no finite value
  there is skipped
- **`color`** as a column name gives each of its values a color, with a key.
  [`scale.domain`](/docs/config/markcolor/#slot-scaledomain) orders the values
  and `scale.range` picks their colors
- **`size`** is the point's diameter in px. A point stands at the middle of its
  window, and `"mark": "rule"` draws the whole window instead, `strokeWidth` px
  thick
- **`"tooltip": "name"`** beside `marks` puts that column on the first line of
  the hover box

**Edit marks...** in the track menu edits all of these but the tooltip.

## See also

- [](/docs/user_guides/gwas_track)
- [Variant track: Linkage disequilibrium (LD) display](/docs/config_guides/variant_track#linkage-disequilibrium-ld-display)
