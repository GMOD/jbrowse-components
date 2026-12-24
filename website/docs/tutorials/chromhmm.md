---
title: Chromatin states across many cell types
sidebar_label: ChromHMM chromatin states
description:
  Merge one ChromHMM segmentation per cell type into a single track with a row
  per cell type, then narrow it to the cell types you want to compare
guide_category: Tutorials
tutorial_category: Epigenomics & single cell
---

ChromHMM reads histone-mark data and labels every stretch of the genome with a
state, such as promoter, enhancer or repressed, once per cell type. Stacking the
cell types shows which ones switch a region on. We compare fibroblasts from the
lung and from the foreskin at the _HOXA_ genes, which tell cells where in the
body they are, using the 127 cell types and tissues of the Roadmap Epigenomics
project.

<Figure src="/img/chromhmm_hoxa_fibroblasts.png" caption="Chromatin states over HOXA. Lung fibroblasts keep the left end of the cluster active (red, green), foreskin fibroblasts the right end, and stem cells keep it repressed (grey, olive)." />

## Prerequisites

- A web browser, to follow along: the tracks read hosted files.
- To merge files of your own: `wget`, htslib (`bgzip`, `tabix`), and `node` for
  the [JBrowse CLI](/docs/cli).
- For the build scripts: also `curl`, `python3` and `bedToBigBed`.

<!-- BEGIN GENERATED TUTORIAL_INSTALL htslib,node,jbrowse-cli,bedToBigBed -->

```bash
# Debian/Ubuntu
sudo apt install tabix nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge htslib nodejs ucsc-bedtobigbed
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://hgdownload.soe.ucsc.edu/admin/exe/linux.x86_64/bedToBigBed
chmod +x ~/.local/bin/bedToBigBed
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL htslib,node,jbrowse-cli,bedToBigBed -->

## The data

Two sets of 15-state segmentations on hg19: ENCODE's nine cell lines, which show
the merge, and Roadmap's 127 epigenomes, which the figure draws. You don't need
these files to follow the page. The merge step takes your own ChromHMM output.

| What it is                                                                                      | File                                                                                                                                                              |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The ENCODE Broad HMM segmentation BEDs, one per cell type, merged into the multi-row file below | [wgEncodeBroadHmm/](http://hgdownload.soe.ucsc.edu/goldenPath/hg19/encodeDCC/wgEncodeBroadHmm/)                                                                   |
| The Roadmap segmentations, fetched either individually or as the whole-compendium tarball       | [final/](https://egg2.wustl.edu/roadmap/data/byFileType/chromhmmSegmentations/ChmmModels/coreMarks/jointModel/final/)                                             |
| The row labels, tissue groups and tissue colors, `EID_metadata.tab`                             | [EID_metadata.tab](https://egg2.wustl.edu/roadmap/data/byFileType/metadata/EID_metadata.tab)                                                                      |
| The state colors, since the Roadmap segmentations themselves have none                          | [colormap_15_coreMarks.tab](https://egg2.wustl.edu/roadmap/data/byFileType/chromhmmSegmentations/ChmmModels/coreMarks/jointModel/final/colormap_15_coreMarks.tab) |

<details>
<summary>Read by URL (no download needed)</summary>

| What it is                                                                        | File                                                                                                                                                                                                       |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Both merged files, rehosted as bigBeds so the tracks below load without the build | [wgEncodeBroadHmm.multirow.bb](https://jbrowse.org/demos/chromhmm/wgEncodeBroadHmm.multirow.bb)<br>[roadmap_15state_127epigenomes.bb](https://jbrowse.org/demos/chromhmm/roadmap_15state_127epigenomes.bb) |

</details>

## Merge one BED per cell type into one file

[ChromHMM](https://compbio.mit.edu/ChromHMM/) writes one `_dense.bed` file per
cell type, with the state in the `name` column and its color in `itemRgb`.
Adding a last column with the cell type lets them share one file, which JBrowse
then splits into a row per cell type:

```text
#chrom  chromStart  chromEnd  name               score  strand  thickStart  thickEnd  itemRgb      cellType
chr1    10000       10600     15_Repetitive/CNV  0      .       10000       10600     245,245,245  GM12878
chr1    10000       10600     15_Repetitive/CNV  0      .       10000       10600     245,245,245  K562
```

ENCODE's files download from UCSC:

```bash
for cell in Gm12878 H1hesc K562 Hepg2 Huvec Hmec Hsmm Nhek Nhlf; do
  wget -c "http://hgdownload.soe.ucsc.edu/goldenPath/hg19/encodeDCC/wgEncodeBroadHmm/wgEncodeBroadHmm${cell}HMM.bed.gz"
done
```

The first line, starting with `#`, names the columns. For your own files, change
the list and the file name; they can be gzipped or not:

<!-- from: scripts/build_chromhmm_multirow.sh -->

```bash
# Each entry pairs a file's name token with the row label its segments get
CELL_TYPES=(
  Gm12878:GM12878
  H1hesc:H1-hESC
  K562:K562
  Hepg2:HepG2
  Huvec:HUVEC
  Hmec:HMEC
  Hsmm:HSMM
  Nhek:NHEK
  Nhlf:NHLF
)

# awk appends the label to every segment of its file, and drops the `track` line
# that ChromHMM puts at the top. gzip -f passes an uncompressed file through
{
  printf '#chrom\tchromStart\tchromEnd\tname\tscore\tstrand\tthickStart\tthickEnd\titemRgb\tcellType\n'
  for entry in "${CELL_TYPES[@]}"; do
    gzip -dcf "wgEncodeBroadHmm${entry%%:*}HMM.bed.gz" |
      awk -v c="${entry##*:}" 'BEGIN{OFS="\t"} !/^track/ {print $0, c}'
  done
} > multirow.bed

# `sort-bed` is `sort -k1,1 -k2,2n` with the #-defline kept on top, and pins
# LC_ALL=C so nine files' worth of refnames group the same way everywhere
jbrowse sort-bed multirow.bed | bgzip > multirow.bed.gz
tabix -f -C -p bed multirow.bed.gz
```

## Load the merged file with a row per cell type

Both sets are on hg19, so load that genome and its genes:

```json addassembly genome=hg19
{
  "name": "hg19",
  "uri": "https://hgdownload.soe.ucsc.edu/goldenPath/hg19/bigZips/hg19.2bit",
  "refNameAliases": {
    "uri": "https://hgdownload.soe.ucsc.edu/goldenPath/hg19/bigZips/hg19.chromAlias.txt"
  }
}
```

```json addtrack loc=chr7:27,110,000-27,300,000
{
  "type": "FeatureTrack",
  "trackId": "ncbi_gff_hg19",
  "name": "NCBI RefSeq genes",
  "assemblyNames": ["hg19"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "https://s3.amazonaws.com/jbrowse.org/genomes/hg19/ncbi_refseq/GRCh37_latest_genomic.sort.gff.gz"
  }
}
```

Roadmap's epigenomes merge the same way, and the result is hosted. `rows` names
the column that splits the track into rows. The colors come from the file, and
`scale.names` gives each one its name in the key, since a BED holds a color
without saying what it means:

```json addtrack loc=chr7:27,110,000-27,265,000
{
  "type": "FeatureTrack",
  "trackId": "roadmap_chromhmm_multirow_hg19",
  "name": "ChromHMM chromatin state (Roadmap, 127 epigenomes)",
  "uri": "https://jbrowse.org/demos/chromhmm/roadmap_15state_127epigenomes.bb",
  "assemblyNames": ["hg19"],
  "category": ["Roadmap Epigenomics", "Chromatin state"],
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "rows": "cellType",
      "encoding": {
        "color": {
          "scale": {
            "type": "identity",
            "domain": [
              "rgb(255,0,0)",
              "rgb(255,69,0)",
              "rgb(50,205,50)",
              "rgb(0,128,0)",
              "rgb(0,100,0)",
              "rgb(194,225,5)",
              "rgb(255,255,0)",
              "rgb(102,205,170)",
              "rgb(138,145,208)",
              "rgb(205,92,92)",
              "rgb(233,150,122)",
              "rgb(189,183,107)",
              "rgb(128,128,128)",
              "rgb(192,192,192)",
              "rgb(255,255,255)"
            ],
            "names": [
              "1 Active TSS",
              "2 Flanking active TSS",
              "3 Transcribed 5'/3' flank",
              "4 Strong transcription",
              "5 Weak transcription",
              "6 Genic enhancer",
              "7 Enhancer",
              "8 ZNF genes / repeats",
              "9 Heterochromatin",
              "10 Bivalent TSS",
              "11 Flanking bivalent",
              "12 Bivalent enhancer",
              "13 Repressed Polycomb",
              "14 Weak repressed Polycomb",
              "15 Quiescent / low"
            ]
          },
          "legend": { "title": "Chromatin state" }
        }
      },
      "height": 700
    }
  ]
}
```

For your own merge, set `uri` to `multirow.bed.gz`, add `"csi": true`, which
finds the index beside it, and list your model's colors.

## Narrow the rows to the cell types you are comparing

With 127 rows, each is a few pixels tall. `rows.kept` picks a subset and
`rows.sort` sets its order, here two lung fibroblasts, two foreskin fibroblasts
and two lines of embryonic stem cells over the _HOXA_ cluster:

```json session
{
  "defaultSession": {
    "name": "HOXA fibroblasts",
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "hg19",
        "loc": "chr7:27,110,000-27,265,000",
        "tracks": [
          "ncbi_gff_hg19",
          {
            "trackId": "roadmap_chromhmm_multirow_hg19",
            "rows": {
              "field": "cellType",
              "sort": [
                "NHLF Lung Fibroblast Primary Cells",
                "IMR90 fetal lung fibroblasts Cell Line",
                "Foreskin Fibroblast Primary Cells skin01",
                "Foreskin Fibroblast Primary Cells skin02",
                "H1 Cells",
                "H9 Cells"
              ],
              "kept": [
                "NHLF Lung Fibroblast Primary Cells",
                "IMR90 fetal lung fibroblasts Cell Line",
                "Foreskin Fibroblast Primary Cells skin01",
                "Foreskin Fibroblast Primary Cells skin02",
                "H1 Cells",
                "H9 Cells"
              ]
            },
            "height": 240
          }
        ]
      }
    ]
  }
}
```

That is the figure at the top of the page. Lung fibroblasts keep _HOXA1_ to
_HOXA7_ active and foreskin fibroblasts _HOXA9_ to _HOXA13_, the same boundary
[Rinn et al. 2007](https://doi.org/10.1016/j.cell.2007.05.022) mapped. The stem
cells keep neither active.

In the app, **Edit colors/arrangement...** in the track menu opens a table that
hides, shows, sorts and moves rows.

## Filter the states and cluster the rows {#the-legend-filtering-and-row-order}

Most of any cell type is quiet, so the interesting states can be hard to see:

- The **Categories** submenu of the track menu has a checkbox per state. Uncheck
  the quiescent and repressed ones to leave promoters, enhancers and
  transcription.
- **Clustering → Cluster rows by similarity...** puts cell types with similar
  states in view next to each other and draws a tree beside them.
- Right-click a state and pick **Sort rows by color here** to order the rows by
  the state each has at that base.

<Video src="/media/epigenomics/chromhmm_cluster.mp4" caption="Cluster rows by similarity on the Roadmap epigenome track, which redraws the rows in blocks with a dendrogram." />

To band the rows by tissue, see
[the multi-row guide](/docs/user_guides/multirow_feature_track#ordering-and-clustering-rows).

## Reproduce it end to end

[`build_chromhmm_multirow.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_chromhmm_multirow.sh)
builds the ENCODE track. It:

- Downloads the segmentation BEDs, merges them and indexes the result.
- Converts the merge to a bigBed.
- Downloads JBrowse and writes a `config.json` that opens on _HOXA_.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_chromhmm_multirow.sh
bash build_chromhmm_multirow.sh         # builds ./chromhmm_build/jbrowse2
npx --yes serve chromhmm_build/jbrowse2 # then open the printed URL
```

[`build_chromhmm_roadmap.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_chromhmm_roadmap.sh)
builds the Roadmap track by the same merge. Roadmap's files have no colors, so
the script adds each state's color from the project's color table, and names
each row from its metadata table.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_chromhmm_roadmap.sh
EIDS=E003,E116,E123,E127 bash build_chromhmm_roadmap.sh
npx --yes serve chromhmm_roadmap_build/jbrowse2
```

`EIDS` picks a subset. Leave it out for every epigenome, which takes tens of
minutes and gigabytes of scratch space.

## See also

- [](/docs/user_guides/multirow_feature_track)
- [](/docs/config_guides/grouping_and_ordering)
- [](/docs/user_guides/clustering)
- [](/docs/tutorials/scrna_pseudobulk)
- [](/docs/tutorials/tcga_cohort_cnv)
- [](/docs/tutorials/chipseq_peaks)

## Citations

- Ernst and Kellis (2012).
  [ChromHMM: automating chromatin-state discovery and characterization](https://doi.org/10.1038/nmeth.1906)
- Roadmap Epigenomics Consortium (2015).
  [Integrative analysis of 111 reference human epigenomes](https://doi.org/10.1038/nature14248)
- Rinn et al. (2007).
  [Functional demarcation of active and silent chromatin domains in human HOX loci by noncoding RNAs](https://doi.org/10.1016/j.cell.2007.05.022)
