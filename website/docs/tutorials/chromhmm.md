---
title: ChromHMM chromatin states
description: Paint many-cell-type ChromHMM states in one multi-row track
guide_category: Tutorials
tutorial_category: Epigenomics & single cell
---

ChromHMM labels each region of the genome with a chromatin state, promoter,
enhancer, heterochromatin and so on, once per cell type. We:

- merge per-cell-type segmentation BEDs into one file
- load it as one feature track with a row per cell type, each segment colored by
  state, over _HOXA_
- read the state legend, hide states from it and cluster the rows by similarity
- load Roadmap's epigenomes banded by tissue group over _PAX5_, then narrow the
  rows to fibroblasts and ES cells over _HOXA_

## Prerequisites

- `wget`
- htslib (`bgzip`, `tabix`)
- `node`, for the [JBrowse CLI](/docs/cli)
- `python3`, for the [Roadmap build](#reproduce-it-end-to-end) only
- `jq`, for the Roadmap tissue groups only
- `bedToBigBed` from the
  [UCSC utilities](https://hgdownload.soe.ucsc.edu/admin/exe/), for the bigBed
  copies only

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

Two hg19 ChromHMM releases, both 15-state segmentations: UCSC's ENCODE Broad HMM
set, and the Roadmap Epigenomics compendium.

The track configs below read hosted copies of the merged files, and the page's
commands show how each was built from these. The
[build script](#reproduce-it-end-to-end) fetches everything itself. The merge
step takes your own per-cell-type segmentation BEDs.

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

## Merge the ENCODE segmentation BEDs into one file

[ChromHMM](https://compbio.mit.edu/ChromHMM/) writes one BED9 per cell type
(`Gm12878.bed`, `K562.bed`, ...), with the state in `name` (for example
`1_Active_Promoter`) and its color in `itemRgb`. The
[UCSC ENCODE Broad HMM](http://hgdownload.soe.ucsc.edu/goldenPath/hg19/encodeDCC/wgEncodeBroadHmm/)
15-state BEDs concatenate into one BED with a trailing `cellType` field, which
the multi-row feature display turns into one row per value, so any number of
cell types share one config, one adapter and one fetch:

```text
#chrom  chromStart  chromEnd  name               score  strand  thickStart  thickEnd  itemRgb      cellType
chr1    10000       10600     15_Repetitive/CNV  0      .       10000       10600     245,245,245  GM12878
chr1    10000       10600     15_Repetitive/CNV  0      .       10000       10600     245,245,245  K562
```

The adapter reads its column names from the `#`-prefixed defline. Fetch the BED
for each cell type, then merge them in one pass:

```bash
for cell in Gm12878 H1hesc K562 Hepg2 Huvec Hmec Hsmm Nhek Nhlf; do
  wget -c "http://hgdownload.soe.ucsc.edu/goldenPath/hg19/encodeDCC/wgEncodeBroadHmm/wgEncodeBroadHmm${cell}HMM.bed.gz"
done
```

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

# awk appends the label to every segment of its file
{
  printf '#chrom\tchromStart\tchromEnd\tname\tscore\tstrand\tthickStart\tthickEnd\titemRgb\tcellType\n'
  for entry in "${CELL_TYPES[@]}"; do
    gzip -dc "wgEncodeBroadHmm${entry%%:*}HMM.bed.gz" |
      awk -v c="${entry##*:}" 'BEGIN{OFS="\t"} {print $0, c}'
  done
} > multirow.bed

# `sort-bed` is `sort -k1,1 -k2,2n` with the #-defline kept on top, and pins
# LC_ALL=C so nine files' worth of refnames group the same way everywhere
jbrowse sort-bed multirow.bed | bgzip > multirow.bed.gz
tabix -f -C -p bed multirow.bed.gz
```

## Paint one row per cell type over HOXA

The Broad and Roadmap releases are both on hg19, so we load that assembly and a
RefSeq gene track:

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

The track config below opens the merged file in a multi-row feature display
partitioned on `cellType`. It reads a hosted bigBed copy of the file. For your
own merge, set `uri` to where you host `multirow.bed.gz` and add `"csi": true`,
which finds the `.csi` index beside it:

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "broad_chromhmm_multirow_hg19",
  "name": "ChromHMM chromatin state (Broad ENCODE, 9 cell types)",
  "uri": "https://jbrowse.org/demos/chromhmm/wgEncodeBroadHmm.multirow.bb",
  "assemblyNames": ["hg19"],
  "category": ["ENCODE", "Chromatin state"],
  "displays": [
    {
      "type": "LinearMultiRowFeatureDisplay",
      "rows": {
        "field": "cellType",
        "sort": [
          "GM12878",
          "H1-hESC",
          "K562",
          "HepG2",
          "HUVEC",
          "HMEC",
          "HSMM",
          "NHEK",
          "NHLF"
        ]
      },
      "encoding": {
        "color": {
          "scale": {
            "type": "identity",
            "domain": [
              "rgb(255,0,0)",
              "rgb(255,105,105)",
              "rgb(207,11,198)",
              "rgb(250,202,0)",
              "rgb(255,252,4)",
              "rgb(10,190,254)",
              "rgb(0,176,80)",
              "rgb(153,255,102)",
              "rgb(127,127,127)",
              "rgb(245,245,245)"
            ],
            "names": [
              "1 Active promoter",
              "2 Weak promoter",
              "3 Poised promoter",
              "4-5 Strong enhancer",
              "6-7 Weak enhancer",
              "8 Insulator",
              "9-10 Transcription",
              "11 Weak transcription",
              "12 Polycomb repressed",
              "13-15 Heterochromatin / repetitive"
            ]
          },
          "legend": { "title": "Chromatin state" }
        }
      },
      "height": 200
    }
  ]
}
```

In [grammar-of-graphics](/docs/config_guides/mark_display) terms,
[`rows`](/docs/config/linearmultirowfeaturedisplay/#slot-rows) assigns the rows:

- `field` is the attribute to split rows by, so every distinct `cellType`
  becomes a labeled row
- `sort` pins the rows to an order, here ENCODE's tiers; without it the rows
  sort by value

JBrowse paints each feature with its `itemRgb`, and
[`encoding.color`](/docs/config/featureencoding/#slot-color) names those colors
in the key: an identity scale paints the file's own colors, and `scale.names`
labels the `scale.domain` colors in order. Written with a `field` instead,
`encoding.color` is a color scale that overrides the file's colors, mapping the
field's values through its `scale.domain` to its `scale.range`. The adapter
needs [`columnNames`](/docs/config/bedtabixadapter/#slot-columnnames) only for a
file without a defline.

Type `chr7:27,110,000-27,300,000` into the location box, the _HOXA_ cluster:

<Figure src="/img/chromhmm_encode_hoxa.png" caption="The nine ENCODE cell types over HOXA, one row each: HOXA is active (red, orange) in six lines (HepG2, HUVEC, HMEC, HSMM, NHEK, NHLF), repressed (grey) in GM12878 and K562, and poised (magenta) or repressed in H1-hESC." />

H1-hESC's magenta is `3_Poised_Promoter`.

## Filter the legend and cluster the rows {#the-legend-filtering-and-row-order}

The key lists the identity scale's `scale.domain`, each color under its
`scale.names` entry. A BED file carries each state's color but not its name, so
the key needs `scale.domain` and `scale.names` in the config. States that share
a color share an entry, so in the Broad 15-state model `4_Strong_Enhancer` and
`5_Strong_Enhancer` are one row, `4-5 Strong enhancer`.

Most of any segmentation is quiescent or heterochromatic. The track menu has
these actions for reading the rest:

- **Show → Show legend** turns the key off.
- The **Categories** submenu has a checkbox per legend entry. Uncheck the
  quiescent and repressed states to leave the promoters, enhancers and
  transcription.
- **Clustering → Cluster rows by similarity...** reorders the rows by the state
  each has across the region in view and draws the dendrogram in the sidebar.
- Right-click a state and pick **Sort rows by color here** to rank the rows by
  the state each has at that base.

## Load Roadmap's epigenomes and group them by tissue

The ENCODE lines are a small sample of tissues. The
[Roadmap Epigenomics](https://egg2.wustl.edu/roadmap/web_portal/chr_state_learning.html)
15-state segmentations of the Roadmap epigenomes merge the same way, into one
track and one fetch, and the merged file is hosted. Their state names are
mnemonics (`12_EnhBiv`, `14_ReprPCWk`), so this track labels its colors with
`scale.type: "identity"`: each block is still painted with the file's `itemRgb`,
and `scale.names` spells out the `scale.domain` colors in order.

The hosted
[demo config](https://jbrowse.org/code/jb2/main/test_data/config_demo.json) also
sets `rows.sort`, `rows.groups` and `rows.color`; the next steps build them:

```json addtrack loc=chr9:36,500,000-37,350,000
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
          }
        }
      },
      "height": 700
    }
  ]
}
```

With a row per epigenome in one track, a row is a few pixels tall and its label
barely legible, so we group the rows by the Roadmap tissue groups with three
settings:

- [`rows.groups`](/docs/config/markrows/#slot-groups) tags each row with a
  `group`, taking one `{ match, group }` per tissue, where `match` is a regex
  over the row names
- [`facet`](/docs/config/linearmultirowfeaturedisplay/#slot-facet) `"group"`
  splits the display into stacked sections, one per tissue
- [`rows.color`](/docs/config/markrows/#slot-color) with `field: "group"` is a
  color scale on each row's label bar that pairs each tissue with a color

The blocks are still painted in their `itemRgb` state colors, so the tissue
color appears on the label bar alone. Two tissues look like this:

```json
{
  "facet": "group",
  "rows": {
    "field": "cellType",
    "groups": [
      { "match": "^(Adipose Nuclei)$", "group": "Adipose" },
      {
        "match": "^(Aorta|Fetal Heart|Left Ventricle|Right Atrium|Right Ventricle)$",
        "group": "Heart"
      }
    ],
    "color": {
      "field": "group",
      "scale": {
        "domain": ["Adipose", "Heart"],
        "range": ["#AF5B39", "#D56F80"]
      }
    }
  }
}
```

The `rows.groups` and `rows.color` lists come from the `GROUP` and `COLOR`
columns of
[`EID_metadata.tab`](https://egg2.wustl.edu/roadmap/data/byFileType/metadata/EID_metadata.tab).[^encode2012]
One `jq` call writes them from the `STD_NAME` column, escaping the regex
metacharacters in the names. Two epigenomes share a name, and the hosted file
tells them apart by a mnemonic in parentheses, which the end of each `match`
allows for:

```bash
wget -c https://egg2.wustl.edu/roadmap/data/byFileType/metadata/EID_metadata.tab
jq -R -s 'split("\n")[1:-1] | map(split("\t")) | group_by(.[1])
  | { groups: map({ match: ("^(" + (map(.[4] | gsub("(?<c>[.()+*?\\[\\]^$|\\\\{}])"; "\\" + .c)) | join("|")) + ")( \\(.+\\))?$"),
                    group: .[0][1] }),
      color: { field: "group",
               scale: { domain: map(.[0][1]), range: map(.[0][2]) } } }' EID_metadata.tab > tissues.json
```

Merge `groups` and `color` from `tissues.json` into the display's `rows`.

The hosted track orders the rows by tissue group through `rows.sort` and leaves
`facet` out, so clustering runs over all the rows together and the label bars
show which tissues a cluster spans. The PAX5 figure adds `facet` with this
`sort`, which stacks the groups in the order of
[Roadmap Epigenomics 2015](https://doi.org/10.1038/nature14248) Fig. 3a:

```json
{
  "facet": {
    "field": "group",
    "sort": [
      "IMR90",
      "ESC",
      "iPSC",
      "ES-deriv",
      "Blood & T-cell",
      "HSC & B-cell",
      "Mesench",
      "Myosat",
      "Epithelial",
      "Neurosph",
      "Thymus",
      "Brain",
      "Adipose",
      "Muscle",
      "Heart",
      "Sm. Muscle",
      "Digestive",
      "Other",
      "ENCODE2012"
    ]
  }
}
```

Type `chr9:36,500,000-37,350,000` into the location box, _PAX5_ with about 300
kb either side:

<Figure src="/img/chromhmm.png" caption="All 127 Roadmap epigenomes over PAX5, banded by tissue group with facet. The B-cell rows carry transcription (green) and genic enhancers (yellow-green) the length of the boxed gene; one H9-derived neuronal row is transcribed there too, without the enhancers."/>

## Narrow the rows to fibroblasts and ES cells

With epigenome names listed in `rows.sort` (the order) and `rows.kept` (the
subset), the same track narrows to lung fibroblasts, foreskin fibroblasts and ES
cells over HOXA, which reproduces the chromatin domains
[Rinn et al. 2007](https://doi.org/10.1016/j.cell.2007.05.022) mapped in
fibroblasts from different parts of the body:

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

**Advanced → Edit plot...** in the track menu shows `rows` with its `sort` and
`kept` as text and applies the same subset to an open track live.

<Figure src="/img/chromhmm_hoxa_fibroblasts.png" caption="Lung fibroblasts mark HOXA1-A7 active (red and orange TSS states, green transcription) and foreskin fibroblasts HOXA9-A13, while the ES cells H1 and H9 keep the whole cluster repressed or bivalent (grey, pink, olive)."/>

**Clustering → Cluster rows by similarity...** in the track menu replaces the
tissue order with one derived from the data at whatever locus is in view.

<Video src="/media/epigenomics/chromhmm_cluster.mp4" caption="Cluster rows by similarity on the Roadmap epigenome track, which redraws the rows in blocks with a dendrogram." />

## Reproduce it end to end

[`build_chromhmm_multirow.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_chromhmm_multirow.sh)
does the whole path. The script:

- Downloads the segmentation BEDs.
- Merges them, then bgzips and indexes the result.
- Converts the sorted merge to the bigBed the hosted track reads.
- Downloads JBrowse and writes the `config.json` above, opening on HOXA.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_chromhmm_multirow.sh
bash build_chromhmm_multirow.sh         # builds ./chromhmm_build/jbrowse2
npx --yes serve chromhmm_build/jbrowse2 # then open the printed URL
```

The bigBed needs an autoSql file naming the two columns past BED8, `itemRgb` and
`cellType`, which the script writes as `chromHmmMulti.as`:

<!-- from: scripts/build_chromhmm_multirow.sh -->

```bash
bedToBigBed -type=bed8+2 -as=chromHmmMulti.as -tab multirow.sorted.bed hg19.chrom.sizes multirow.bb
```

[`build_chromhmm_roadmap.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_chromhmm_roadmap.sh)
builds the Roadmap epigenome track by the same merge. Roadmap's segmentations
are bare BED4, so the script fills in what the ENCODE files had:

- paints each segment its state's color from `colormap_15_coreMarks.tab`, giving
  the merged file the `itemRgb` column JBrowse colors it by
- labels each row with the epigenome's name from `EID_metadata.tab`, adding its
  mnemonic where two epigenomes share a name, so the two never merge into one
  row
- orders the rows by tissue group, so a tissue's epigenomes sit together under
  one label-bar color

One `awk` call joins the colors for an epigenome, looking each state's number
(the part of the name before the underscore) up in the colormap and appending
the `itemRgb` and `cellType` columns:

<!-- from: scripts/build_chromhmm_roadmap.sh -->

```bash
gzip -dc E128_15_coreMarks_mnemonics.bed.gz |
  awk -F'\t' -v c="NHLF Lung Fibroblast Primary Cells" 'BEGIN { OFS = "\t" }
  NR == FNR { rgb[$1] = $2; next }
  { split($4, s, "_"); print $1, $2, $3, $4, 0, ".", $2, $3, rgb[s[1]], c }' \
  colormap_15_coreMarks.tab -
```

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_chromhmm_roadmap.sh
EIDS=E003,E116,E123,E127 bash build_chromhmm_roadmap.sh
npx --yes serve chromhmm_roadmap_build/jbrowse2
```

`EIDS` picks a subset, here four of the cell types in the ENCODE track (H1,
GM12878, K562 and NHEK). Leave it out for every epigenome, which takes tens of
minutes and gigabytes of scratch.

## See also

- [](/docs/tutorials/tcga_cohort_cnv)
- [](/docs/tutorials/bxd_qtl)
- [](/docs/tutorials/analyze_trio)
- [](/docs/tutorials/scrna_pseudobulk)
- [](/docs/config_guides/mark_display_examples)
- [](/docs/tutorials/alphagenome)
- [](/docs/user_guides/clustering)
- [](/docs/config_guides/tracks)
- [](/docs/config_guides/grouping_and_ordering)

[^encode2012]:
    The groups in `EID_metadata.tab` include ENCODE2012. Roadmap folded the
    ENCODE 2012 reference epigenomes (GM12878, K562, HeLa-S3, HepG2, A549,
    HUVEC, NHEK and the rest) into the compendium as one group, which names a
    data source and spans several anatomies. The same file's `ANATOMY` column
    has finer categories, and `TYPE` holds how each sample was collected.
