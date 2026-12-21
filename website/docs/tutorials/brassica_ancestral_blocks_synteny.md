---
title: Synteny by ancestral genomic block (Arabidopsis, Brassica rapa)
sidebar_label: Synteny (ancestral crucifer blocks)
description:
  Join a published table of each Arabidopsis gene's ancestral block onto MCScan
  gene pairs with Brassica rapa, color each pair by its block, and follow one
  block to its three B. rapa copies
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
tutorial_subcategory: Ortholog tables
---

Arabidopsis, cabbage, turnip and their relatives share 24 blocks of genes, named
A to X, from the Ancestral Crucifer Karyotype, which _Arabidopsis thaliana_ has
once and _Brassica rapa_ (turnip, Chinese cabbage) mostly three times after a
genome triplication. Kim et al. 2014 published the block of each Arabidopsis
gene in a collinear pair with B. rapa, and joining that table onto gene pairs
colors each pair by its block. We:

- join the published table onto Arabidopsis and B. rapa gene pairs from
  [jcvi](https://github.com/tanghaibao/jcvi) MCScan, adding each pair's block as
  a column of a `.blocks` file
- load it as a synteny track and open it as a dotplot, each gene pair colored by
  its block
- stack Arabidopsis chromosome 4 over the three B. rapa chromosomes holding
  block U
- open the join of blocks T and U as a multi-way synteny display, one lane per
  B. rapa copy

## Prerequisites

- [jcvi](https://github.com/tanghaibao/jcvi) with the
  [LAST](https://gitlab.com/mcfrith/last) aligner
- the NCBI
  [`datasets`](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/download-and-install/)
  CLI
- [gffread](https://github.com/gpertea/gffread)
- `samtools`, `awk` and `curl`
- A running JBrowse instance (the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,gffread,jcvi,datasets,last,python -->

```bash
# Debian/Ubuntu
sudo apt install samtools gffread last-align python-is-python3
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools gffread ncbi-datasets-cli \
  last python
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat
chmod +x ~/.local/bin/datasets ~/.local/bin/dataformat
# any platform
pip install jcvi
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,gffread,jcvi,datasets,last,python -->

## The data

The Arabidopsis (TAIR10.1) and B. rapa (Chiifu v3.01) RefSeq assemblies and
annotations, each fetched by accession with the `datasets` CLI, and the block
table, Additional file 1 of
[Kim et al. 2014](https://doi.org/10.1186/1471-2164-15-606) (CC BY 4.0).

You don't need these files to follow the figures, which come from a hosted
build. The track config names local files that the
[build script](#reproduce-it-end-to-end) writes, so run it first, or follow
[the same steps](#join-the-block-table-onto-mcscan-gene-pairs) with a genome of
your own in place of B. rapa.

| What it is                                          | File                                                                                                                                                     |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arabidopsis                                         | [GCF_000001735.4_TAIR10.1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/001/735/GCF_000001735.4_TAIR10.1/)                                          |
| B. rapa                                             | [GCF_000309985.3_CAAS_Brap_v3.01/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/309/985/GCF_000309985.3_CAAS_Brap_v3.01/)                            |
| The block of each Arabidopsis gene, from Kim et al. | [12864_2014_6302_MOESM1_ESM.xlsx](https://static-content.springer.com/esm/art%3A10.1186%2F1471-2164-15-606/MediaObjects/12864_2014_6302_MOESM1_ESM.xlsx) |

## Join the block table onto MCScan gene pairs

The block table names Arabidopsis genes, so Arabidopsis is one side of every
pair, and B. rapa, or a genome of your own, is the other.

### Pair the genes with jcvi

gffread extracts each genome's CDS from its GFF3 and FASTA, and jcvi writes a
BED with the same ids. Run these for both genomes:

<!-- from: scripts/build_brassica_ack_synteny.sh -->

```bash
gffread arabidopsis.gff3 -g arabidopsis.fa -x arabidopsis.cds.fa
# --key=ID writes each mRNA's GFF3 ID into BED column 4, the name gffread gave
# its CDS; --primary_only keeps one transcript per gene
python -m jcvi.formats.gff bed --type=mRNA --key=ID --primary_only \
  arabidopsis.gff3 -o arabidopsis.bed
python -m jcvi.formats.fasta format arabidopsis.cds.fa arabidopsis.cds
```

One ortholog run then writes the gene pairs to `arabidopsis.brapa.anchors`, one
pair per line, Arabidopsis first:

<!-- from: scripts/build_brassica_ack_synteny.sh -->

```bash
# --quota=1:3 keeps, for each Arabidopsis region, at most the three blocks of
# the other genome that score best; --no_strip_names keeps the ids matching the
# BEDs
python -m jcvi.compara.catalog ortholog --no_strip_names --no_dotplot \
  --quota=1:3 arabidopsis brapa
```

### Add each pair's block

Kim et al. list each B. rapa gene with its Arabidopsis partners and their
blocks. The build script reads those into `ack_blocks.tsv`, one Arabidopsis gene
per line with its block and a color, so each block keeps one color in every view
and the blocks of one Arabidopsis chromosome differ in color:

```text
#agi	block	color
AT1G01010	A	#4e79a7
AT1G01020	A	#4e79a7
```

The anchors name each Arabidopsis gene by its RefSeq mRNA, and the table by its
AGI locus, which the RefSeq GFF3 holds in each mRNA's `locus_tag`. Araport and
Phytozome GFF3s keep the AGI elsewhere, so this step needs the RefSeq
annotation:

<!-- from: scripts/build_brassica_ack_synteny.sh -->

```bash
awk -F'\t' '$3 == "mRNA" && match($9, /locus_tag=[^;]+/) {
    agi = substr($9, RSTART + 10, RLENGTH - 10)
    match($9, /ID=[^;]+/)
    print substr($9, RSTART + 3, RLENGTH - 3) "\t" agi
  }' arabidopsis.gff3 > arabidopsis.agi.tsv
```

A second `awk` writes the pairs as a `.blocks` file with the block and its color
after the two gene ids. A pair whose Arabidopsis gene the table leaves out gets
`.`:

<!-- from: scripts/build_brassica_ack_synteny.sh -->

```bash
awk -F'\t' -v OFS='\t' '
  FILENAME == ARGV[1] { agi[$1] = $2; next }
  FILENAME == ARGV[2] { group[$1] = $2 OFS $3; next }
  /^#/ { next }
  { g = group[agi[$1]]; print $1, $2, (g == "" ? "." OFS "." : g) }
' arabidopsis.agi.tsv ack_blocks.tsv arabidopsis.brapa.anchors \
  > arabidopsis_brapa.blocks
gzip -kf arabidopsis_brapa.blocks arabidopsis.bed brapa.bed
```

```text
rna-NM_100868.3	rna-XM_009104579.3	A	#4e79a7
rna-NM_100883.3	rna-XM_033277608.1	A	#4e79a7
```

Any table of gene, group and color joins the same way, a gene family or a QTL
interval's genes as well as a block.

## Set up the Arabidopsis and B. rapa assemblies

Both genomes are hubs on [genomes.jbrowse.org](https://genomes.jbrowse.org)
under the RefSeq accessions the BEDs were built from, and each hub has an **NCBI
RefSeq - RefSeq All** gene track:

```json
{
  "name": "GCF_000001735.4",
  "displayName": "Arabidopsis thaliana",
  "sequence": {
    "type": "ReferenceSequenceTrack",
    "trackId": "GCF_000001735.4-ReferenceSequenceTrack",
    "adapter": {
      "type": "TwoBitAdapter",
      "uri": "https://hgdownload.soe.ucsc.edu/hubs/GCF/000/001/735/GCF_000001735.4/GCF_000001735.4.2bit",
      "chromSizes": "https://hgdownload.soe.ucsc.edu/hubs/GCF/000/001/735/GCF_000001735.4/GCF_000001735.4.chrom.sizes.txt"
    }
  },
  "refNameAliases": {
    "adapter": {
      "type": "RefNameAliasAdapter",
      "refNameColumnHeaderName": "ucsc",
      "uri": "https://hgdownload.soe.ucsc.edu/hubs/GCF/000/001/735/GCF_000001735.4/GCF_000001735.4.chromAlias.txt"
    }
  }
}
```

```json
{
  "name": "GCF_000309985.3",
  "displayName": "Brassica rapa",
  "sequence": {
    "type": "ReferenceSequenceTrack",
    "trackId": "GCF_000309985.3-ReferenceSequenceTrack",
    "adapter": {
      "type": "TwoBitAdapter",
      "uri": "https://hgdownload.soe.ucsc.edu/hubs/GCF/000/309/985/GCF_000309985.3/GCF_000309985.3.2bit",
      "chromSizes": "https://hgdownload.soe.ucsc.edu/hubs/GCF/000/309/985/GCF_000309985.3/GCF_000309985.3.chrom.sizes.txt"
    }
  },
  "refNameAliases": {
    "adapter": {
      "type": "RefNameAliasAdapter",
      "refNameColumnHeaderName": "ucsc",
      "uri": "https://hgdownload.soe.ucsc.edu/hubs/GCF/000/309/985/GCF_000309985.3/GCF_000309985.3.chromAlias.txt"
    }
  }
}
```

## Load the table as a synteny track

`MCScanBlocksAdapter` places each gene by its id in the BED of its column, and
`attributeColumns` names the columns after the gene ids:

- `ack_block` becomes a **Color by** mode named after it.
- `color` holds each block's color, which the `ack_block` mode paints with, so
  `color` has no mode of its own.

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "arabidopsis_brapa_ack",
  "name": "Arabidopsis vs Brassica rapa gene pairs (MCScan), by ancestral block",
  "assemblyNames": ["GCF_000001735.4", "GCF_000309985.3"],
  "adapter": {
    "type": "MCScanBlocksAdapter",
    "uri": "arabidopsis_brapa.blocks.gz",
    "genomeColumns": [
      {
        "assemblyName": "GCF_000001735.4",
        "bedLocation": "arabidopsis.bed.gz"
      },
      { "assemblyName": "GCF_000309985.3", "bedLocation": "brapa.bed.gz" }
    ],
    "attributeColumns": ["ack_block", "color"]
  }
}
```

## Open the gene pairs as a dotplot, colored by block

We'll open **Add → Dotplot view** with Arabidopsis on the horizontal axis and B.
rapa on the vertical, and turn on the track. Then:

- Pick **ack_block** under **Color by value** on the palette button in the view
  header.
- Tick **Hide unlabelled rows** on the same menu to drop the pairs with no
  block.

In [grammar-of-graphics](/docs/config_guides/mark_display) terms,
`encoding.color` maps the `ack_block` field to colors. Twenty-odd blocks are too
many colors to follow, so the session below names one block, U, in the scale's
`domain`, and `unknown` greys the rest:

```json session config=https://jbrowse.org/demos/brassica_ack/config.json
{
  "defaultSession": {
    "name": "Arabidopsis against B. rapa, by ancestral block",
    "views": [
      {
        "type": "DotplotView",
        "displayName": "Arabidopsis thaliana against Brassica rapa",
        "views": [
          {
            "assembly": "GCF_000001735.4",
            "regions": ["chr1", "chr2", "chr3", "chr4", "chr5"]
          },
          {
            "assembly": "GCF_000309985.3",
            "regions": [
              "chrA01",
              "chrA02",
              "chrA03",
              "chrA04",
              "chrA05",
              "chrA06",
              "chrA07",
              "chrA08",
              "chrA09",
              "chrA10"
            ]
          }
        ],
        "tracks": ["arabidopsis_brapa_ack"],
        "encoding": {
          "color": {
            "field": "ack_block",
            "scale": {
              "domain": ["U"],
              "range": ["#d62728"],
              "unknown": "lightgrey"
            }
          }
        },
        "filter": [{ "field": "ack_block", "valid": true }],
        "lineWidth": 3,
        "height": 760
      }
    ]
  }
}
```

<Figure caption="Arabidopsis against B. rapa, block U in red and every other block grey. U, the second half of Arabidopsis chr4, appears three times in B. rapa, on chrA01, chrA03 and chrA08: the mark of its genome triplication." src="/img/brassica_ack/dotplot.png" />

## Stack Arabidopsis chromosome 4 over three B. rapa copies

Arabidopsis chromosome 4 holds blocks O, P, T and U. We'll stack it over chrA01,
chrA03 and chrA08, the B. rapa chromosomes that hold most of block U, in a
linear synteny view:

- **Add → Linear synteny view**, with Arabidopsis above B. rapa and the track
  between them.
- Type `chr4` in the Arabidopsis row's location box, and `chrA01 chrA03 chrA08`
  in the B. rapa row's.
- Choose **Re-order chromosomes...** in the header's ⋮ menu, which orders and
  orients the B. rapa chromosomes by where their genes pair along chr4.
- Pick **ack_block** under **Color by value**, and **Hide unlabelled rows**, on
  the palette button.
- Untick **Off-screen mates** on the sliders button, which otherwise labels each
  ribbon whose mate lies on a chromosome the view leaves out.

```json session config=https://jbrowse.org/demos/brassica_ack/config.json
{
  "defaultSession": {
    "name": "Arabidopsis chr4 over three B. rapa copies",
    "views": [
      {
        "type": "LinearSyntenyView",
        "displayName": "Arabidopsis chr4 over three Brassica rapa copies",
        "views": [
          { "assembly": "GCF_000001735.4", "regions": ["chr4"] },
          {
            "assembly": "GCF_000309985.3",
            "regions": ["chrA01", "chrA03", "chrA08"]
          }
        ],
        "tracks": [["arabidopsis_brapa_ack"]],
        "encoding": { "color": "ack_block" },
        "filter": [{ "field": "ack_block", "valid": true }],
        "mark": { "interpolate": "bump" },
        "levelHeights": [420],
        "collapseEmptyRows": true,
        "autoDiagonalize": true,
        "offscreen": { "show": false }
      }
    ]
  }
}
```

<Figure caption="Arabidopsis chr4 over B. rapa chrA03, chrA08 and chrA01, gene pairs colored by block, O, P, T and U from the left of chr4. Block U (green) fans out to all three B. rapa chromosomes." src="/img/brassica_ack/stack_chr4.png" />

## Open the T and U join in three B. rapa lanes

Blocks T and U meet near 9.2 Mb on Arabidopsis chromosome 4. We'll open that
stretch in a linear genome view on Arabidopsis and draw each B. rapa copy as its
own lane:

- Navigate to `chr4:8,700,000-9,800,000`.
- Turn on the gene-pair track and pick **Display types → Multi-way synteny
  display** in its track menu. Each B. rapa chromosome that holds a copy of the
  window gets a lane, drawn with its own genes in its own coordinates.
- Pick **ack_block** under **Color by → Color by value**, under **Ribbons** in
  the track menu, and tick **Hide unlabelled rows** on the same menu.

```json session config=https://jbrowse.org/demos/brassica_ack/config.json
{
  "defaultSession": {
    "name": "Blocks T and U in three B. rapa lanes",
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "GCF_000001735.4",
        "loc": "chr4:8,700,000-9,800,000",
        "tracks": [
          {
            "trackId": "arabidopsis_brapa_ack",
            "type": "MultiWaySyntenyDisplay",
            "ribbons": {
              "encoding": { "color": "ack_block" },
              "filter": [{ "field": "ack_block", "valid": true }]
            },
            "height": 640
          }
        ]
      }
    ]
  }
}
```

<Figure caption="1.1 Mb of Arabidopsis chr4 across the T and U boundary, with a lane for each of the three B. rapa copies. Every lane keeps T (pink) and U (green) side by side." src="/img/brassica_ack/lanes_t_u.png" />

## Reproduce it end to end

[`build_brassica_ack_synteny.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_brassica_ack_synteny.sh)
runs everything above and writes a `config.json` with both assemblies, the
Arabidopsis gene track and the gene-pair track:

- Download the Arabidopsis RefSeq genome and annotation, and B. rapa's or the
  genome named on the command line, dropping organelle genes, which gffread
  rejects.
- Write a BED and a CDS file per genome keyed on the mRNA ID, and run jcvi with
  a 1:3 quota.
- Read the block of each Arabidopsis gene from Kim et al.'s Additional file 1,
  and add it and its color to each gene pair as columns.
- Write the config with the assemblies, gene tracks and the track.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_brassica_ack_synteny.sh
bash build_brassica_ack_synteny.sh
```

Open `brassica_ack_build/config.json` in JBrowse Desktop with **File → Session →
Open config.json or .jbrowse file...**, or serve the folder and
[point a JBrowse Web at its config](/docs/tutorials/cli_desktop#serve-the-config-folder-on-the-web).

A genome of your own goes in place of B. rapa, by RefSeq accession or by FASTA
and GFF3, under a short name the files take:

```bash
bash build_brassica_ack_synteny.sh my_build mine mine.fa mine.gff3
```

## See also

- [](/docs/tutorials/mcscan_synteny_grape_peach)
- [](/docs/tutorials/odp_linkage_groups_synteny)
- [](/docs/tutorials/multiway_synteny_grape_peach_cacao)
- [](/docs/user_guides/linear_synteny_view)

## Citations

- Schranz et al. (2006).
  [The ABC's of comparative genomics in the Brassicaceae: building blocks of crucifer genomes](https://doi.org/10.1016/j.tplants.2006.09.002),
  which names the 24 blocks
- The Brassica rapa Genome Sequencing Project Consortium (2011).
  [The genome of the mesopolyploid crop species Brassica rapa](https://doi.org/10.1038/ng.919)
- Cheng et al. (2013).
  [Deciphering the diploid ancestral genome of the mesohexaploid Brassica rapa](https://doi.org/10.1105/tpc.113.110486),
  whose Table 1 finds block T running into block U three times in B. rapa, on
  chrA01, chrA03 and chrA08
- Kim et al. (2014).
  [Functional innovations of three chronological mesohexaploid Brassica rapa genomes](https://doi.org/10.1186/1471-2164-15-606),
  whose Additional file 1 is the block table
- Tang et al. (2008).
  [Unraveling ancient hexaploidy through multiply-aligned angiosperm gene maps](https://doi.org/10.1101/gr.080978.108),
  the MCScan method jcvi implements
