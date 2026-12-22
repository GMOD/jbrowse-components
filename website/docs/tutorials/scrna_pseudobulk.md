---
title: Single-cell RNA and ATAC pseudobulk
description:
  Aggregate single-cell RNA and ATAC into per-cell-type coverage BigWigs, with a
  row per cell underneath
guide_category: Tutorials
tutorial_category: Epigenomics & single cell
---

Reads pooled per single-cell cluster (pseudobulking) and placed on the genome
show which cell types express a marker gene and where in the gene the reads
fall. Single-cell ATAC fragments pooled the same way give one chromatin
accessibility profile per cell type. With two separate 10x releases of
peripheral blood cells (PBMC), one RNA and one ATAC, and a third that read both
from the same cells, we:

- pool RNA reads or ATAC fragments into one coverage BigWig per cell type,
  outside JBrowse
- load each set as one multi-wiggle track with a row per cell type, from styled
  rows or a plain list of BigWigs, and open RNA marker genes side by side
- add one row per cell under the pooled RNA rows, from a Zarr store, and open
  the tracks under the UMAP of the same cells, in a web page and in a Jupyter
  notebook
- read the ATAC rows at a T-cell and a B-cell marker, then load one experiment's
  measured ATAC per RNA label above AlphaGenome 2's ATAC predicted from each
  label's own RNA
- draw the ATAC fragments themselves, a row per cell, to check a label against
  its cells

## Prerequisites

- for RNA, cells already clustered and labeled, plus the barcoded BAM the counts
  came from (Cell Ranger's `possorted_genome_bam.bam`, or any BAM with a
  corrected cell-barcode tag)
- for ATAC, cells already clustered and labeled, as a fragments file or a
  barcoded BAM plus a barcode-to-label table, or as the project object your
  analysis tool already holds, an `AnnData` in SnapATAC2 (Python), an
  `ArchRProject` in ArchR, or a Seurat/Signac object in R
- the pooling tool that matches what you have:
  [`bedGraphToBigWig`](https://hgdownload.soe.ucsc.edu/admin/exe/) from the UCSC
  utilities, `pip install deeptools sinto` plus `samtools` for the split-the-BAM
  route, or `pip install snapatac2` (ArchR and Signac install from R). The
  [RNA reproduce script](#reproduce-it-end-to-end) bins the reads itself, so it
  needs `bedGraphToBigWig` but neither deepTools nor sinto
- a JBrowse instance to load the finished BigWigs into (see the
  [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))
- for the predicted ATAC rows, Python 3.11 or later and an AlphaGenome API key
  ([free for non-commercial use](https://www.alphagenomedocs.com/installation.html))
- the zarr plugin, for
  [the Zarr store](#per-cell-coverage-rows-from-a-zarr-store). In your own
  JBrowse, load it by the URL that section gives

<!-- BEGIN GENERATED TUTORIAL_INSTALL bedGraphToBigWig,node -->

```bash
# Debian/Ubuntu
sudo apt install nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge ucsc-bedgraphtobigwig nodejs
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://hgdownload.soe.ucsc.edu/admin/exe/linux.x86_64/bedGraphToBigWig
chmod +x ~/.local/bin/bedGraphToBigWig
```

<!-- END GENERATED TUTORIAL_INSTALL bedGraphToBigWig,node -->

## The data

10x Genomics'
[5k PBMC v3](https://www.10xgenomics.com/datasets/5-k-peripheral-blood-mononuclear-cells-pbm-cs-from-a-healthy-donor-v-3-chemistry-3-1-standard-3-0-2)
RNA experiment, which the RNA build script streams and pools by cell type
without writing the BAM to disk, and SnapATAC2's annotated release of 10x's 5k
PBMC scATAC experiment, already clustered and cell-type-labeled. The predicted
ATAC step uses 10x's 3k PBMC Multiome experiment, RNA and ATAC from the same
cells.

You don't need these files to follow the page: every track reads a hosted copy
of what the commands below write. The per-cell track's config points at the Zarr
store the RNA build script makes, with the hosted copy's URL beside it. The
[build scripts](#reproduce-it-end-to-end) fetch everything themselves; the ATAC
one downloads the dataset through SnapATAC2 (about 800 MB, ten minutes). To
generate per-cell-type BigWigs, supply your own barcoded BAM or fragments file
and barcode table.

| What it is                                                                                           | File                                                                                                                                                                                              |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The barcoded RNA alignments, streamed and never downloaded                                           | [5k_pbmc_v3_possorted_genome_bam.bam](https://cf.10xgenomics.com/samples/cell-exp/3.0.2/5k_pbmc_v3/5k_pbmc_v3_possorted_genome_bam.bam)                                                           |
| The filtered feature-barcode matrix the RNA clustering runs on                                       | [5k_pbmc_v3_filtered_feature_bc_matrix.h5](https://cf.10xgenomics.com/samples/cell-exp/3.0.2/5k_pbmc_v3/5k_pbmc_v3_filtered_feature_bc_matrix.h5)                                                 |
| The annotated ATAC `AnnData` that `snap.datasets.pbmc5k(type="annotated_h5ad")` downloads and caches | [snapatac2.datasets.pbmc5k.html](https://scverse.org/SnapATAC2/api/_autosummary/snapatac2.datasets.pbmc5k.html)                                                                                   |
| The Multiome RNA count matrix the predicted ATAC step clusters                                       | [pbmc_granulocyte_sorted_3k_filtered_feature_bc_matrix.h5](https://cf.10xgenomics.com/samples/cell-arc/1.0.0/pbmc_granulocyte_sorted_3k/pbmc_granulocyte_sorted_3k_filtered_feature_bc_matrix.h5) |
| The Multiome ATAC fragments of the same cells, streamed and never downloaded                         | [pbmc_granulocyte_sorted_3k_atac_fragments.tsv.gz](https://cf.10xgenomics.com/samples/cell-arc/1.0.0/pbmc_granulocyte_sorted_3k/pbmc_granulocyte_sorted_3k_atac_fragments.tsv.gz)                 |

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                 | File                                                                      |
| ---------------------------------------------------------- | ------------------------------------------------------------------------- |
| CATlas' published hg38 per-cell-type accessibility BigWigs | [bw/](https://decoder-genetics.wustl.edu/catlasv1/humanenhancer/data/bw/) |

</details>

## Load the GRCh38 assembly

The RNA reads and the ATAC fragments were both aligned to GRCh38, and the
BigWigs use its `chr1`-style chromosome names, so the tracks go on an hg38
assembly that spells them the same way. JBrowse draws a BigWig empty when its
names differ from the assembly's, such as Ensembl's `1` against `chr1`, unless
the assembly has a name-alias table.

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

The RNA figures show NCBI's RefSeq genes as a track:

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

The ATAC figure reads the same genes from NCBI's own RefSeq GFF3:

```json addtrack
{
  "trackId": "ncbi_refseq_109_hg38_latest",
  "name": "NCBI RefSeq (GFF3Tabix)",
  "uri": "https://s3.amazonaws.com/jbrowse.org/genomes/GRCh38/ncbi_refseq/GRCh38_latest_genomic.sort.gff.gz",
  "assemblyNames": ["hg38"]
}
```

## Pool reads into one BigWig per cell type

Clustering and labeling happen upstream, in Seurat, scanpy, Cell Ranger ATAC,
ArchR, Signac or SnapATAC2. Each route below starts from a barcode-to-label
table or a labeled object and ends at one `.bw` per cell type, which JBrowse
stacks as rows of one track.[^inline]

### From a barcoded RNA BAM

Three decisions determine whether the rows can be compared:

- **Duplicates and multimappers.** Cell Ranger flags PCR duplicates of the same
  UMI (unique molecular identifier) with `0x400`; filter them out so a row's
  height tracks expression. Restricting to uniquely mapped reads (`MAPQ` 255,
  what STAR emits inside Cell Ranger) keeps multimappers off paralogs
- **Normalization.** Cell types differ in cell count and depth, so each pooled
  track needs scaling (CPM is usual) before rows can be compared by height
- **Splice-aware coverage.** A read spanning an intron has an `N` in its CIGAR,
  and counting that as covered fills in introns no read touched

One route splits the BAM by label with
[`sinto filterbarcodes`](https://timoast.github.io/sinto/basic_usage.html) and
runs
[`bamCoverage`](https://deeptools.readthedocs.io/en/develop/content/tools/bamCoverage.html)
on each output:

```bash
# barcodes.tsv is two columns: cell barcode, cell-type label
# --outdir keeps the input BAM out of the loop below
sinto filterbarcodes -b possorted_genome_bam.bam -c barcodes.tsv -p 8 \
  --outdir split
for bam in split/*.bam; do
  samtools index "$bam"
  # --samFlagExclude 1024 drops PCR duplicates; --minMappingQuality 255 keeps
  # only unique alignments; --normalizeUsing CPM scales so one cell type's
  # row compares with another's
  bamCoverage -b "$bam" -o "${bam%.bam}.bw" \
    --samFlagExclude 1024 --minMappingQuality 255 --normalizeUsing CPM
done
```

The sinto route writes a second copy of the BAM to disk, split N ways;
[`build_scrna_pseudobulk.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_scrna_pseudobulk.sh)
instead reads the BAM by region over HTTPS, with no download or split, and fills
one row per cell type in one pass over each chromosome:

<!-- from: scripts/build_scrna_pseudobulk.sh -->

```python
# of_barcode maps a corrected cell barcode to its cell type's row index
bam = pysam.AlignmentFile(BAM, "rb", index_filename=bai)
length = bam.get_reference_length(chrom)
cov = np.zeros((len(types), length // BIN + 1), dtype=np.uint32)

for read in bam.fetch(chrom):
    # 0x400 is the duplicate flag, 0x100 secondary and 0x800 supplementary. The
    # first is the duplicate decision; the other two stop one read landing in
    # several places at once. STAR emits MAPQ 255 for a unique alignment.
    if read.flag & SKIP_FLAGS or read.mapping_quality < MIN_MAPQ:
        continue
    try:
        t = of_barcode[read.get_tag("CB")]
    except KeyError:
        continue  # a cell the labeling dropped, or an uncorrected barcode
    # get_blocks splits the read at every N in its CIGAR, so an intron the read
    # spans stays a gap instead of filling in
    for start, end in read.get_blocks():
        cov[t][start // BIN : (end - 1) // BIN + 1] += 1
```

It writes each row as a bedGraph, scales that to CPM and converts it:

<!-- from: scripts/build_scrna_pseudobulk.sh -->

```bash
# CPM: scale by 1e6 / this cell type's own read total, so a row from 200 cells
# compares with one from 2,000
awk -v total="$reads" -v OFS='\t' \
  '{print $1, $2, $3, $4 * 1e6 / total}' celltype.bg > celltype.cpm.bg

# rows must be in LC_ALL=C sort -k1,1 -k2,2n order (chr1, chr10, ... chr2),
# which is not UCSC's chrom.sizes order
bedGraphToBigWig celltype.cpm.bg hg38.chrom.sizes celltype.bw
```

### From ATAC fragments

One ATAC cell contributes a few thousand fragments, so a single cell's coverage
is almost entirely zero, and pooling a cluster's cells gives a profile with
peaks. Normalization matters as it does for RNA, since groups differ in cell
count and total fragments. A larger bin gives a smaller file at a lower
resolution, and the bin has to stay well inside one peak.

SnapATAC2's `export_coverage` splits cells by a metadata column and writes one
normalized BigWig per group in a single call:

<!-- from: scripts/build_scatac_pseudobulk.sh -->

```python
import snapatac2 as snap

# adata: an AnnData with fragments imported and a cell-type/cluster label in obs
snap.ex.export_coverage(
    adata,
    groupby="cell_type",     # column in adata.obs to split on
    bin_size=25,             # bp per bin
    normalization="RPKM",    # comparable across groups
    out_dir="bw",
    suffix=".bw",
    n_jobs=2,                # each worker holds a genome-wide coverage vector
    # blacklist= takes an ENCODE blacklist BED and drops those intervals from
    # every group. The build script does not pass it, so the figures below are
    # unmasked coverage.
)
# writes bw/<cell_type>.bw, one per group, keyed by group in the returned dict
```

With too many `n_jobs` workers, the writer runs out of memory and fails partway
through the groups. `groupby="leiden"` gives one BigWig per cluster instead.

The other ATAC tools write the same files:

- **An `ArchRProject`**: `getGroupBW(groupBy = "CellType", tileSize = 25)`
  writes one BigWig per group. `normMethod = "ReadsInTSS"` normalizes by
  signal-in-TSS; `"nCells"` and `"nFrags"` are the alternatives
- **A barcoded ATAC BAM** (Cell Ranger ATAC, or a Signac workflow's input):
  split it with `sinto filterbarcodes` as for RNA, then run `bamCoverage` on
  each with `--binSize 25 --normalizeUsing CPM --extendReads`. `RPGC` also needs
  `--effectiveGenomeSize`
- **A `fragments.tsv.gz` alone**: filter it to each cluster's barcodes, then
  `bedtools genomecov -bg` and `bedGraphToBigWig` per group. This route is
  unnormalized, so scale each group yourself (1e6 / total fragments for CPM)
  before the conversion

## Load the RNA rows

One `MultiQuantitativeTrack` holds the set, one `BigWigAdapter` subadapter per
cell type with its `name`, `color`, and `group`. The fence lists the first RNA
rows in the figure below; the build script writes all of them, and the hosted
config, https://jbrowse.org/code/jb2/main/test_data/scrna_pbmc5k/config.json,
has them as `pbmc5k_scrna_pseudobulk_hg38`. Swap each `uri` for a BigWig your
pooling step wrote:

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

In [grammar-of-graphics](/docs/config_guides/mark_display) terms, a
[`mark`](/docs/config/linearwiggledisplay/#slot-mark) is the shape drawn and
`encoding.y` is the y scale. `bar` compares peak shape, and `rect`, which the
track menu switches to, maps score to color and fits more rows. The rows share
one axis, and its `log` type, floored at 1 CPM by `domainMin`, keeps a dim row
readable beside a bright one such as _LYZ_ in monocytes.

Set three things in the `subadapters` list from the single-cell object:

- the order: JBrowse draws the subadapters in the order given, so group them by
  lineage
- `color`: copy the cluster color from your analysis, so a cell type matches its
  UMAP color
- `group`: the sidebar tree branches on it, and [](/docs/user_guides/clustering)
  clusters rows within each group

Marker genes, one per cell type, open side by side: _CD40LG_, _LINC02446_,
_SPON2_, _CD22_, _S100A12_, _HES4_, _ENHO_, _LRRC26_ and _GNG11_. 10x 3' kits
sequence the 3' end of each transcript, so coverage is a spike near the
polyadenylation site. Type each gene's 3' end into the location box; the first
window reaches further left, since the row labels cover the start of the view:

```text
chrX:136,654,390-136,662,390 chr12:10,556,794-10,560,794 chr4:1,164,931-1,168,931 chr19:35,345,361-35,349,361 chr1:153,371,710-153,375,710 chr1:996,963-1,000,963 chr9:34,519,042-34,523,042 chr9:137,166,757-137,170,757 chr7:93,926,610-93,930,610
```

<Figure caption="The per-cell-type BigWigs as one MultiQuantitativeTrack over the nine marker loci, in the order of the rows they mark. The tallest peaks run down a diagonal, from CD40LG in the CD4 T row to GNG11 in the platelet row, where few cells give a thin grey spike." src="/img/scrna/marker_panel.png" />

## Add one row per cell from a Zarr store {#per-cell-coverage-rows-from-a-zarr-store}

A pseudobulk RNA row sums thousands of cells. A Zarr store holding a
cells-by-bins coverage matrix adds the cells themselves, one row each, under the
pooled rows.

The `MultiWiggleZarrAdapter` from
[`jbrowse-plugin-zarr`](https://github.com/cmdcolin/jbrowse-plugin-zarr) reads
the store, the same adapter [](/docs/tutorials/population_cnv) uses for the 1000
Genomes panel. The build step writes the cell list, bin size and row colors as
attributes of the store. Install `Zarr` from the
[plugin store](/docs/user_guides/plugin_store), or name it in `config.json`:

```json
{
  "plugins": [{ "storePlugin": "Zarr" }]
}
```

With the plugin loaded, the store is one track. The figure reads the hosted
store, https://jbrowse.org/demos/scrna_pbmc5k/percell.zarr, a directory of
chunks that 404s at its root but loads as a `uri`. For your own cells, `uri`
points at a store with the same layout, built by the reproduce script below:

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

A relative `uri` resolves against the config that holds it, so the store is
served as static files beside `config.json`.

The store covers the marker windows, where the cells have reads, which keeps it
small. The lookup is by chromosome name, so the build script picks one marker
per chromosome.

Type `chr12:69,353,000-69,354,500` into the location box, the 3' end of _LYZ_,
where the 3' kit's reads land:

<Figure caption="The pseudobulk rows at LYZ above the cells they sum, ordered by cell type and colored to match. The monocyte and cDC rows carry LYZ across the window; the other rows only at its 3' end." src="/img/scrna/percell_lyz.png" />

Set three things for the per-cell rows:

- **Order the rows by cell type.** Thousands of rows in a few hundred pixels is
  under a pixel each, so a block is visible only if its cells are adjacent. The
  `group` each cell has in the store's attributes sets that order and the
  sidebar tree
- **Pin the score axis.** A low `domainMax` puts one UMI a visible fraction up
  the color ramp, whereas autoscale takes its maximum from the tallest single
  cell in view
- **Color by source.** Each row fades from white to its cell type's color as its
  count rises, so a block reads in the hue of its pseudobulk row

## Show both tracks under the UMAP in a web page

A web page of your own can mount the view under the UMAP of the same cells. Open
the
[single-cell UMAP example](https://jbrowse.org/storybook/lgv/single-cell-umap/),
which mounts `@jbrowse/react-linear-genome-view2` at _MS4A1_ with the pooled and
per-cell RNA tracks open:

<Figure caption="The page's UMAP above the embedded view at MS4A1, whose pooled and per-cell rows carry each cell type's UMAP color. Only the B rows carry MS4A1, pooled and per cell alike." src="/img/scrna/umap_embed.png" />

The page draws the UMAP itself, on a canvas, from two files hosted beside the
BigWigs:

- `cells.json` lists each cell's UMAP position and cell type, each cell type's
  name, group and color, and the genes the UMAP can be colored by with their
  locations
- `expr.bin` holds each cell's expression of those genes, scaled to each gene's
  maximum

Click clusters or legend swatches to narrow the pooled track to those cell
types, and click one again to drop it. The per-cell rows stay as they are. The
page hands the clicked names to the pooled track's display:

<!-- include: products/jbrowse-react-linear-genome-view/examples-site/src/examples/SingleCellUmap.tsx#pickCellType -->

```tsx
function pickCellType(name: string) {
  const next = selected.includes(name)
    ? selected.filter(t => t !== name)
    : [...selected, name]
  setSelected(next)
  const display = view.getTrack(TRACK_ID)?.activeDisplay as
    | WiggleDisplayModel
    | undefined
  display?.setRowFocus(next.length ? next : undefined)
}
```

Clicking a gene in the view that `cells.json` lists, or choosing one in the
page's select, colors the cells by its expression. The select also moves the
view to the gene. The whole page is
[one file](https://github.com/GMOD/jbrowse-components/blob/main/products/jbrowse-react-linear-genome-view/examples-site/src/examples/SingleCellUmap.tsx).

## Color the UMAP by a clicked gene in a notebook

A Jupyter notebook that already holds the labeled cells can draw their UMAP
above a JBrowse view of the pooled rows, with [](/docs/jbrowse_anywidget). A
click on a gene in the view reports its feature back to Python, which colors the
UMAP by that gene's expression:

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

Click _MS4A1_ in the gene track. The UMAP recolors by its expression, which
lights up the B cluster, the cells whose pooled row carries the reads:

<Figure caption="After a click on the MS4A1 transcript (outlined), the scanpy UMAP is colored by its expression: only the ring-shaped cluster at the left lights up, the B cells, whose pooled row is the only one carrying MS4A1 reads." src="/img/scrna/umap_notebook.png" />

## Load the ATAC rows

The ATAC BigWigs written under _From ATAC fragments_ load the same way, as a
second track. The fence lists some of the cell types the figure draws; the
[ATAC build script](#reproduce-it-end-to-end) writes the whole list, and the
hosted demo config,
https://jbrowse.org/code/jb2/main/test_data/config_demo.json, has it as
`pbmc5k_scatac_pseudobulk_hg38`:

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

Type both into the location box to open _CD8A_ and _MS4A1_ side by side:

```text
chr2:86,780,000-86,820,000 chr11:60,450,000-60,490,000
```

<Figure caption="The per-cell-type ATAC BigWigs as one MultiQuantitativeTrack over CD8A and MS4A1 side by side. CD8A is on the minus strand: its 3' end (left) opens only in the CD8, MAIT and NK rows, while the peak by its promoter (right) shows in most rows. MS4A1 opens only in the B rows." src="/img/scatac/pbmc5k_marker_swap.png" />

[CATlas](https://www.catlas.org/) serves hg38 per-cell-type accessibility, one
file per cell type, from
`https://decoder-genetics.wustl.edu/catlasv1/humanenhancer/data/bw/`; its URLs
go into the `subadapters` list like the PBMC files. Percent-encode the `+` in a
cell-type name (`T_lymphocyte_2_CD4%2B.bw`); left unencoded, the URL breaks and
the row loads with no data.

## Condition AlphaGenome 2 on each RNA label's own cells

A 10x Multiome experiment reads RNA and ATAC from the same cells, so its RNA
labels name the ATAC rows directly. AlphaGenome 2 takes each label's own RNA
counts as its condition, embeds those cells and imputes their scATAC from the
embedding.

The build script on [](/docs/tutorials/alphagenome2_singlecell) clusters the
Multiome RNA, labels the clusters with the marker panels the RNA build script
uses, and predicts each label's scATAC at the PBMC marker loci:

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

The script also reads the same barcodes' fragments by region from 10x's hosted
fragments file and counts each label's Tn5 cuts, both ends of every fragment,
per cell in 200 bp bins, and averages the predicted rows over the same bins. The
measured track, `pbmc_multiome_scatac_measured`, lists the same rows as the
predicted one, each `uri` ending `.measured.bw`:

```json addtrack loc=chr2:86,780,000..86,820,000
{
  "type": "MultiQuantitativeTrack",
  "trackId": "pbmc_multiome_scatac_predicted",
  "name": "AlphaGenome 2 scATAC imputed from each RNA label's cells (10x PBMC Multiome 3k, marker loci)",
  "category": ["AlphaGenome 2"],
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "subadapters": [
      {
        "type": "BigWigAdapter",
        "name": "CD8 T",
        "group": "T cell",
        "color": "#279e68",
        "uri": "https://jbrowse.org/demos/alphagenome2_singlecell/pbmc_multiome/CD8_T.predicted.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "NK",
        "group": "NK",
        "color": "#d62728",
        "uri": "https://jbrowse.org/demos/alphagenome2_singlecell/pbmc_multiome/NK.predicted.bw"
      },
      {
        "type": "BigWigAdapter",
        "name": "B",
        "group": "B cell",
        "color": "#ff7f0e",
        "uri": "https://jbrowse.org/demos/alphagenome2_singlecell/pbmc_multiome/B.predicted.bw"
      }
    ]
  },
  "displayDefaults": {
    "mark": "bar",
    "height": 300,
    "encoding": { "y": { "axis": { "title": "predicted scATAC" } } }
  }
}
```

The hosted config,
https://jbrowse.org/demos/alphagenome2_singlecell/config.json, has both tracks
with every row. The BigWigs cover only the marker loci, so the rows are empty
elsewhere. Open _CD8A_ and _MS4A1_ again, under that config's NCBI RefSeq -
RefSeq Curated genes:

```text
chr2:86,780,000-86,820,000 chr11:60,450,000-60,490,000
```

<Figure caption="Measured Multiome ATAC per RNA label (top) above AlphaGenome 2's ATAC predicted from each label's cells (bottom), over CD8A and MS4A1. Grey bands mark CD8A's 3' end and the MS4A1 promoter." src="/img/scatac/pbmc_multiome_predicted_vs_measured.png" />

Toward the 3' end of _CD8A_ the measured CD8 T row is taller than NK, and the
prediction reverses them: its CD8 T peaks are far below its NK peaks. The
predicted _CD8A_ promoter is open in every row, the myeloid rows included, where
the measured myeloid rows are weaker. At the _MS4A1_ promoter the prediction
gives both T cell rows, NK and pDC a peak below B's; among the measured rows,
only B peaks there.

## Check a label against its own cells

A pooled row hides which cells its fragments came from. The fragments file draws
as it is, a row per cell, and a table of cells supplies the labels, so trying
another grouping needs no new BigWig. The build script writes both files for the
marker loci: `fragments.bed.gz`, whose header names a `barcode` column, and
`cells.tsv`, with a line per cell:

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

To band the same rows by cluster, choose **Group by → Cluster** in the track
menu. A label that covers two kinds of cell shows as clusters that disagree. The
figure's last track, "T cell clusters, colored by a CD4 T panel with IL7R, TCF7
and CCR7", shows such a label. It keeps only the T cell clusters and colors them
as that panel labels them: clusters 5, 6 and 10 CD4 T (blue), cluster 4 CD8 T
(green).

<Figure caption="CD8A in the 10x PBMC Multiome: measured ATAC per RNA label (top), its fragments with a row per cell, banded by label (middle), and the T cell clusters alone, blue for CD4 T and green for CD8 T under a panel with IL7R, TCF7 and CCR7 (bottom)." src="/img/scatac/pbmc_multiome_fragments.png" />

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
as cluster 4's do, while few of all the cells in clusters 5 and 6 have one.
Cluster 10 is naive CD8 T cells, which express _IL7R_, _TCF7_ and _CCR7_ as
naive CD4 T cells do. The build script's CD4 T panel leaves those genes out, so
the table and the tracks above label cluster 10 CD8 T.

One cell yields few fragments, so an empty stretch of a row does not mean closed
chromatin.

## Load a plain list of BigWigs as one track

Without per-row names, colors or groups, the `bigWigs` shorthand takes a plain
array of URLs and labels each row from its filename:

```json addtrack
{
  "type": "MultiQuantitativeTrack",
  "trackId": "scrna_pseudobulk_simple",
  "name": "scRNA pseudobulk",
  "assemblyNames": ["hg38"],
  "adapter": {
    "type": "MultiWiggleAdapter",
    "bigWigs": [
      "https://jbrowse.org/demos/scrna_pbmc5k/CD4_T.bw",
      "https://jbrowse.org/demos/scrna_pbmc5k/CD8_T.bw",
      "https://jbrowse.org/demos/scrna_pbmc5k/CD14_Mono.bw"
    ]
  }
}
```

Two workflows write the list from a set of files:

- **Add multi-row track**, in the **Add track** workflow, takes BigWig URLs one
  per line, or a JSON array of subadapter objects. On JBrowse Desktop it reads
  local `.bw` files directly, and the same form stacks BED or BigBed files, one
  row of features per file. Exporting the session gets the JSON config back out
- **`jbrowse add-track --multiwig`** takes the whole set of BigWigs in place of
  the single positional file, labeling rows from the filenames, as in the
  command below

```bash
jbrowse add-track --multiwig "$(find bw -name '*.bw' | sort | paste -sd,)" \
  --name "Pseudobulk by cell type" --assemblyNames hg38 \
  --load copy --subDir bw --out /var/www/html/jbrowse2
```

`--load copy --subDir bw` copies local files in beside `config.json`; leave both
off for BigWigs already served over HTTP. For per-row names, colors and groups,
pass a `.json` file of subadapter objects instead of the comma list.

## Reproduce it end to end

[`build_scrna_pseudobulk.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_scrna_pseudobulk.sh)
starts from 10x's filtered RNA count matrix and the BAM. It:

- clusters the cells with scanpy
- names each cluster after the canonical PBMC marker panel it scores highest on,
  and prints the whole score matrix so each call can be checked. A cluster that
  scores weakly against every panel stays unassigned
- pools each cell type's reads into one row, with the filters and CPM scaling
  above
- writes the per-cell store over the marker windows, the UMAP's data files, and
  a JBrowse instance with the pooled track

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_scrna_pseudobulk.sh
bash build_scrna_pseudobulk.sh    # builds ./scrna_pseudobulk_build
npx --yes serve scrna_pseudobulk_build/jbrowse2
```

[`build_scatac_pseudobulk.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_scatac_pseudobulk.sh)
starts from SnapATAC2's annotated release of the 10x 5k PBMC ATAC dataset, whose
[standard pipeline](https://scverse.org/SnapATAC2/tutorials/pbmc.html) and
[cell-type annotation](https://scverse.org/SnapATAC2/tutorials/annotation.html)
tutorials leave every cell filtered, clustered and labeled, with its fragments
beside its `cell_type`. The script:

- pools each cell type's fragments into one BigWig, in 25 bp bins and RPKM, as
  above
- orders the rows by lineage (T cells, NK, B cells, then myeloid) from a map
  written into the script, because in the label order stored in the object the
  rows of one lineage are far apart. To run it on your own experiment, replace
  that map
- gives each row its cluster's color from the same object, so a cell type
  matches its UMAP
- loads the set as one track over hg38 and RefSeq genes

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_scatac_pseudobulk.sh
bash build_scatac_pseudobulk.sh    # builds ./scatac_pseudobulk_build
npx --yes serve scatac_pseudobulk_build/jbrowse2
```

Rows that stay open everywhere usually mean the normalization step was skipped,
since an unnormalized group's height tracks its cell count.

[`build_alphagenome2_singlecell.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_alphagenome2_singlecell.sh)
starts from 10x's 3k PBMC Multiome count matrix and fragments file. Beside the
tracks of [](/docs/tutorials/alphagenome2_singlecell), it:

- clusters and labels the RNA cells with the same marker panels as the RNA
  script
- predicts each label's scATAC at six marker loci, conditioned on up to 128 of
  its cells' RNA counts
- counts each label's Tn5 cuts per cell over the same windows from the same
  barcodes' fragments, read by region and never downloaded
- writes both sets as tracks with the same rows, colors and groups
- writes the labeled cells' fragments over those windows as a BED, and each
  cell's label and cluster as a table

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_alphagenome2_singlecell.sh
# BASE=. writes track URIs relative to config.json, for a local copy
ALPHAGENOME_API_KEY=your_key BASE=. bash build_alphagenome2_singlecell.sh
```

## See also

- [](/docs/tutorials/rnaseq)
- [](/docs/tutorials/chromhmm)
- [](/docs/tutorials/alphagenome2_singlecell)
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
- [sinto `filterbarcodes`](https://timoast.github.io/sinto/basic_usage.html) and
  [deepTools `bamCoverage`](https://deeptools.readthedocs.io/en/develop/content/tools/bamCoverage.html)
  for the split-the-BAM route, and deepTools'
  [normalization methods](https://github.com/deeptools/deepTools/wiki/Normalizations)

## Citations

- Zhang et al. (2021).
  [A single-cell atlas of chromatin accessibility in the human genome](https://www.sciencedirect.com/science/article/pii/S0092867421012794),
  and its [resource portal](https://www.catlas.org/), the published atlas a
  track reads without building anything

[^inline]:
    The BigWigs can also be viewed inline from the clustering environment
    through the [Python anywidget interface](/docs/jbrowse_anywidget) or
    [](/docs/jbrowser).
