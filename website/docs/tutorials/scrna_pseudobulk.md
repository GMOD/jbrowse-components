---
title: Single-cell RNA and ATAC pseudobulk
description:
  Pool single-cell RNA and ATAC reads into one coverage row per cell type, and
  check a pooled row against its own cells
guide_category: Tutorials
tutorial_category: Epigenomics & single cell
---

Clustering a single-cell experiment sorts its cells into types, and pooling the
reads of each type (pseudobulking) shows where along the genome that type has
signal. We ask which types of blood cell use a marker gene, first from RNA reads
and then from open chromatin (ATAC), using 10x Genomics' public experiments on
peripheral blood cells (PBMC). Drawing the same genes one cell at a time then
shows whether the cells behind a pooled row agree.

<Figure caption="Pooled RNA coverage, one row per cell type, at nine marker genes in the order of the rows they mark. The tallest peaks run down a diagonal, from CD40LG in the CD4 T row to GNG11 in the platelet row, where few cells give a thin grey spike." src="/img/scrna/marker_panel.png" />

## Prerequisites

- cells already clustered and labeled, in Seurat, scanpy, SnapATAC2, ArchR,
  Signac or a similar tool
- for RNA, the barcoded BAM the counts came from (Cell Ranger's
  `possorted_genome_bam.bam`, or any BAM with a corrected cell-barcode tag),
  `samtools` and `pip install deeptools`
- for ATAC, one of a fragments file, which needs `bedtools` and
  [`bedGraphToBigWig`](https://hgdownload.soe.ucsc.edu/admin/exe/); an
  `AnnData`, which needs `pip install snapatac2`; an `ArchRProject`; or a
  barcoded BAM
- a JBrowse instance to load the results into (see the
  [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))
- for the notebook step, `scanpy` and [](/docs/jbrowse_anywidget)
- for the predicted ATAC in the last step, Python 3.11 or later and an
  AlphaGenome API key
  ([free for non-commercial use](https://www.alphagenomedocs.com/installation.html))

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,bedGraphToBigWig,bedtools,node -->

```bash
# Debian/Ubuntu
sudo apt install samtools bedtools nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools ucsc-bedgraphtobigwig \
  bedtools nodejs
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://hgdownload.soe.ucsc.edu/admin/exe/linux.x86_64/bedGraphToBigWig
chmod +x ~/.local/bin/bedGraphToBigWig
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,bedGraphToBigWig,bedtools,node -->

## The data

You don't need these files to follow the page: every track reads a hosted copy
of what the commands below write. To use your own cells, start at
[Pool the RNA reads](#pool-the-rna-reads-into-one-bigwig-per-cell-type) or
[Pool the ATAC fragments](#pool-the-atac-fragments-and-load-the-rows).

The RNA and the ATAC come from two separate 5k PBMC experiments, and the last
two analyses use a third, 3k PBMC Multiome, which read both from the same cells.
The [build scripts](#reproduce-it-end-to-end) fetch these files.

| What it is                                                                                           | File                                                                                                                                                                                              |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The barcoded RNA alignments, streamed and never downloaded                                           | [5k_pbmc_v3_possorted_genome_bam.bam](https://cf.10xgenomics.com/samples/cell-exp/3.0.2/5k_pbmc_v3/5k_pbmc_v3_possorted_genome_bam.bam)                                                           |
| The filtered feature-barcode matrix the RNA clustering runs on                                       | [5k_pbmc_v3_filtered_feature_bc_matrix.h5](https://cf.10xgenomics.com/samples/cell-exp/3.0.2/5k_pbmc_v3/5k_pbmc_v3_filtered_feature_bc_matrix.h5)                                                 |
| The annotated ATAC `AnnData` that `snap.datasets.pbmc5k(type="annotated_h5ad")` downloads and caches | [snapatac2.datasets.pbmc5k.html](https://scverse.org/SnapATAC2/api/_autosummary/snapatac2.datasets.pbmc5k.html)                                                                                   |
| The Multiome RNA count matrix the predicted ATAC step clusters                                       | [pbmc_granulocyte_sorted_3k_filtered_feature_bc_matrix.h5](https://cf.10xgenomics.com/samples/cell-arc/1.0.0/pbmc_granulocyte_sorted_3k/pbmc_granulocyte_sorted_3k_filtered_feature_bc_matrix.h5) |
| The Multiome ATAC fragments of the same cells, streamed and never downloaded                         | [pbmc_granulocyte_sorted_3k_atac_fragments.tsv.gz](https://cf.10xgenomics.com/samples/cell-arc/1.0.0/pbmc_granulocyte_sorted_3k/pbmc_granulocyte_sorted_3k_atac_fragments.tsv.gz)                 |

## Load the GRCh38 assembly

The reads and fragments were aligned to GRCh38, and the hosted BigWigs use its
`chr1`-style chromosome names. JBrowse draws a BigWig empty when its names
differ from the assembly's, such as Ensembl's `1` against `chr1`, unless the
assembly has a name-alias table, as this one does:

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

Genes from NCBI RefSeq show which gene the reads fall in:

```json addtrack
{
  "trackId": "ncbi_refseq_hg38",
  "name": "NCBI RefSeq genes",
  "type": "FeatureTrack",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://jbrowse.org/ucsc/hg38/ncbiRefSeq.gff.gz",
    "csi": true
  }
}
```

## Pool the RNA reads into one BigWig per cell type

Pooling takes the BAM and a table that gives each cell barcode its label, and
writes one coverage file per label. `samtools` splits the BAM by label and
deepTools'
[`bamCoverage`](https://deeptools.readthedocs.io/en/develop/content/tools/bamCoverage.html)
counts each part:

```bash
# barcodes.tsv is two tab-separated columns, cell barcode and cell-type label,
# with no header or quotes
# this writes the barcodes of each label to split/<label>.txt
mkdir -p split
awk -F'\t' '{ gsub(/[ \/]/, "_", $2); print $1 > ("split/" $2 ".txt") }' barcodes.tsv
for list in split/*.txt; do
  name=${list%.txt}
  # CB is the tag Cell Ranger writes the corrected cell barcode in
  samtools view -@ 8 -b -D "CB:$list" -o "$name.bam" \
    possorted_genome_bam.bam
  samtools index "$name.bam"
  # --samFlagExclude 1024 drops PCR duplicates, reads Cell Ranger found to
  # share one UMI (unique molecular identifier), so height tracks expression
  # --minMappingQuality 255 keeps the reads Cell Ranger's aligner placed uniquely
  # --normalizeUsing CPM scales by read total, since cell types differ in cell
  # count and depth
  # no --extendReads, which would fill in the introns that spliced reads skip
  bamCoverage -p 8 -b "$name.bam" -o "$name.bw" \
    --samFlagExclude 1024 --minMappingQuality 255 --normalizeUsing CPM
done
```

The loop reads the BAM once per label and writes a second copy of it to disk.
The [RNA build script](#reproduce-it-end-to-end) behind the figures applies the
same filters and scaling while it reads the BAM over HTTPS, with no split.

## Load the RNA rows and open the marker genes

One `MultiQuantitativeTrack` stacks the BigWigs as rows on a shared axis. The
config lists each file with the row's `name`, `color` and `group`. Here are
three of the figure's rows, and the hosted config,
https://jbrowse.org/code/jb2/main/test_data/scrna_pbmc5k/config.json, has them
all as `pbmc5k_scrna_pseudobulk_hg38`. Swap each `uri` for one of your BigWigs:

```json addtrack
{
  "type": "MultiQuantitativeTrack",
  "trackId": "pbmc5k_scrna_pseudobulk",
  "name": "scRNA pseudobulk by cell type (10x 5k PBMC)",
  "category": ["Single cell", "Expression"],
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "subadapters": [
      {
        "type": "BigWigAdapter",
        "name": "CD4 T",
        "group": "T cell",
        "color": "#1f77b4",
        "uri": "https://jbrowse.org/demos/scrna_pbmc5k/CD4_T.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "CD8 T",
        "group": "T cell",
        "color": "#279e68",
        "uri": "https://jbrowse.org/demos/scrna_pbmc5k/CD8_T.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "CD14 Mono",
        "group": "Monocyte",
        "color": "#8c564b",
        "uri": "https://jbrowse.org/demos/scrna_pbmc5k/CD14_Mono.bw"
      }
    ]
  },
  "displayDefaults": {
    "mark": "bar",
    "encoding": {
      "y": {
        "scale": { "type": "log", "domainMin": 1 },
        "axis": { "title": "CPM" }
      }
    },
    "height": 330
  }
}
```

- **Order:** JBrowse draws the rows in the order given, so list related cell
  types together.
- **`color`:** copy the cluster colors of your UMAP.
- **`group`:** adds a **Rows by group** layout to **Plot type** in the track
  menu, which overlays the rows of each group.
- **Axis:** the `log` scale, floored at 1 CPM by `domainMin`, keeps a dim row
  readable beside a bright one such as _LYZ_ in monocytes.

For rows with no colors or groups, give the adapter a
[plain list of BigWigs](/docs/config_guides/quantitative_track#many-signals-in-one-track),
or pass the files to
[`jbrowse add-track --multiwig`](/docs/cli#jbrowse-add-track).

Now paste the marker genes' positions into the location box to open them side by
side, as in the figure at the top of the page. They are _CD40LG_, _LINC02446_,
_SPON2_, _CD22_, _S100A12_, _HES4_, _ENHO_, _LRRC26_ and _GNG11_. 10x 3' kits
sequence the 3' end of each transcript, so each window sits on a 3' end:

```text
chrX:136,654,390-136,662,390 chr12:10,556,794-10,560,794 chr4:1,164,931-1,168,931 chr19:35,345,361-35,349,361 chr1:153,371,710-153,375,710 chr1:996,963-1,000,963 chr9:34,519,042-34,523,042 chr9:137,166,757-137,170,757 chr7:93,926,610-93,930,610
```

## Add one row per cell from a Zarr store {#per-cell-coverage-rows-from-a-zarr-store}

A pooled row can sum thousands of cells. Drawing the cells as rows under it
shows whether the signal comes from most of them or a few. A Zarr store, a
directory that holds one cells-by-bins coverage matrix, keeps that to a single
track.

JBrowse reads the store through a plugin. Install `Zarr` from the
[plugin store](/docs/user_guides/plugin_store), or name it in `config.json`:

```json
{
  "plugins": [{ "storePlugin": "Zarr" }]
}
```

```json addtrack
{
  "type": "MultiQuantitativeTrack",
  "trackId": "pbmc5k_scrna_percell_hg38",
  "name": "Per-cell coverage (marker loci)",
  "category": ["Single cell"],
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "MultiWiggleZarrAdapter",
    "uri": "percell.zarr"
  },
  "displayDefaults": {
    "mark": "rect",
    "encoding": {
      "y": { "scale": { "domainMin": 0, "domainMax": 2 } },
      "color": { "field": "source" }
    },
    "height": 420
  }
}
```

The `uri` resolves against `config.json`, so serve the store beside it. The
figure reads a hosted copy, https://jbrowse.org/demos/scrna_pbmc5k/percell.zarr,
which 404s at its root but loads as a `uri`. The RNA build script writes this
store, and the plugin's
[store format](https://github.com/cmdcolin/jbrowse-plugin-zarr/blob/main/docs/store-format.md)
gives the layout for yours.

- **Rows:** thousands of rows in a few hundred pixels are each under a pixel
  tall, so a cell type is visible only where its cells are adjacent. JBrowse
  keeps the store's order, so write the cells sorted by type.
- **Score axis:** a low `domainMax` keeps a cell with one UMI visible. Without
  it, the tallest single cell in view sets the maximum.
- **Color:** `source` fades each row from white to its cell type's color as its
  count rises.

The store covers one short window on each of seven chromosomes, which keeps it
small. Type `chr12:69,353,000-69,354,500` into the location box for the 3' end
of _LYZ_:

<Figure caption="The pseudobulk rows at LYZ above the cells they sum, ordered by cell type and colored to match. Reads cover the window in the monocyte and cDC rows, and mostly LYZ's 3' end in the others." src="/img/scrna/percell_lyz.png" />

## Color the UMAP by a clicked gene in a notebook

In a Jupyter notebook that holds the labeled cells, [](/docs/jbrowse_anywidget)
draws the pooled rows under their UMAP. A click on a gene in the view returns
that gene to Python, which colors the UMAP by its expression:

```python
import json
import urllib.request

import scanpy as sc
from ipywidgets import Output, VBox
from jbrowse_anywidget import LinearGenomeView

# adata: the labeled AnnData, with a UMAP and each cell's label in
# obs["cell_type"]; the build script below writes it as out/pbmc5k_scrna.h5ad,
# and https://jbrowse.org/demos/scrna_pbmc5k/pbmc5k_scrna.h5ad is a copy.
# The tracks and plugins come from the hosted demo config, and the UMAP takes
# its colors from the pooled track's rows
CONFIG = "https://jbrowse.org/code/jb2/main/test_data/scrna_pbmc5k/config.json"
config = json.load(urllib.request.urlopen(CONFIG))
tracks = {track["trackId"]: track for track in config["tracks"]}
pooled = tracks["pbmc5k_scrna_pseudobulk_hg38"]
palette = {row["name"]: row["color"] for row in pooled["adapter"]["subadapters"]}

view = LinearGenomeView(
    assembly="hg38",
    location="MS4A1",
    plugins=config["plugins"],
    tracks=[tracks["ncbi_refseq_hg38"], pooled],
)
umap = Output()


def color_umap(key):
    umap.clear_output(wait=True)
    with umap:
        sc.pl.umap(adata, color=key, palette=palette)


# a click on a transcript names it by accession, so the gene symbol is read
# from gene_name first
def on_click(change):
    feature = change.new or {}
    gene = feature.get("gene_name", feature.get("name"))
    if gene in adata.var_names:
        color_umap(gene)


view.observe(on_click, names="selected_feature")
color_umap("cell_type")
VBox([umap, view])
```

Click _MS4A1_ in the gene track:

<Figure caption="The scanpy UMAP colored by MS4A1 after a click on its transcript (outlined). The ring-shaped cluster at the left lights up, the B cells, whose pooled row is the only one with MS4A1 peaks." src="/img/scrna/umap_notebook.png" />

In R, [](/docs/jbrowser) opens the same tracks. A web page can link the UMAP and
the view in both directions. The
[single-cell UMAP example](https://jbrowse.org/storybook/lgv/single-cell-umap/)
also narrows the pooled rows to the clusters you click, and is
[one file](https://github.com/GMOD/jbrowse-components/blob/main/products/jbrowse-react-linear-genome-view/examples-site/src/examples/SingleCellUmap.tsx)
to copy from.

## Pool the ATAC fragments and load the rows

ATAC reads mark open chromatin, so the same rows show where each cell type's
promoters and enhancers are accessible. One cell has a few thousand fragments
across the genome, too few to show peaks until a cluster's cells are pooled.

From an `AnnData` with fragments imported, SnapATAC2 writes one normalized
BigWig per label in a single call:

<!-- from: scripts/build_scatac_pseudobulk.sh -->

```python
import snapatac2 as snap

# adata: an AnnData with fragments imported and a cell-type/cluster label in obs
snap.ex.export_coverage(
    adata,
    groupby="cell_type",     # column in adata.obs to split on
    bin_size=25,             # bp per bin; keep it well inside one peak
    normalization="RPKM",    # comparable across groups
    out_dir="bw",
    suffix=".bw",
    n_jobs=2,                # more workers can run out of memory partway through
    # blacklist= takes an ENCODE blacklist BED and drops those intervals from
    # every group. The figures below are unmasked coverage.
)
# writes bw/<cell_type>.bw, one per group
```

From a `fragments.tsv.gz` alone, keep one label's barcodes, scale by their
fragment count and convert:

```bash
# B.barcodes.txt lists the label's cell barcodes, one per line; the chromosome
# sizes are https://hgdownload.soe.ucsc.edu/goldenPath/hg38/bigZips/hg38.chrom.sizes
# /^chr/ drops the unplaced contigs, which 10x and UCSC name differently
gzip -dc fragments.tsv.gz |
  awk -F'\t' 'NR == FNR { keep[$1]; next } /^chr/ && $4 in keep' \
    B.barcodes.txt - > B.bed
# -scale gives CPM: 1e6 over the label's fragment count
# bedGraphToBigWig needs LC_ALL=C order (chr1, chr10, ... chr2)
bedtools genomecov -bg -i B.bed -g hg38.chrom.sizes \
  -scale "$(awk 'END { print 1e6 / NR }' B.bed)" |
  LC_ALL=C sort -k1,1 -k2,2n > B.bg
bedGraphToBigWig B.bg hg38.chrom.sizes B.bw
```

Two other starting points give the same files:

- **An `ArchRProject`**: `getGroupBW(groupBy = "CellType", tileSize = 25)`
  writes one BigWig per group, normalized by reads in transcription start sites
  (`normMethod = "ReadsInTSS"`)
- **A barcoded ATAC BAM**: split it by label as for RNA, then run `bamCoverage`
  with `--binSize 25 --normalizeUsing CPM --extendReads`

The rows load as a second track. Here are three of them; the hosted demo config,
https://jbrowse.org/code/jb2/main/test_data/config_demo.json, has the whole list
as `pbmc5k_scatac_pseudobulk_hg38`, beside the gene track the figure shows, NCBI
RefSeq (GFF3Tabix):

```json addtrack
{
  "type": "MultiQuantitativeTrack",
  "trackId": "scatac_pseudobulk",
  "name": "scATAC by cell type",
  "category": ["Single cell", "Chromatin accessibility"],
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "subadapters": [
      {
        "type": "BigWigAdapter",
        "name": "CD8 Naive",
        "group": "T cell",
        "color": "#d62728",
        "uri": "https://jbrowse.org/demos/scatac_pbmc5k/CD8_Naive.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "CD8 Memory",
        "group": "T cell",
        "color": "#279e68",
        "uri": "https://jbrowse.org/demos/scatac_pbmc5k/CD8_Memory.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "Naive B",
        "group": "B cell",
        "color": "#aec7e8",
        "uri": "https://jbrowse.org/demos/scatac_pbmc5k/Naive_B.bw"
      }
    ]
  }
}
```

Open a T-cell and a B-cell marker, _CD8A_ and _MS4A1_, side by side:

```text
chr2:86,780,000-86,820,000 chr11:60,450,000-60,490,000
```

<Figure caption="The per-cell-type ATAC BigWigs as one MultiQuantitativeTrack over CD8A and MS4A1 side by side. CD8A is on the minus strand: its 3' end (left) opens only in the CD8, MAIT and NK rows, while the peak by its promoter (right) shows in most rows. MS4A1 opens only in the B rows." src="/img/scatac/pbmc5k_marker_swap.png" />

A row that is taller than the others everywhere usually means the normalization
was skipped, since an unnormalized row's height follows its cell count.

To compare with a published atlas, [CATlas](https://www.catlas.org/) serves
[hg38 BigWigs per cell type](https://decoder-genetics.wustl.edu/catlasv1/humanenhancer/data/bw/)
whose URLs go into the same list.

## Check a label against its own cells

A pooled row hides which cells its fragments came from. Drawing the fragments
themselves, a row per cell, shows whether the clusters under one label agree. In
10x's Multiome experiment the RNA and the ATAC come from the same cells, so the
labels come from the RNA and the fragments test them.

The track reads two files: the fragments, with a header that names a `barcode`
column, and a table with a line per cell:

```text
barcode             cell_type  cluster
AAACAGCCAAATATCC-1  NK         0
AAACAGCCAGGAACTG-1  CD14 Mono  1
```

`rows` gives each barcode a row, `samplesTsvLocation` reads the table, and
`facet` stacks the rows in bands by one of its columns:

```json addtrack loc=chr2:86,780,000..86,820,000
{
  "type": "FeatureTrack",
  "trackId": "pbmc_multiome_fragments",
  "name": "Single-cell ATAC fragments, a row per cell (10x PBMC Multiome 3k, marker loci)",
  "category": ["Single cell"],
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "BedTabixAdapter",
    "uri": "https://jbrowse.org/demos/alphagenome2_singlecell/pbmc_multiome/fragments.bed.gz",
    "samplesTsvLocation": {
      "uri": "https://jbrowse.org/demos/alphagenome2_singlecell/pbmc_multiome/cells.tsv"
    }
  },
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "displayId": "pbmc_multiome_fragments-LinearMultiRowFeatureDisplay",
      "height": 400,
      "facet": "cell_type",
      "rows": {
        "field": "barcode",
        "color": "cell_type",
        "axis": { "labels": false }
      }
    }
  ]
}
```

Cell Ranger's own fragments file names no columns, so for yours set the
adapter's [`columnNames`](/docs/config/bedtabixadapter/#slot-columnnames) to
`["chrom", "chromStart", "chromEnd", "barcode", "count"]`, and drop the barcodes
that your table leaves out.

To band the same rows by cluster, choose **Group by → Cluster** in the track
menu. A label that covers two kinds of cell shows as clusters that disagree. The
figure's last track, "T cell clusters, colored by a CD4 T panel with IL7R, TCF7
and CCR7", shows such a label. We filtered it to the T cell clusters and colored
them by hand as that panel labels them: clusters 5, 6 and 10 CD4 T (blue),
cluster 4 CD8 T (green).

<Figure caption="CD8A in the 10x PBMC Multiome: measured ATAC per RNA label (top), its fragments with a row per cell, banded by label (middle), and the T cell clusters alone, blue for CD4 T and green for CD8 T (bottom)." src="/img/scatac/pbmc_multiome_fragments.png" />

A cell with no fragment in view has no row, so compare a band's height with its
cluster's cell count, which the table gives:

```bash
curl -s https://jbrowse.org/demos/alphagenome2_singlecell/pbmc_multiome/cells.tsv |
  cut -f2,3 | grep ' T' | sort | uniq -c
```

```text output
    377 CD4 T	5
    455 CD4 T	6
    327 CD8 T	10
    179 CD8 T	4
```

Cluster 10 has fewer cells than cluster 5 or 6 but far more rows. Most of its
cells have a fragment toward the 3' end of _CD8A_ (chr2:86,785,500-86,792,000),
as cluster 4's do, while few of the cells in clusters 5 and 6 have one. Cluster
10 is naive CD8 T cells, which express _IL7R_, _TCF7_ and _CCR7_ as naive CD4 T
cells do. The build script's CD4 T panel leaves those genes out, so the table
and the tracks above label cluster 10 CD8 T.

One cell yields few fragments, so an empty stretch of a row does not mean closed
chromatin.

## Predict each label's ATAC from its RNA with AlphaGenome 2

Where an experiment has RNA alone, AlphaGenome 2 can predict the ATAC: it takes
the RNA counts of a label's cells and imputes their scATAC. The Multiome cells
have both, so the prediction can be compared with the measurement.

The build script on [](/docs/tutorials/alphagenome) clusters the Multiome RNA,
labels the clusters with the marker panels the RNA build script uses, and
predicts each label's scATAC at the PBMC marker loci:

<!-- from: scripts/build_alphagenome2_singlecell.sh -->

```python
import anndata as ad
import pandas as pd
from alphagenome.data import genome
from alphagenome.models.v2 import dna_client, gene_counts_condition

# rna: the labeled AnnData, raw counts in layers["counts"] and each cell's label
# in obs["cell_type"]. AlphaGenome takes raw UMI counts with genes named by
# unversioned Ensembl ID, which Cell Ranger keeps in var["gene_ids"]
counts = ad.AnnData(
    rna.layers["counts"],
    obs=rna.obs[["cell_type"]],
    var=pd.DataFrame(index=rna.var["gene_ids"]),
)
# at most 128 cells per label, since a request takes up to 256; label_values
# leaves out labels under the 16 cells the API recommends. seed pins which
# cells are drawn
sizes = counts.obs["cell_type"].value_counts()
cells = gene_counts_condition.subsample(
    counts,
    n_cells=128,
    label_key="cell_type",
    label_values=list(sizes[sizes >= 16].index),
    seed=0,
)

model = dna_client.create(API_KEY)
interval = genome.Interval("chr2", 86_800_000, 86_800_001).resize(
    dna_client.SEQUENCE_LENGTH_100KB
)
outputs = model.predict_intervals(
    intervals=[interval] * len(cells),
    requested_outputs=[dna_client.OutputType.SC_ATAC],
    cell_conditionings=list(cells.values()),
    cell_condition_names=list(cells),
)
```

The script writes each label's prediction to a BigWig in 200 bp bins, and the
measured fragments of the same cells to another, as Tn5 cuts per cell. They load
like the rows of the earlier steps. The hosted config,
https://jbrowse.org/demos/alphagenome2_singlecell/config.json, has both tracks,
`pbmc_multiome_scatac_measured` and `pbmc_multiome_scatac_predicted`, with its
NCBI RefSeq - RefSeq Curated genes. They cover the marker loci only, and are
empty elsewhere. Open _CD8A_ and _MS4A1_ again:

```text
chr2:86,780,000-86,820,000 chr11:60,450,000-60,490,000
```

<Figure caption="Measured Multiome ATAC per RNA label (top) above AlphaGenome 2's ATAC predicted from each label's cells (bottom), over CD8A and MS4A1. Grey bands mark CD8A's 3' end and the MS4A1 promoter." src="/img/scatac/pbmc_multiome_predicted_vs_measured.png" />

Toward the 3' end of _CD8A_ the measured CD8 T row is taller than NK, and the
prediction reverses them. The predicted _CD8A_ promoter is open in every row,
the myeloid rows included, where the measured myeloid rows are weaker. At the
_MS4A1_ promoter the prediction gives both T cell rows, NK and pDC a peak below
B's; among the measured rows, only B peaks there.

## Reproduce it end to end

[`build_scrna_pseudobulk.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_scrna_pseudobulk.sh)
starts from 10x's filtered RNA count matrix and the BAM. It takes about 40
minutes, most of it streaming the BAM, and 6 GB of disk. It:

- clusters the cells with scanpy
- names each cluster after the marker panel it scores highest on, and prints the
  scores so each call can be checked. A cluster that scores weakly against every
  panel stays unassigned
- pools each cell type's reads into one row, and writes the per-cell store over
  the marker windows
- writes the labeled `AnnData`, the UMAP example's data files, and a JBrowse
  instance with the pooled track

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_scrna_pseudobulk.sh
bash build_scrna_pseudobulk.sh    # builds ./scrna_pseudobulk_build
npx --yes serve scrna_pseudobulk_build/jbrowse2
```

[`build_scatac_pseudobulk.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_scatac_pseudobulk.sh)
starts from SnapATAC2's annotated release of the 10x 5k PBMC ATAC experiment
(about 800 MB, ten minutes), already clustered and labeled by its
[standard pipeline](https://scverse.org/SnapATAC2/tutorials/pbmc.html) and
[cell-type annotation](https://scverse.org/SnapATAC2/tutorials/annotation.html)
tutorials. It:

- pools each cell type's fragments into one BigWig, as above
- orders the rows by lineage from a map written into the script, which you
  replace to run it on your own experiment
- gives each row its cluster's color from the same object
- loads the set as one track over hg38 and RefSeq genes

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_scatac_pseudobulk.sh
bash build_scatac_pseudobulk.sh    # builds ./scatac_pseudobulk_build
npx --yes serve scatac_pseudobulk_build/jbrowse2
```

[`build_alphagenome2_singlecell.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_alphagenome2_singlecell.sh)
starts from 10x's 3k PBMC Multiome count matrix and fragments file. Beside the
tracks of [](/docs/tutorials/alphagenome), it:

- clusters and labels the RNA cells with the same marker panels as the RNA
  script
- predicts each label's scATAC at six marker loci, conditioned on up to 128 of
  its cells' RNA counts
- counts each label's Tn5 cuts per cell over the same windows, reading the
  fragments by region
- writes the labeled cells' fragments over those windows as a BED, and each
  cell's label and cluster as a table

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_alphagenome2_singlecell.sh
# BASE=. writes track URIs relative to config.json, for a local copy
ALPHAGENOME_API_KEY=your_key BASE=. bash build_alphagenome2_singlecell.sh
```

Open `alphagenome2_singlecell_build/config.json` in JBrowse Desktop with **File
→ Open config.json or .jbrowse file...**.

## See also

- [](/docs/tutorials/rnaseq)
- [](/docs/tutorials/chromhmm)
- [](/docs/tutorials/alphagenome)
- [](/docs/config_guides/quantitative_track)
- [](/docs/config/multiwiggleadapter)
- [](/docs/models/linearwiggledisplay)
- [](/docs/user_guides/clustering)

## External links

- [10x Genomics 5k PBMC v3](https://www.10xgenomics.com/datasets/5-k-peripheral-blood-mononuclear-cells-pbm-cs-from-a-healthy-donor-v-3-chemistry-3-1-standard-3-0-2),
  the RNA dataset this page pseudobulks
- [SnapATAC2's 5k PBMC scATAC dataset](https://scverse.org/SnapATAC2/api/_autosummary/snapatac2.datasets.pbmc5k.html),
  the 10x Genomics ATAC experiment this page pseudobulks, in its clustered and
  cell-type-annotated form
- [10x Genomics PBMC from a healthy donor, granulocytes removed through cell sorting (3k)](https://www.10xgenomics.com/datasets/pbmc-from-a-healthy-donor-granulocytes-removed-through-cell-sorting-3-k-1-standard-1-0-0),
  the Multiome dataset whose RNA conditions the predicted ATAC rows, under CC BY
  4.0
- [scanpy's clustering tutorial](https://scanpy.readthedocs.io/en/stable/tutorials/basics/clustering.html),
  the pipeline the RNA build script follows
- [SnapATAC2 `export_coverage`](https://scverse.org/SnapATAC2/version/dev/api/_autosummary/snapatac2.ex.export_coverage.html)
- [ArchR: exporting pseudobulk BigWigs (`getGroupBW`)](https://www.archrproject.com/bookdown/exporting-pseudo-bulked-data-to-a-bigwig-file.html)
- [deepTools `bamCoverage`](https://deeptools.readthedocs.io/en/develop/content/tools/bamCoverage.html)
  and its
  [normalization methods](https://github.com/deeptools/deepTools/wiki/Normalizations)

## Citations

- Zhang et al. (2021).
  [A single-cell atlas of chromatin accessibility in the human genome](https://www.sciencedirect.com/science/article/pii/S0092867421012794),
  and its [resource portal](https://www.catlas.org/)
