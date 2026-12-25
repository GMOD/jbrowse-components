---
title: Predict what a noncoding variant does with AlphaGenome
sidebar_label: AlphaGenome predictions
description:
  Ask AlphaGenome what a variant does to expression, open chromatin and splicing
  in a cell type, and draw predictions from its API along the genome
guide_category: Tutorials
tutorial_category: Epigenomics & single cell
---

Most variants fall outside protein-coding sequence, where it is hard to tell
what they do. AlphaGenome is a model that reads a megabase of DNA and predicts
the expression, open chromatin and splicing an experiment would measure there,
so predicting twice, with and without a variant, shows what the variant changes.

We ask it about a 12-base insertion found in Jurkat, a T-cell leukemia line, 7
kb upstream of the oncogene _TAL1_.

<Figure caption="The insertion's predicted effect in blood progenitor cells, changed minus reference. Open chromatin (DNase), TAL1 RNA and the active mark H3K27ac all rise." src="/img/alphagenome/variant_difference.png" />

:::caution Experimental

The AlphaGenome plugin is beta, and every prediction track on this page is a
model's output. We welcome your [feedback](/contact).

:::

## Prerequisites

- the AlphaGenome plugin. The session links below already load it, and
  [Use the plugin in your own JBrowse](#install-the-alphagenome-plugin) covers
  yours

## The data

We ran two predictions around _TAL1_ and stored them, following the AlphaGenome
team's
[worked example](https://www.alphagenomedocs.com/colabs/example_analysis_workflow.html),
so the two requests below return at once when you enter them as written.
[Load predictions from the API](#load-predictions-from-the-api) reads files that
`build_alphagenome2_singlecell.sh` wrote.

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                    | File                                                                                                                                                                                                                                                                                                               |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The variant prediction, for the insertion in CD34+ common myeloid progenitors | [demo-tal1-variant-cd34](https://0t0e9nn6bj.execute-api.us-east-2.amazonaws.com/Prod/api/predict/demo-tal1-variant-cd34)                                                                                                                                                                                           |
| The reference prediction, all output types, for K562 and GM12878              | [demo-tal1-interval](https://0t0e9nn6bj.execute-api.us-east-2.amazonaws.com/Prod/api/predict/demo-tal1-interval)                                                                                                                                                                                                   |
| The seven fine-mapped IBD SNPs at chr21q22                                    | [credible_set.vcf.gz](https://jbrowse.org/demos/alphagenome2_singlecell/ets2/credible_set.vcf.gz)                                                                                                                                                                                                                  |
| Each SNP's predicted expression effect per gene and ileum cell type           | [expression_effects.bed.gz](https://jbrowse.org/demos/alphagenome2_singlecell/ets2/expression_effects.bed.gz)                                                                                                                                                                                                      |
| The ISM scores around rs2836882, one file per base mutated to                 | [ism_A.bw](https://jbrowse.org/demos/alphagenome2_singlecell/ets2/ism_A.bw), [ism_C.bw](https://jbrowse.org/demos/alphagenome2_singlecell/ets2/ism_C.bw), [ism_G.bw](https://jbrowse.org/demos/alphagenome2_singlecell/ets2/ism_G.bw), [ism_T.bw](https://jbrowse.org/demos/alphagenome2_singlecell/ets2/ism_T.bw) |

</details>

## Load the genome, the genes and the variants

AlphaGenome predicts from hg38 sequence, so we load that assembly, the RefSeq
genes and the oncogenic _TAL1_ variants:

```json addassembly genome=hg38
{
  "name": "hg38",
  "uri": "https://genome-browser.s3.amazonaws.com/goldenPath/hg38/bigZips/hg38.2bit",
  "refNameAliases": {
    "uri": "https://genome-browser.s3.amazonaws.com/goldenPath/hg38/bigZips/hg38.chromAlias.txt"
  }
}
```

```json addtrack loc=chr1:47,189,833..47,259,832
{
  "type": "FeatureTrack",
  "trackId": "genes",
  "name": "NCBI RefSeq genes",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/genomes/GRCh38/ncbi_refseq/GCA_000001405.15_GRCh38_full_analysis_set.refseq_annotation.sorted.gff.gz"
  }
}
```

The variants are a BED whose header lists `REF` and `ALT` columns after the
usual four, since the right-click prediction item needs those alleles on each
feature. For your own variants, point `uri` at a BED with the same columns. For
a bgzipped, tabix-indexed VCF, also change the adapter's `type` to
`VcfTabixAdapter`:

```json addtrack loc=chr1:47,189,833..47,259,832
{
  "type": "VariantTrack",
  "trackId": "tal1_variants",
  "name": "Oncogenic TAL1 variants",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BedAdapter",
    "uri": "https://jbrowse.org/demos/alphagenome_test.bed"
  }
}
```

The session below loads the same assembly and tracks with the plugin in one
click, and opens the locus with no predictions yet.

```json session config=https://jbrowse.org/demos/alphagenome/config.json
{
  "defaultSession": {
    "name": "TAL1",
    "views": [
      {
        "id": "alphagenome_lgv",
        "type": "LinearGenomeView",
        "assembly": "hg38",
        "loc": "chr1:47,189,833..47,259,832",
        "tracks": ["genes", "tal1_variants"]
      }
    ]
  }
}
```

## Ask what the insertion does

The variant track holds variants reported in T-cell acute lymphoblastic leukemia
by [Mansour et al. 2014](https://doi.org/10.1126/science.1259037) and three
later studies. Right-click one and choose **Predict variant effect with
AlphaGenome**, which opens the query panel with the variant loaded.

<Figure caption="Right-clicking a variant in the oncogenic TAL1 variants track. The last row opens the query panel." src="/img/alphagenome/predict_variant_menu.png" />

The Jurkat insertion is stacked under others in the track, so type it in. With
the view still at `chr1:47,189,833-47,259,832`, where the session opened, fill
in the panel:

- Under **What to predict**, click **Everything**.
- Remove the K562 chip from the cell types and add "common myeloid progenitor,
  CD34-positive".
- Leave the window at **1 Mb**, centered on the view.
- Click **type one in**, enter `chr1:47239296 C>CCGTTTCCTAACC` and click
  **Use**. With several variants listed, the highlighted one is predicted.
- Click **Predict variant effect**.

That is the request we stored, so the result comes back at once. Any other
choice of outputs, cell types, window or variant makes a live call, which takes
minutes.[^rounding]

## Read the effect as difference rows

Each assay comes back as two tracks: the reference and changed curves together,
and a difference row, where positive is a gain from the insertion.[^mapping]

- Tick the CD34+ DNase, polyA plus RNA-seq and H3K27ac rows in the track list,
  then click **Add 3 selected**.
- Zoom to _TAL1_ and the insertion, and close the tracks with both curves, which
  leaves the three difference rows.
- Untick **Y axis... → Clip extreme outliers** on the DNase row, because the
  default clipping flattens the gain at the insertion.

These are the rows of the figure at the top of the page. The model predicts that
the insertion opens a new regulatory site, and that _TAL1_ goes up with it.

The tracks read the stored results through URLs that expire within the hour, so
a saved session stops drawing them. Repeating the query returns the same stored
result with fresh URLs.

## Compare cell types without a variant

A request with no variant shows how a gene differs between cell types. _TAL1_ is
on in K562, an erythroleukemia line, and off in GM12878, a B-cell line.

- Close the tracks of the variant prediction, go back to
  `chr1:47,189,833-47,259,832` and choose **AlphaGenome predictions…** in the
  view menu.
- Click **Everything**, add GM12878 beside K562, and keep the 1 Mb window. Click
  **clear all** in the variant box, then **Predict this locus**. This is the
  other request we stored.
- Type `polyA plus` into the filter of the result list. Under **RNA-seq**, tick
  the K562 and GM12878 rows that have no `(+)` or `(-)`, and click **Add 2
  selected**. Tracks in the same units go into one track whose rows share a
  scale.

<Figure caption="Predicted RNA-seq for two cell lines, in one track on a shared scale. K562 expresses TAL1 and GM12878 does not, while both express STIL, at the right." src="/img/alphagenome/expression_two_cell_lines.png" />

Splice junctions come back as arcs joining exons.[^junctions] Click the **Splice
junctions (sashimi)** chip, tick both cell types' polyA rows, add them and zoom
in to _TAL1_.

<Figure caption="Predicted splice junctions over TAL1. K562 has arcs across the gene and GM12878 has none." src="/img/alphagenome/splice_junctions.png" />

## Load predictions from the API

AlphaGenome's Python API returns predictions as arrays, which a script can write
to files, and AlphaGenome 2 predicts single cell types. Our example is a SNP
linked to inflammatory bowel disease, rs2836882, 289 kb from the gene _ETS2_,
following DeepMind's
[fine-mapping notebook](https://www.alphagenomedocs.com/colabs/v2/finemapping_ets2.html).

`score_variants` returns one number per gene and cell type: the log fold change
in expression with the alternate allele over the reference allele. The alternate
allele here, A, is the one that protects against the disease, so a negative
score means the protective allele lowers the gene:

<!-- from: scripts/build_alphagenome2_singlecell.sh -->

```python
scores = variant_scorers.tidy_scores(
    model.score_variants(
        intervals=intervals,
        variants=variants,
        variant_scorers=[variant_scorers.RECOMMENDED_VARIANT_SCORERS['SC_GENE_EXPRESSION']],
        conditions=conds,
    ),
    filter_protein_coding=True,
)
```

Write the scores as a BED with a named header, one line per gene, SNP and cell
type, and every column becomes a field JBrowse can filter, group and color by
(tab-separated, shown space-aligned):

```text
#chrom  chromStart  chromEnd  name   score    strand  cell_type   snp
chr21   38805182    38824955  ETS2   -0.2327  +       Macrophage  rs2836882
chr21   38805182    38824955  ETS2   -0.2832  +       Monocyte    rs2836882
chr21   38805182    38824955  ETS2   -0.0023  +       B cell      rs2836882
```

Turn off the _TAL1_ tracks first, since they hold nothing on this chromosome.
Then load the credible set, the SNPs that could be behind the association, as a
variant track:

```json addtrack loc=chr21:38,700,000..39,330,000
{
  "trackId": "ets2_ibd_credible_set",
  "name": "IBD credible set at chr21q22",
  "uri": "https://jbrowse.org/demos/alphagenome2_singlecell/ets2/credible_set.vcf.gz",
  "assemblyNames": ["hg38"]
}
```

The expression track keeps rs2836882's lines, makes a section per cell type and
colors each gene by its score:

```json addtrack loc=chr21:38,700,000..39,330,000
{
  "type": "FeatureTrack",
  "trackId": "ag2_ets2_expression_by_cell_type",
  "name": "rs2836882 predicted expression effect per gene, by ileum cell type",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "https://jbrowse.org/demos/alphagenome2_singlecell/ets2/expression_effects.bed.gz"
  },
  "displays": [
    {
      "type": "LinearMarkDisplay",
      "displayId": "ag2_ets2_expression_by_cell_type-LinearMarkDisplay",
      "height": 300,
      "filter": [{ "field": "snp", "equal": "rs2836882" }],
      "facet": {
        "field": "cell_type",
        "sort": [
          "Macrophage",
          "Monocyte",
          "B cell",
          "CD4 T",
          "CD8 T",
          "Treg",
          "NK"
        ],
        "transform": [{ "type": "pileup" }]
      },
      "encoding": {
        "color": {
          "field": "score",
          "scale": {
            "type": "linear",
            "scheme": "redblue",
            "domainMin": -0.3,
            "domainMax": 0.3,
            "domainMid": 0
          },
          "legend": { "title": "log fold change" }
        }
      },
      "marks": [{ "mark": "rect" }],
      "tooltip": "name"
    }
  ]
}
```

The genes loaded at the start go above it. The figure draws them from UCSC's
smaller **NCBI RefSeq - RefSeq Curated** track.

<Figure caption="The predicted effect of rs2836882 on each gene, one section per ileum immune cell type. The protective allele lowers ETS2 in macrophages and monocytes." src="/img/alphagenome2/ets2_expression_effects.png" />

To compare the credible set's SNPs in one cell type instead, set `filter` to
`cell_type` equal to `Macrophage` and `facet` to `snp`.

`score_ism_variants` scores every possible base change in a window, which shows
which bases the site depends on. The script writes one BigWig per base mutated
to, and a heatmap stacks them:

```json addtrack loc=chr21:39,094,602..39,094,686
{
  "type": "MultiQuantitativeTrack",
  "trackId": "ag2_ets2_ism",
  "name": "rs2836882 ISM, ETS2 expression in ileum macrophage, by base mutated to",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "subadapters": [
      {
        "type": "BigWigAdapter",
        "name": "A",
        "uri": "https://jbrowse.org/demos/alphagenome2_singlecell/ets2/ism_A.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "C",
        "uri": "https://jbrowse.org/demos/alphagenome2_singlecell/ets2/ism_C.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "G",
        "uri": "https://jbrowse.org/demos/alphagenome2_singlecell/ets2/ism_G.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "T",
        "uri": "https://jbrowse.org/demos/alphagenome2_singlecell/ets2/ism_T.bw"
      }
    ]
  },
  "displayDefaults": {
    "mark": "rect",
    "height": 80,
    "encoding": {
      "y": { "scale": { "domainMin": -0.35, "domainMax": 0.35 } },
      "color": {
        "scale": { "type": "linear", "scheme": "redblue", "domainMid": 0 },
        "legend": { "title": "log fold change" }
      }
    }
  }
}
```

Tick **Reference sequence** in the track selector to see which base each column
stands on.

<Figure caption="The predicted effect on ETS2 of each base change around rs2836882, one row per base mutated to. Changes in red lower ETS2." src="/img/alphagenome2/ets2_enhancer_ism.png" />

[`build_alphagenome2_singlecell.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_alphagenome2_singlecell.sh)
makes the three tracks above. It needs an
[AlphaGenome API key](https://www.alphagenomedocs.com/installation.html) and
Python 3.11 or later, and installs `alphagenome` 2.0 and the rest into a
virtualenv of its own.

- It writes the seven fine-mapped SNPs of the association as the credible set
  VCF.
- It scores them against seven ileum immune cell types and writes the BED.
- It scores every base change around rs2836882 and writes the four BigWigs.
- It writes a `config.json` over hg38 and the RefSeq genes, then goes on to
  predict the single-cell ATAC rows of the scRNA/scATAC page from the same key.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_alphagenome2_singlecell.sh
# BASE=. writes track URIs relative to config.json, for a local copy
ALPHAGENOME_API_KEY=your_key BASE=. bash build_alphagenome2_singlecell.sh
```

## Use the plugin in your own JBrowse {#install-the-alphagenome-plugin}

The plugin is not in the [plugin store](/docs/user_guides/plugin_store) yet, so
JBrowse loads it by URL from the `plugins` array in `config.json` (see
[configuring plugins](/docs/config_guides/plugins)):

```json
{
  "plugins": [
    {
      "name": "AlphaGenome",
      "umdUrl": "https://jbrowse.org/demos/alphagenome-plugin/jbrowse-plugin-alphagenome.umd.js"
    }
  ]
}
```

On [JBrowse Desktop](/docs/quickstart_desktop), add that URL as a
[custom plugin](/docs/user_guides/plugin_store#a-plugin-not-in-the-store) named
`AlphaGenome`.

Predictions come from a small service that holds the API key, runs the model and
stores the arrays. The plugin uses the public instance by default.

To use your own, the page or app that embeds JBrowse calls `setApiRoot`, a
function the plugin exports, with the service's root URL; `config.json` has no
slot for it.[^license]

## See also

- [](/docs/tutorials/scrna_pseudobulk)
- [](/docs/tutorials/rnaseq)
- [](/docs/tutorials/chromhmm)
- [](/docs/config_guides/plugins)

## External links

- [AlphaGenome documentation](https://www.alphagenomedocs.com/)
- [AlphaGenome 2 announcement](https://deepmind.google/blog/alphagenome-2-deciphering-how-cells-read-dna-to-better-understand-disease/)

## Citations

- Avsec et al. (2026).
  [Advancing regulatory variant effect prediction with AlphaGenome](https://doi.org/10.1038/s41586-025-10014-0)
- Mansour et al. (2014).
  [An oncogenic super-enhancer formed through somatic mutation of a noncoding intergenic element](https://doi.org/10.1126/science.1259037)
- Stankey et al. (2024).
  [A disease-associated gene desert directs macrophage inflammation through ETS2](https://doi.org/10.1038/s41586-024-07501-1)

[^license]:
    The plugin is Apache-2.0. AlphaGenome's API is
    [free for non-commercial use](https://deepmind.google.com/science/alphagenome/terms),
    and that restriction applies to the public instance and to any instance run
    with your own key.

[^rounding]:
    The service rounds the window to 4 kb before keying the request, because the
    same locus arrives in coordinates tens of bases apart at different browser
    widths. A cached result can cover a window up to about 2 kb off the one
    asked for, and the track list names the interval returned.

[^junctions]:
    AlphaGenome returns tens of thousands of junctions for a megabase. The
    adapter loads them all and draws only those scoring 0.5 or more, which over
    one gene leaves the few strong arcs. The display colors arcs by strand and
    strokes them by score.

[^mapping]:
    AlphaGenome lays out the alternate prediction along the alternate sequence,
    12 bases longer than the reference here. The plugin maps it back onto
    reference coordinates before subtracting, giving the base before the
    insertion the highest value across it and the inserted bases, as
    AlphaGenome's `align_alternate()` does.
