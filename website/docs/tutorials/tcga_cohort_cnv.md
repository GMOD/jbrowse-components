---
title: CNV cohort (TCGA)
description:
  Draw a cohort's copy number with one row per tumor, cluster the rows, and plot
  how often each region is gained or lost in each subtype
guide_category: Tutorials
tutorial_category: Copy number
---

Tumors from different patients tend to gain and lose the same stretches of the
genome, and the stretches most of them share are the ones likely to matter. With
one row per tumor, a shared event is a vertical stripe. We draw the copy number
of the TCGA breast cancers this way and find which stripes belong to which
subtype.

<Figure caption="How often each region is gained (red, up) or lost (blue, down), above the copy number of every tumor, one row each. Rows are clustered by profile." src="/img/tcga/cohort_cnv_genome.png" />

## Prerequisites

- a JBrowse 2 instance to add tracks to (see the
  [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop)) and the
  [JBrowse CLI](/docs/cli)

<!-- BEGIN GENERATED TUTORIAL_INSTALL jbrowse-cli,htslib,node -->

```bash
# Debian/Ubuntu
sudo apt install tabix nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge htslib nodejs
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL jbrowse-cli,htslib,node -->

## The data

TCGA-BRCA, from the GDC's open-access **Masked Copy Number Segment** files
(Affymetrix SNP 6.0, harmonized to GRCh38), so no dbGaP application or token is
needed.

You don't need these files to follow the page: the track configs below read the
hosted results. The [build script](#reproduce-it-end-to-end) fetches them to
rebuild those results. [Use your own cohort](#use-your-own-cohort) covers your
own calls.

| What it is                                                                              | File                                      |
| --------------------------------------------------------------------------------------- | ----------------------------------------- |
| Primary-tumor segment calls, queried and downloaded through the GDC API                 | [files](https://api.gdc.cancer.gov/files) |
| Per-tumor clinical annotation, from harmonized case fields and each case's clinical XML | [cases](https://api.gdc.cancer.gov/cases) |

## Load the segments into JBrowse

We'll start by adding the assembly. The hosted FASTA names its contigs `1`, `2`,
... and the BED uses `chr1`, so we pass the alias file to map one onto the
other.

```json addassembly genome=hg38
{
  "name": "hg38",
  "uri": "https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz",
  "refNameAliases": {
    "uri": "https://s3.amazonaws.com/jbrowse.org/genomes/GRCh38/hg38_aliases.txt"
  },
  "cytobands": "https://jbrowse.org/genomes/GRCh38/cytoBand.txt"
}
```

The gene-level figures put NCBI's MANE transcripts above the segments, one per
gene, labelled by gene symbol:

```json addtrack
{
  "trackId": "MANE.GRCh38.v1.4.refseq",
  "name": "MANE 1.4 (w/ RefSeq IDs)",
  "uri": "https://jbrowse.org/genomes/GRCh38/mane/MANE.GRCh38.v1.4.refseq.bb",
  "assemblyNames": ["hg38"],
  "displayDefaults": {
    "labels": { "description": "geneSymbol" }
  }
}
```

The segment BED holds one copy-number call per line, with a `#`-prefixed header
naming the columns past `end`.
[Reproduce it end to end](#reproduce-it-end-to-end) builds it from the GDC.

```text
#chrom  start     end        name    sample             segmean
chr1    3301764   30796057   +0.15   TCGA-3C-AAAU-01A   0.1480
chr1    3301764   7589655    -0.98   TCGA-3C-AALI-01A   -0.9761
```

`sample` is a TCGA barcode, and the display gives each barcode a row; `segmean`
is log2 of the tumor's copy number over 2, and the display colors the segments
by it.

The segments themselves are a `FeatureTrack` whose
`LinearMultiRowFeatureDisplay` holds the row and color settings:

```json addtrack config=test_data/tcga_cnv/config.json loc=chr17:39,000,000-40,500,000
{
  "type": "FeatureTrack",
  "trackId": "tcga_brca_cnv",
  "name": "TCGA-BRCA copy number (primary tumors)",
  "assemblyNames": ["hg38"],
  "category": ["TCGA"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "https://jbrowse.org/demos/tcga/tcga_brca_cnv.bed.gz",
    "csi": true
  },
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "height": 700,
      "rows": "sample",
      "encoding": {
        "color": {
          "field": "segmean",
          "scale": {
            "type": "threshold",
            "domain": [-1, -0.3, 0.3, 1],
            "range": ["#2166ac", "#92c5de", "#f7f7f7", "#f4a582", "#b2182b"],
            "names": [
              "Deep loss (log2 < -1)",
              "Loss",
              "Balanced",
              "Gain",
              "Amplification (log2 > 1)"
            ]
          },
          "legend": { "title": "Copy number (log2)" }
        }
      }
    }
  ]
}
```

The display divides its
[`height`](/docs/config/linearmultirowfeaturedisplay/#slot-height) among the
rows, so each tumor is a thin row. In
[grammar-of-graphics](/docs/config_guides/mark_display) terms, two settings draw
the rows and colors:

- [`rows`](/docs/config/linearmultirowfeaturedisplay/#slot-rows) assigns one
  labeled row per value of `sample`
- [`encoding.color`](/docs/config/featureencoding/#slot-color) is a `threshold`
  color scale on `segmean`, since this BED has no `itemRgb`: the four cuts in
  `scale.domain` open five intervals, `scale.range` gives each a color on a
  diverging blue-to-red scale, and `scale.names` names each interval in the key

## Cluster tumors by copy-number profile

Go to _ERBB2_ at `17:39,000,000-40,500,000`.

Choose **Clustering → Cluster rows by similarity...** in the track menu (see
[](/docs/user_guides/clustering)). JBrowse averages `segmean` across each bin in
view and sorts the rows into blocks with a shared copy-number profile, which
gathers the tumors amplified at _ERBB2_ into one band.

<Video src="/media/tcga/cohort_cnv_clustering.mp4" caption="The ERBB2 window clustered from the track menu." />

<Figure caption="Chromosome 17, one row per tumor, clustered on the ERBB2 window: the amplified group peaks in a narrow spike at ERBB2, while the groups below gain or lose whole arms." src="/img/tcga/cohort_cnv_erbb2.png" maxHeight="65vh" />

## Add a track of gain and loss frequency {#add-a-recurrence-track}

Each 100 kb bin of `tcga_brca_cnv_recurrence.bedGraph.gz` has the percent of the
cohort gained and the percent lost, on the same log2 cutoffs the stack colors by
(gain at or above 0.3, loss at or below -0.3):

```text
#chrom  start      end        gain   loss
chr1    204700000  204800000  58.88  -0.36
chr8    127600000  127800000  49.73  -0.91
chr16   89200000   89300000   3.26   -46.38
```

`BedGraphTabixAdapter` reads every column past `end` as a separate signal. Loss
is written negative, so with a `threshold` color scale with no `scale.domain`,
which cuts at the default `origin` of 0, JBrowse draws gains up in one color and
losses down in the other.

```json addtrack
{
  "type": "QuantitativeTrack",
  "trackId": "tcga_brca_cnv_recurrence",
  "name": "TCGA-BRCA recurrence (% of tumors)",
  "assemblyNames": ["hg38"],
  "category": ["TCGA"],
  "adapter": {
    "type": "BedGraphTabixAdapter",
    "uri": "https://jbrowse.org/demos/tcga/tcga_brca_cnv_recurrence.bedGraph.gz",
    "csi": true
  },
  "displayDefaults": {
    "height": 120,
    "encoding": {
      "y": { "scale": { "domainMin": -100, "domainMax": 100 } },
      "color": {
        "scale": { "type": "threshold", "range": ["#2166ac", "#b2182b"] }
      }
    }
  }
}
```

`encoding.y`'s `domainMin` and `domainMax`
([display options](/docs/config_guides/quantitative_track#display-options)) pin
the axis, so a bar means the same fraction wherever you navigate. Drag the track
above the stack, so that each peak sits over a stripe, as in the figure at the
top of the page. 1q and 8q are gained most often and 16q is lost most often.
_ERBB2_ is the narrow peak on 17q.

## Split gain and loss frequency by clinical group {#split-the-recurrence-by-clinical-group}

`cnv_recurrence.py --groups` runs the same tally once per value of a clinical
column, such as tumor subtype, and writes a gain and a loss column per group:

<!-- from: scripts/build_tcga_cohort_cnv.sh -->

```bash
curl -fO https://jbrowse.org/demos/tcga/tcga_brca_cnv.bed.gz
curl -fO https://jbrowse.org/demos/tcga/tcga_brca_clinical.tsv
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/cnv_recurrence.py
python3 cnv_recurrence.py tcga_brca_cnv.bed.gz by_subtype.bedGraph \
  --groups tcga_brca_clinical.tsv:subtype --min-group 20
```

Compress and index the result to load it as a track:

```bash
bgzip by_subtype.bedGraph
tabix -C -p bed by_subtype.bedGraph.gz
```

The config below reads our hosted copy of that file.

The `--groups` file is the clinical TSV that
[`tcga_clinical_tsv.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/tcga_clinical_tsv.py)
writes. Three receptor subtypes and the `unknown` tumors give eight signals,
each named for its group and direction, with losses below zero. We'll draw them
on a [mark display](/docs/config_guides/mark_display), where a `mark` is the
shape drawn (here a bar) and `rows` assigns one row per subtype, with its gain
above the line and its loss below. A `formula` step takes the subtype from each
signal's column name:

```json addtrack config=test_data/tcga_cnv/config.json
{
  "type": "MultiQuantitativeTrack",
  "trackId": "tcga_brca_cnv_recurrence_by_subtype",
  "name": "TCGA-BRCA recurrence by receptor subtype",
  "assemblyNames": ["hg38"],
  "category": ["TCGA"],
  "adapter": {
    "type": "BedGraphTabixAdapter",
    "uri": "https://jbrowse.org/demos/tcga/tcga_brca_cnv_recurrence_by_subtype.bedGraph.gz",
    "csi": true
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "height": 500,
      "transform": [
        {
          "type": "formula",
          "expr": "jexl:replace(replace(feature.source, ' gain', ''), ' loss', '')",
          "as": "subtype"
        }
      ],
      "rows": {
        "field": "subtype",
        "sort": ["HR+/HER2-", "HER2+", "triple-negative", "unknown"]
      },
      "encoding": {
        "y": {
          "scale": { "domainMin": -70, "domainMax": 70 },
          "axis": { "title": "% of tumors" }
        }
      },
      "marks": [
        {
          "mark": "bar",
          "encoding": {
            "y": "score",
            "color": {
              "field": "score",
              "scale": {
                "type": "threshold",
                "domain": [0],
                "range": ["#2166ac", "#b2182b"],
                "names": ["loss", "gain"]
              },
              "legend": { "title": "Copy number call" }
            }
          }
        }
      ]
    }
  ]
}
```

On a track already open:

- **Display types → Custom marks display** draws one row per column.
- **Advanced → Edit plot...** adds the `formula` step and the rows.

The bottom row is the tumors with no resolved subtype.

<Figure caption="Gain and loss frequency per 100 kb, one row per receptor subtype. HER2+ peaks at ERBB2, HR+/HER2- has the most 16q loss, and triple-negative has the most 5q loss." src="/img/tcga/cohort_cnv_recurrence_subtype.png" />

Two options adjust the split:

- `--min-group` sets how many tumors a subtype needs to be plotted, and the
  script names each group it dropped.
- `--groups` takes any other column for a different split. `subtype` and
  `histology` are breast specific. `stage` also works on other projects whose
  cases have an AJCC stage, such as `TCGA-LUAD`.

## Use your own cohort

Any caller that writes per-sample segments works. Reshape its output into a BED
with one segment per line, a sample column and a numeric column to color by:

```text
#chrom  start      end        name   sample    segmean
chr1    1000000    2500000    +0.42  tumor_01  0.42
chr1    1000000    8000000    -0.75  tumor_02  -0.75
chr8    127000000  128500000  +1.30  tumor_01  1.30
```

Concatenate the per-sample files with the sample name added as a column:

- [CNVkit](https://cnvkit.readthedocs.io/) `.call.cns` files have a `log2`
  column to use as `segmean`.
- ASCAT and
  [PURPLE](https://github.com/hartwigmedical/hmftools/tree/master/purple) report
  absolute copy number, so write log2(copy number / 2), with a fixed low value
  such as -5 for zero copies.
- BED starts are 0-based, so subtract 1 from a caller's 1-based starts.

Sort, compress and index the result:

```bash
jbrowse sort-bed cohort.bed | bgzip > cohort.bed.gz
tabix -C -p bed cohort.bed.gz
```

Add the segment track config from
[Load the segments into JBrowse](#load-the-segments-into-jbrowse) with a new
`trackId` and `uri` set to `cohort.bed.gz`.

## Reproduce it end to end

One script builds every file above for any project id,
[`build_tcga_cohort_cnv.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_tcga_cohort_cnv.sh):

- Asks the GDC for the project's open-access **Masked Copy Number Segment**
  files (Affymetrix SNP 6.0, GRCh38, germline CNV probes removed), which need no
  dbGaP application, from primary tumors only, so the matched normals stay out
  of the stack.
- Keeps one file per tumor barcode, so a tumor run twice on the array does not
  draw two overlapping sets of segments in one row.
- Joins every tumor's segments into one BED with the barcode as `sample`, adding
  `chr` to the contig names and moving the 1-based `.seg` starts to BED's
  0-based ones. `Segment_Mean` passes through unchanged, so each row's color is
  that log2 value.
- [`cnv_recurrence.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/cnv_recurrence.py)
  tallies the gained and lost share of the cohort per 100 kb bin, pooled and per
  clinical group. A tumor counts in a bin when its segment covers the bin's
  midpoint. Bins where fewer than half the tumors have any call are left out, so
  a gap in the track is missing data.

The script needs `curl`, `python3`, `node`, and `bgzip` + `tabix` from
[htslib](http://www.htslib.org/), which on Debian/Ubuntu is
`apt install curl python3 nodejs tabix`.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_tcga_cohort_cnv.sh
bash build_tcga_cohort_cnv.sh TCGA-BRCA 20 # 20 tumors, to test the pipeline
bash build_tcga_cohort_cnv.sh TCGA-BRCA    # the full cohort, ~20 minutes
npx --yes serve jbrowse2                   # then open the printed URL
```

The script writes a `jbrowse2/` opening on _ERBB2_. For another project, give
its id, 0 for all its tumors, and a clinical column to group by, since the
default `subtype` is breast specific:

```bash
bash build_tcga_cohort_cnv.sh TCGA-LUAD 0 stage
```

`cnv_recurrence.py` also runs alone on a cohort BED, with the clinical table
that `tcga_clinical_tsv.py` writes.

## See also

- [](/docs/user_guides/multirow_feature_track)
- [](/docs/user_guides/quantitative_track)
- [](/docs/tutorials/tcga_cohort_mutations)
- [](/docs/tutorials/bxd_qtl)
- [](/docs/tutorials/chromhmm)
- [](/docs/tutorials/population_cnv)
- [](/docs/config_guides/mark_display_examples)
- [](/docs/tutorials/cnv_cgiab)
- [](/docs/config_guides/jexl)

## External links

- [GDC Data Portal](https://portal.gdc.cancer.gov/)
- [GDC API documentation](https://docs.gdc.cancer.gov/API/Users_Guide/Getting_Started/)
- [TCGA publication guidelines](https://www.cancer.gov/ccg/research/genome-sequencing/tcga/using-tcga-data/citing)
