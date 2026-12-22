---
title: GWAS track
description:
  Preparing GWAS and LD files and configuring GWASTrack, GWASAdapter, and
  LinearManhattanDisplay
guide_category: Track types
---

A `GWASTrack` renders association results as a Manhattan plot. Most of the setup
is preparing a bgzipped, tabix-indexed BED-like file whose score column is in
-log₁₀(p) units (or set `scoreTransform` to convert). Add a PLINK `.ld` file to
color points by linkage disequilibrium to an index SNP. The plot is a
[mark display](/docs/config_guides/mark_display) whose default plot is a point
per SNP at its score, so its marks, scales, facets and rows all apply, and any
`FeatureTrack` can draw the same plot from one of its numeric columns — see
[any scored feature file](#any-scored-feature-file).

<Figure src="/img/gwas/manhattan.png" caption="A GWAS track as a Manhattan plot, each point a variant at its -log₁₀(p)."/>

## Preparing the GWAS file

`GWASAdapter` reads a bgzipped, tabix-indexed BED-like file with a `#`-prefixed
header row whose score column is in **-log₁₀(p) units**.
[`scoreTransform`](/docs/config/gwasadapter/#slot-scoretransform) converts a raw
p-value column (`negLog10`) or a natural-log one (`negLog10FromLn`, a Pan-UKBB
`ln P` column) at read time. The `name` column (4th BED field) is the SNP id LD
lookups key on; without it they fall back to `chr:bp` (1-based).

```text
#chrom  chromStart  chromEnd  name      neg_log_pvalue
chr1    109817590   109817591 rs4970383 1.234
chr1    110162459   110162460 rs4971059 7.891
```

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

A plot naming `r2` or `ld_role` joins each SNP's r² to the index SNP from the
`GWASAdapter`'s `ldAdapter`; swap in `PlinkLDTabixAdapter` for an indexed
`.ld.gz`. The first mark below colors every other point by r² in LocusZoom's
five bins, and the second draws the index SNP alone as a pink diamond on top.
The track menu's **LD → Color by LD to index SNP** makes the same pair of each
point mark of the plot, keeping its size, steps and the other marks, and
right-clicking a point pins it as the index
([](/docs/config/linearmanhattandisplay)):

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

The index is the highest-scoring SNP on screen when the plot first joins LD. To
open on one you choose, as a figure or a shared link does, give its position as
`indexSnp`, a 1-based `chr:bp`, on the track's entry in a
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
          "displaySnapshot": { "indexSnp": "2:191958656" }
        }
      ]
    }
  ]
}
```

## Several studies

To read one locus closely in a few studies, give each a separate `GWASTrack`
with the `ldAdapter` and marks above, so each has the axis its own peak needs.
Write the same `indexSnp` on each track's entry in the session spec, since
otherwise each track picks its own top hit and the colors refer to different
SNPs.

To compare many studies, stack them in one track. `MultiWiggleAdapter` takes a
`GWASAdapter` per study and names each with its `source`, and `rows` draws a row
per study. The rows share one axis, so a `symlog` scale keeps a weak peak
readable beside a strong one; its `constant` is the score below which the axis
stays close to linear, which keeps the noise low. The rule marks genome-wide
significance on every row. Leaving `rows` out overlays the studies instead:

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

**Create multi-row track...** in the track selector stacks the GWAS tracks you
select on the same `symlog` axis. It adds no significance line. If any of them
has the two LD marks from [the example above](#example), the stack is colored by
LD; other custom marks are not carried over.

A file with a p-value column per ancestry, as Pan-UKB writes, takes the same
form: list the file once per column, each entry with a different `scoreColumn`
and `source`.

A stack colors by LD too. Give each study's `GWASAdapter` an `ldAdapter`, the
same file for all or a panel per ancestry, and use the two LD marks from
[the example above](#example). The track has one index SNP, the top hit across
the studies with an `ldAdapter` or the `indexSnp` you write, and a study without
one draws grey.

## Any scored feature file

`LinearManhattanDisplay` is also a display of `FeatureTrack`, so a selection
scan, a QTL table or any BED-like file with a numeric column draws as a
Manhattan plot without a `GWASTrack` or a `GWASAdapter`. Name the display in the
track's `displays` (it is also offered under the track menu's **Display
types**), and its point mark's encoding sets what it reads:

- `encoding.y` — the column plotted as y. The default `score` is the BED score
  column (or what the adapter's `scoreColumn` rewrote it to); an explicit name
  reaches a raw column of the file. A feature with no finite value there is
  skipped.
- `encoding.color: { "field": "population" }` — gives each distinct value of a
  column a different color and draws a key of the values found. A value takes
  the same color in every region and session. Its
  [`scale.domain`](/docs/config/markcolor/#slot-scaledomain) is the order those
  values take, in the key and in the colors: the values it lists come first, in
  that order, and the rest follow sorted, and `scale.range` assigns them colors.

The track menu's **Edit marks...** edits both, and `encoding.size` is the point
diameter in px. A point stands at the middle of its window; `"mark": "rule"`
draws the window across its extent, `encoding.strokeWidth` px thick. Hovering a
point shows its locus and score, and names the SNP on a first line when
[`tooltip`](/docs/config/marktooltip) names its column (`"tooltip": "name"`).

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

## See also

- [](/docs/user_guides/gwas_track)
- [Variant track: Linkage disequilibrium (LD) display](/docs/config_guides/variant_track#linkage-disequilibrium-ld-display)
