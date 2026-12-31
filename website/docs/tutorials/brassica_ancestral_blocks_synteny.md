---
title: Synteny from an ortholog table of your own (Arabidopsis, Brassica rapa)
sidebar_label: Synteny (your own ortholog table)
description:
  Turn a list of matching genes into a synteny track, color it by any column you
  add, and follow one ancestral block to its three copies in Brassica rapa
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
tutorial_subcategory: Ortholog tables
---

A list of matching genes, one pair per line, is enough to compare two genomes.
It can come from a paper's supplement, a reciprocal best BLAST search or a
database download, and an extra column, such as a gene family or a score, can
color the picture.

We pair the genes of _Arabidopsis thaliana_ and _Brassica rapa_ (turnip, Chinese
cabbage), color each by its ancestral block, and follow block U to its three
copies in _B. rapa_.

<Figure caption="Arabidopsis (x) against B. rapa (y), one point per gene pair. Pairs in ancestral block U are green, and the boxes mark its three long copies." src="/img/brassica_ack/dotplot.png" />

## Prerequisites

- a table of gene pairs, or
  [a way to make one](#make-the-gene-pairs-if-you-have-none)
- a GFF3 annotation and a FASTA for each genome
- `awk`, `gzip` and `samtools`
- A running JBrowse instance (the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools -->

```bash
# Debian/Ubuntu
sudo apt install samtools
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools
```

<!-- END GENERATED TUTORIAL_INSTALL samtools -->

## The data

- **To follow the clicks**, open
  [our hosted copy in JBrowse](https://jbrowse.org/code/jb2/main/?config=https://jbrowse.org/demos/brassica_ack/config.json).
- **To run the commands**, use a table of your own.
- **To remake our copy**, run the [build script](#reproduce-it-end-to-end),
  which starts from these files:

| What it is                                                                                                                       | File                                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arabidopsis (TAIR10.1), RefSeq                                                                                                   | [GCF_000001735.4_TAIR10.1/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/001/735/GCF_000001735.4_TAIR10.1/)                                          |
| _B. rapa_ (Chiifu v3.01), RefSeq                                                                                                 | [GCF_000309985.3_CAAS_Brap_v3.01/](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCF/000/309/985/GCF_000309985.3_CAAS_Brap_v3.01/)                            |
| The block of each Arabidopsis gene, Additional file 1 of [Kim et al. 2014](https://doi.org/10.1186/1471-2164-15-606) (CC BY 4.0) | [12864_2014_6302_MOESM1_ESM.xlsx](https://static-content.springer.com/esm/art%3A10.1186%2F1471-2164-15-606/MediaObjects/12864_2014_6302_MOESM1_ESM.xlsx) |

## Check the table: one gene id per cell

The table is tab-separated, with one column of gene ids per genome and no
header. This splits a cell that lists several genes into one row per gene:

```bash
awk -F'\t' -v OFS='\t' '{
  n = split($1, a, /, */); m = split($2, b, /, */)
  for (i = 1; i <= n; i++) for (j = 1; j <= m; j++) print a[i], b[j]
}' table.tsv > pairs.tsv
```

- A gene may appear on as many rows as it has partners.
- The commands here keep two gene columns. A table of three or more genomes has
  a column for each, with `.` where a genome has no match.

## Write a BED of gene positions for each genome

JBrowse finds each gene's position by its id, in the fourth column of a BED.
This writes one from an unzipped GFF3. Run it for each genome, with the `key`
that holds that genome's ids:

```bash
# key: the GFF3 attribute that holds the ids your table uses, such as ID, Name,
# gene or locus_tag
awk -F'\t' -v OFS='\t' -v key=locus_tag '
  $3 == "gene" && match(";" $9, ";" key "=[^;]+") {
    n = length(key) + 2
    print $1, $4 - 1, $5, substr(";" $9, RSTART + n, RLENGTH - n), 0, $7
  }' genomeA.gff3 > genomeA.bed
```

```text
NC_003070.9	3630	5899	AT1G01010	0	+
NC_003070.9	6787	9130	AT1G01020	0	-
```

If your table names transcripts, change `gene` to `mRNA`. Ours has the GFF3's
`ID`, such as `rna-NM_100868.3`, so its `key` is `ID`.

Count the rows whose first gene is missing from its BED, then do the same for
the second column with the other genome's:

```bash
awk -F'\t' 'NR == FNR {seen[$4]; next} !($1 in seen)' genomeA.bed pairs.tsv | wc -l
```

JBrowse leaves out a row it cannot place. A large count means one of:

- `key` is the wrong attribute
- the ids differ by a version or isoform suffix such as `.1`
- the table has Windows line endings, which `sed -i 's/\r$//' table.tsv` removes

## Add a column to color by

A second table, `groups.tsv`, gives each gene a group, such as its family or, as
here, its ancestral block. The relatives of Arabidopsis share 24 blocks of
genes, named A to X, from the chromosomes of a common ancestor
([Schranz et al. 2006](https://doi.org/10.1016/j.tplants.2006.09.002)).

Its ids have to be the ones in the first column of `pairs.tsv`. A third column
can fix each group's color:

```text
AT1G01010	A	#4e79a7
AT1G01020	A	#4e79a7
```

This adds the group and color to every pair, or `.` where the gene has none:

```bash
awk -F'\t' -v OFS='\t' 'NR == FNR {group[$1] = $2 OFS $3; next}
  {print $1, $2, ($1 in group ? group[$1] : "." OFS ".")}' \
  groups.tsv pairs.tsv > pairs.blocks
gzip -kf pairs.blocks genomeA.bed genomeB.bed
```

## Load the genomes and the table

Each genome loads from its FASTA and an index beside it:

```bash
samtools faidx myGenome.fa   # writes myGenome.fa.fai
```

The FASTA's sequence names have to be the ones in the BED:

```json addassembly
{ "name": "myGenome", "uri": "myGenome.fa" }
```

:::note If you are loading your own data

Put your genomes' names where the config below has an accession such as
`GCF_000001735.4`.

If you are following along with our genomes, those accessions are hubs:
ready-made assemblies with gene tracks, which
[genomes.jbrowse.org](https://genomes.jbrowse.org) has for many published
genomes.

:::

In the track:

- `uri` and each `bedLocation` are our files; put your `pairs.blocks.gz`,
  `genomeA.bed.gz` and `genomeB.bed.gz` there
- `genomeColumns` names each gene column's genome and BED, in the table's order
- `attributeColumns` names the columns after them, and one named `color` holds
  each group's CSS color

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

## Plot the gene pairs as a dotplot {#open-the-gene-pairs-as-a-dotplot-colored-by-block}

Open **Add → Dotplot view**, click **Swap axes** to put Arabidopsis on the
horizontal axis, and click **Launch**. On the palette button:

- pick **ack_block** under **Color by value**
- tick **Hide unlabelled rows** to drop the pairs with no block

The session below colors block U alone, by naming it in the scale's `domain`:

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

Block U is the second half of Arabidopsis chromosome 4. It has a long run on
each of chrA01, chrA03 and chrA08, because the ancestor of _B. rapa_ tripled its
whole genome
([Brassica rapa Genome Sequencing Project Consortium 2011](https://doi.org/10.1038/ng.919)).
The short runs are left from older duplications.

## Stack one chromosome over its three copies

Open **Add → Linear synteny view** and click **Launch**, which puts Arabidopsis
above _B. rapa_. Then:

1. Type `chr4` in the Arabidopsis location box, and `chrA01 chrA03 chrA08` in
   the _B. rapa_ one.
2. Choose **Re-order chromosomes...** in the header's ⋮ menu and click
   **Start**, which orders and turns the _B. rapa_ chromosomes to follow chr4.
3. On the palette button, pick **ack_block** under **Color by value**, then tick
   **Hide unlabelled rows**.
4. On the sliders button, untick **Show → Show off-screen mates**, the marks for
   pairs whose other gene is on a chromosome out of view.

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

<Figure caption="Arabidopsis chr4 over three B. rapa chromosomes, gene pairs colored by block. Block U (green) fans out to all three." src="/img/brassica_ack/stack_chr4.png" />

<Tour name="brassica/reorder_chromosomes" caption="Re-order the chromosomes yourself, with the colors already set and each step pointed out in JBrowse." />

## Draw the copies as lanes

Blocks T and U meet near 9.2 Mb on Arabidopsis chromosome 4. To see whether each
copy kept that join:

1. Open Arabidopsis in a linear genome view at `chr4:8,700,000-9,800,000` and
   turn on the track.
2. In its track menu, pick **Display types → Multi-way synteny display**, which
   draws a lane for each _B. rapa_ chromosome with a copy of the window.
3. In the same menu, open **Color by → Color by value** and pick **ack_block**.
4. Tick **Hide unlabelled rows** under **Color by**.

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

<Figure caption="The T and U boundary on Arabidopsis chr4, with a lane per B. rapa copy. Each lane has T (pink) and U (green) side by side." src="/img/brassica_ack/lanes_t_u.png" />

All three copies have T running into U, as
[Cheng et al. (2013)](https://doi.org/10.1105/tpc.113.110486) found.

## Make the gene pairs, if you have none

- [](/docs/tutorials/mcscan_synteny_grape_peach) pairs genes with jcvi MCScan,
  as we did. Its `.anchors` file is a pair table once you remove the `###` lines
  and the score column.
- [Reciprocal best BLAST hits](/docs/config_guides/synteny_track#from-reciprocal-best-blast-hits)
  give one partner per gene.
- [Gene symbols](/docs/config_guides/synteny_track#from-gene-symbols) pair two
  RefSeq annotations with no alignment.

## Reproduce it end to end

[`build_brassica_ack_synteny.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_brassica_ack_synteny.sh)
builds the hosted set, and needs more tools than the steps above:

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

It works in four steps:

- Download both RefSeq genomes and annotations, and drop the organelle genes,
  some of which gffread rejects.
- Write a BED and a CDS file per genome, and pair the genes with jcvi.
- Add each Arabidopsis gene's block, from Kim et al.'s Additional file 1, and
  its color to the pairs.
- Write the config with the assemblies, gene tracks and gene-pair track.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_brassica_ack_synteny.sh
bash build_brassica_ack_synteny.sh
```

A relative of Arabidopsis goes in place of _B. rapa_, by RefSeq accession or by
FASTA and GFF3, under a short name for its files:

```bash
bash build_brassica_ack_synteny.sh my_build mine mine.fa mine.gff3
```

Open `brassica_ack_build/config.json` in JBrowse Desktop with **File → Session →
Open config.json or .jbrowse file...**, or serve the folder and
[point a JBrowse Web at its config](/docs/config_guides/deploying#serve-a-config-apart-from-the-app).

## See also

- [](/docs/config_guides/synteny_track)
- [](/docs/tutorials/orthofinder_synteny)
- [](/docs/tutorials/odp_linkage_groups_synteny)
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
