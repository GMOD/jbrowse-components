---
title: CNV cohort (TCGA)
sidebar_label: Copy number (cohort, TCGA)
description:
  Draw a cohort's copy number with one row per tumor, cluster the rows, and plot
  how often each region is gained or lost in each subtype
guide_category: Tutorials
tutorial_category: Copy number
search_tags: cnv
---

Tumors from different patients tend to gain and lose the same stretches of the
genome. We draw the copy number of the TCGA breast cancers with one row per
tumor, so a shared event is a vertical stripe, and find which stripes belong to
which subtype.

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
(Affymetrix SNP 6.0, GRCh38), which need no dbGaP application.

The track configs below read our hosted results, so you only need these files to
[rebuild them](#reproduce-it-end-to-end). For your own calls, see
[Use your own cohort](#use-your-own-cohort).

| What it is                                                                              | File                                      |
| --------------------------------------------------------------------------------------- | ----------------------------------------- |
| Primary-tumor segment calls, queried and downloaded through the GDC API                 | [files](https://api.gdc.cancer.gov/files) |
| Per-tumor clinical annotation, from harmonized case fields and each case's clinical XML | [cases](https://api.gdc.cancer.gov/cases) |

## Load the segments into JBrowse

Add the assembly first. Its FASTA names contigs `1`, `2`, ... and the BED uses
`chr1`, so the alias file maps one onto the other.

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

Add NCBI's MANE transcripts, one per gene, labeled by gene symbol:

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

The segment BED holds one copy-number call per line, under a `#` header naming
its columns:

```text
#chrom  start     end        name    sample             segmean
chr1    3301764   30796057   +0.15   TCGA-3C-AAAU-01A   0.1480
chr1    3301764   7589655    -0.98   TCGA-3C-AALI-01A   -0.9761
```

- `sample` is a TCGA barcode, and each barcode gets a row.
- `segmean` is log2 of the tumor's copy number over 2, and colors the segment.

The `LinearMultiRowFeatureDisplay` holds the row and color settings:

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

Three settings lay out the [plot](/docs/config_guides/mark_display):

- [`height`](/docs/config/linearmultirowfeaturedisplay/#slot-height) is divided
  among the rows, so each tumor is a thin row.
- [`rows`](/docs/config/linearmultirowfeaturedisplay/#slot-rows) assigns one row
  per value of `sample`.
- [`encoding.color`](/docs/config/featureencoding/#slot-color) cuts `segmean` at
  the four values in `domain`. The five intervals take their colors from `range`
  and their key labels from `names`.

## Cluster tumors by copy-number profile

1. Go to _ERBB2_ at `17:39,000,000-40,500,000`.
2. Choose **Clustering → Cluster rows by similarity...** in the track menu (see
   [](/docs/user_guides/clustering)) and click **Run clustering**.

JBrowse averages `segmean` in bins across the view and sorts tumors with similar
profiles together, which gathers those amplified at _ERBB2_ into one band.

<Video src="/media/tcga/cohort_cnv_clustering.mp4" caption="The ERBB2 window clustered from the track menu." />

Zoom out to the whole chromosome to see how far each event extends. The rows
keep their order.

<Figure caption="Chromosome 17, one row per tumor, clustered on the ERBB2 window. The top group has a narrow spike at ERBB2, and the groups below gain or lose whole arms." src="/img/tcga/cohort_cnv_erbb2.png" maxHeight="65vh" />

## Add a track of gain and loss frequency {#add-a-recurrence-track}

`tcga_brca_cnv_recurrence.bedGraph.gz` has the percent of tumors gained (log2 at
or above 0.3) and lost (at or below -0.3) in each 100 kb bin:

```text
#chrom  start      end        gain   loss
chr1    204700000  204800000  58.88  -0.36
chr8    127600000  127800000  49.73  -0.91
chr16   89200000   89300000   3.26   -46.38
```

`BedGraphTabixAdapter` reads every column past `end` as a separate signal. Loss
is written negative, and a `threshold` color scale with no `domain` cuts at 0,
so gains draw up in one color and losses down in the other.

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

`domainMin` and `domainMax`
([display options](/docs/config_guides/quantitative_track#display-options)) pin
the axis, so a bar means the same fraction wherever you navigate.

To draw the figure at the top of the page:

1. Drag the frequency track above the stack, so each peak is over its stripe.
2. Choose **Show whole genome** in the ⋮ menu beside the zoom slider.
3. Cluster the rows again, which now orders them by the whole profile.

1q and 8q are gained most often, 16q is lost most often, and _ERBB2_ is the
narrow peak on 17q.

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

[`tcga_clinical_tsv.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/tcga_clinical_tsv.py)
wrote the clinical TSV. Three receptor subtypes and the `unknown` tumors give
eight signals, such as `HER2+ gain` and `HER2+ loss`.

A [mark display](/docs/config_guides/mark_display) draws them as bars, one row
per subtype. The `formula` step takes the subtype from each signal's name:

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

The bottom row, `unknown`, is the tumors with no resolved subtype.

<Figure caption="Gain and loss frequency per 100 kb, one row per receptor subtype. HER2+ peaks at ERBB2, HR+/HER2- has the most 16q loss, and triple-negative has the most 5q loss." src="/img/tcga/cohort_cnv_recurrence_subtype.png" />

Two options adjust the split:

- `--min-group` sets how many tumors a subtype needs to be plotted, and the
  script names each group it dropped.
- `--groups` takes any other column for a different split. `subtype` and
  `histology` are breast specific. `stage` also works on other projects whose
  cases have an AJCC stage, such as `TCGA-LUAD`.

## Use your own cohort

Any caller that writes per-sample segments works. Reshape its output into a BED
with a sample column and a numeric column to color by:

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
  absolute copy number, so write log2(copy number / ploidy), with the ploidy the
  caller gives that tumor. Dividing by 2 would draw a genome-doubled tumor as
  gained throughout. Use -5 for any value below it, zero copies included.
- In a diploid tumor, losing one copy gives about -1, right on the "Deep loss"
  cut. Lower that cut to -1.5 in `domain` and `names` to keep it a "Loss".
- BED starts are 0-based, so subtract 1 from a caller's 1-based starts.

Sort, compress and index the result:

```bash
jbrowse sort-bed cohort.bed | bgzip > cohort.bed.gz
tabix -C -p bed cohort.bed.gz
```

Add the segment track config from
[Load the segments into JBrowse](#load-the-segments-into-jbrowse) with a new
`trackId` and `uri` set to `cohort.bed.gz`.

For a gain and loss track, run `cnv_recurrence.py` on `cohort.bed.gz`, as in
[Split gain and loss frequency](#split-the-recurrence-by-clinical-group).
`--groups` is optional, and takes a TSV with the sample name in the first
column.

## Reproduce it end to end

One script builds every file above for any project id,
[`build_tcga_cohort_cnv.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_tcga_cohort_cnv.sh):

- Downloads the project's segment files, for primary tumors only. The GDC has
  already removed germline CNV probes.
- Keeps one file per tumor barcode, so a tumor run twice on the array does not
  draw overlapping segments in one row.
- Joins the segments into one BED, adding `chr` to the contig names and moving
  the 1-based starts to 0-based. `Segment_Mean` is unchanged.
- Runs
  [`cnv_recurrence.py`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/cnv_recurrence.py)
  on the whole cohort and per clinical group.

In the frequency tracks:

- A tumor counts in a bin when its segment covers the bin's midpoint.
- A bin where fewer than half the tumors have a call is left out, so a gap is
  missing data.

The script needs `curl`, `python3`, `node`, `tar`, and `bgzip` + `tabix` from
[htslib](http://www.htslib.org/). On Debian/Ubuntu:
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
