---
title: Synteny from OrthoFinder orthogroups
sidebar_label: Synteny (OrthoFinder)
description:
  Stack genomes on OrthoFinder orthogroups, built from protein homology, and
  find each genome duplication as one region against two or three copies
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
tutorial_subcategory: Ortholog tables
---

Genomes too far apart to align base by base still keep their genes in order
along the chromosomes. OrthoFinder infers orthogroups, sets of genes descended
from one ancestral gene, from protein similarity alone. An orthogroup contains
every copy of a gene, so where a genome doubled or tripled, one region of a
relative without that duplication pairs with two or three regions of it. The
examples are bread wheat's three subgenomes and maize's two, with the fruit
flies as a lineage with one copy. We:

- run OrthoFinder, on these genomes or on a FASTA and GFF3 per genome of your
  own, and convert the orthogroups to a `.blocks` table that JBrowse reads
- load the `wheat` orthogroups as a synteny track, stack tauschii over bread
  wheat, and color each link by its tauschii chromosome
- chain the wheat and durum orthogroups into MCScanX collinear blocks and load
  them as a PAF track
- open two more sets the same way (grasses and drosophila), each also as
  multi-way lanes under one genome
- open a gene's orthogroup as a protein alignment under its gene tree, beside
  the genome, with the MSA view plugin

## Prerequisites

- [OrthoFinder](https://github.com/OrthoFinder/OrthoFinder) with
  [DIAMOND](https://github.com/bbuchfink/diamond) on `PATH` as `orthofinder`
- [MCScanX](https://github.com/wyp1125/MCScanX) (`MCScanX_h`), for the
  [collinear blocks](#collinear-blocks)
- [orthologs2jbrowse](https://github.com/cmdcolin/orthologs2jbrowse), htslib
  (`bgzip`, `tabix`)
- `node`, for the [JBrowse CLI](/docs/cli)
- [NCBI datasets CLI](https://www.ncbi.nlm.nih.gov/datasets/docs/v2/command-line-tools/)
  (`datasets`, `dataformat`)
- [gffread](https://github.com/gpertea/gffread), for
  [your own genomes](#your-own-genomes) only
- A running JBrowse instance (the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))

<!-- BEGIN GENERATED TUTORIAL_INSTALL htslib,diamond,gffread,node,jbrowse-cli,datasets,mcscanx,orthofinder,orthologs2jbrowse -->

```bash
# Debian/Ubuntu
sudo apt install tabix diamond-aligner gffread nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge htslib diamond gffread nodejs \
  ncbi-datasets-cli mcscanx orthofinder
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat
chmod +x ~/.local/bin/datasets ~/.local/bin/dataformat
# any platform
pip install git+https://github.com/cmdcolin/orthologs2jbrowse
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL htslib,diamond,gffread,node,jbrowse-cli,datasets,mcscanx,orthofinder,orthologs2jbrowse -->

## The data

Each genome is an NCBI assembly, and the script fetches its protein FASTA, GFF3
and sequence report, which names the chromosomes, together with
`datasets download genome accession`.

You don't need these files to follow the sessions, which read hosted copies. Run
the [build script](#reproduce-it-end-to-end) first for the local files the track
configs name, or follow the same commands on
[your own genomes](#your-own-genomes).

| What it is                                                                    | File                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`grasses`**: rice, sorghum, maize, brachypodium, setaria                    | [GCF_001433935.1](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_001433935.1/), [GCF_000003195.3](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_000003195.3/), [GCF_902167145.1](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_902167145.1/), [GCF_000005505.3](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_000005505.3/), [GCF_000263155.2](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_000263155.2/)   |
| **`wheat`**: tauschii, wheat, urartu, durum, emmer                            | [GCF_002575655.3](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_002575655.3/), [GCF_018294505.1](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_018294505.1/), [GCF_003073215.2](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_003073215.2/), [GCA_900231445.1](https://www.ncbi.nlm.nih.gov/datasets/genome/GCA_900231445.1/), [GCF_002162155.2](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_002162155.2/)   |
| **`drosophila`**: melanogaster, simulans, yakuba, pseudoobscura, virilis      | [GCF_000001215.4](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_000001215.4/), [GCF_016746395.2](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_016746395.2/), [GCF_016746365.2](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_016746365.2/), [GCF_009870125.1](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_009870125.1/), [GCF_030788295.1](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_030788295.1/)   |
| **`vertebrates`** (build script only): human, chicken, frog, gar, zebrafish   | [GCF_000001405.40](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_000001405.40/), [GCF_016699485.2](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_016699485.2/), [GCF_000004195.4](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_000004195.4/), [GCF_000242695.1](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_000242695.1/), [GCF_000002035.6](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_000002035.6/) |
| **`solanaceae`** (build script only): tomato, potato, pepper, tobacco, coffee | [GCF_036512215.1](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_036512215.1/), [GCA_020169535.1](https://www.ncbi.nlm.nih.gov/datasets/genome/GCA_020169535.1/), [GCF_002878395.1](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_002878395.1/), [GCF_001879085.1](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_001879085.1/), [GCA_900059795.1](https://www.ncbi.nlm.nih.gov/datasets/genome/GCA_900059795.1/)   |

## Run OrthoFinder and build the blocks table {#producing-the-blocks-table}

We'll run OrthoFinder on the `wheat` set, the genomes of wheat's polyploid
history:

- _Aegilops tauschii_, diploid D donor
- bread wheat, hexaploid, A+B+D
- _Triticum urartu_, diploid A donor
- durum, domesticated tetraploid, A+B
- wild emmer, durum's wild tetraploid ancestor

The other sets run the same commands on their own proteomes. For wheat:

<!-- from: scripts/build_orthofinder_synteny.sh -->

```bash
# -og stops after the orthogroups, skipping the gene trees and the species
# tree, which are most of the runtime.
# -S diamond picks the aligner; -t is threads.
orthofinder -f proteomes -og -S diamond -t "$(getconf _NPROCESSORS_ONLN)"
```

With `-og`, OrthoFinder 3 writes
`proteomes/OrthoFinder/Results_<date>/Orthogroups/MCL_Orthogroups.tsv`. A run to
the end writes `Orthogroups.tsv` instead, from the gene trees, which OrthoFinder
calls more accurate; the hosted sets used it. The next command reduces either
file to one gene id per cell, with the columns in `--bed` order:

<!-- from: scripts/build_orthofinder_synteny.sh -->

```bash
orthologs2jbrowse orthofinder Orthogroups.tsv -o tauschii.blocks \
  --bed tauschii=tauschii.bed --bed wheat=wheat.bed --bed urartu=urartu.bed \
  --bed durum=durum.bed --bed emmer=emmer.bed \
  --max-copies 4
gzip -kf tauschii.blocks ./*.bed
```

A duplicated gene becomes a row per copy. Between two duplicated genomes, such
as wheat and durum, the copies pair in the order OrthoFinder listed them, so
some links join different subgenomes. A cell holding more than `--max-copies`
genes counts as a gene family and contributes no row.

### Match gene ids between the table and the BEDs

Column 4 of each BED must match the ids in the table exactly. The build script
keeps each gene's longest protein and names it by the gene id, so OrthoFinder
sees one protein per gene under the id the BED has. `--bed name=file` reports
the share of ids placed, and the conversion stops if it places none.

## Set up the wheat assemblies and gene track

A gene-level synteny view needs only sequence names and lengths, so each
assembly is a [`ChromSizesAdapter`](/docs/config/chromsizesadapter) over a
`.chrom.sizes` file (a name and a length per line) built from its NCBI sequence
report. We'll set up wheat; the other genomes repeat the block under each
genome's name:

```json addassembly
{ "name": "wheat", "uri": "wheat.chrom.sizes" }
```

The multi-way display draws a lane per genome, with gene models from a gene
track on that genome's assembly in the config, open or not
([`laneGeneTracks`](/docs/config/multiwaysyntenydisplay/#slot-lanegenetracks)
picks one when a genome has several). For your own annotation, add one per
genome from a GFF3 that uses the assembly's refNames,
[sorted and indexed with tabix](/docs/quickstart_web) (`tabix -C`):

```json addtrack
{
  "type": "FeatureTrack",
  "trackId": "wheat_genes",
  "name": "wheat genes",
  "assemblyNames": ["wheat"],
  "adapter": {
    "type": "Gff3TabixAdapter",
    "uri": "wheat.sorted.gff3.gz",
    "csi": true
  }
}
```

## Load the wheat orthogroups as a synteny track

One track backs each pair of adjacent rows in the stack. The table's columns are
in the order of the `--bed` arguments, which `genomeColumns` lists:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "wheat_orthogroups",
  "name": "Wheat orthogroups (OrthoFinder)",
  "assemblyNames": ["tauschii", "wheat", "urartu", "durum", "emmer"],
  "adapter": {
    "type": "MCScanBlocksAdapter",
    "uri": "tauschii.blocks.gz",
    "genomeColumns": [
      { "assemblyName": "tauschii", "bedLocation": "tauschii.bed.gz" },
      { "assemblyName": "wheat", "bedLocation": "wheat.bed.gz" },
      { "assemblyName": "urartu", "bedLocation": "urartu.bed.gz" },
      { "assemblyName": "durum", "bedLocation": "durum.bed.gz" },
      { "assemblyName": "emmer", "bedLocation": "emmer.bed.gz" }
    ]
  }
}
```

## Stack tauschii over wheat {#stacking-the-wheat-genomes}

We'll stack the D-genome donor over bread wheat:

- **Add → Linear synteny view**, then **Manual** to build the stack by hand.
- **Add row** for tauschii and for wheat, and pick `wheat_orthogroups` with the
  connector button between them.
- Click **Launch**.

Then:

- Navigate the wheat row to
  `1A 1B 1D 2A 2B 2D 3A 3B 3D 4A 4B 4D 5A 5B 5D 6A 6B 6D 7A 7B 7D`, the seven
  homoeologous groups side by side, with the unplaced `Un` left out.
- Pick **Query sequence** in the palette button menu. The palette sets the
  view's `encoding.color`, a color scale from a field to colors, and **Query
  sequence** colors each link by its tauschii chromosome.

A session over the hosted wheat config opens the same view:

```json session config=https://jbrowse.org/demos/orthofinder_wheat/config.json
{
  "defaultSession": {
    "name": "Tauschii over wheat",
    "views": [
      {
        "type": "LinearSyntenyView",
        "views": [
          { "assembly": "tauschii" },
          {
            "assembly": "wheat",
            "loc": "1A 1B 1D 2A 2B 2D 3A 3B 3D 4A 4B 4D 5A 5B 5D 6A 6B 6D 7A 7B 7D"
          }
        ],
        "tracks": ["wheat_orthogroups"],
        "encoding": { "color": "query", "opacity": 0.15 },
        "mark": { "interpolate": "linear" },
        "levelHeights": [430],
        "collapseEmptyRows": true
      }
    ]
  }
}
```

<Figure caption="Aegilops tauschii over bread wheat, each link colored by its tauschii chromosome. Each tauschii chromosome fans down to its three wheat copies, A, B and D; the long purple and pink diagonals into 4A are the translocated segments the next figure zooms to." src="/img/orthofinder_synteny/wheat.png" />

### Narrow wheat to 4A against the D genome

Wheat 4A carries a segment of 5AL and one of 7BS, translocated onto it during
wheat's history (Devos et al. 1995), so it pairs with tauschii 4, 5 and 7.
Navigate the wheat row to `4A` alone, keeping **Query sequence**:

<Figure caption="Wheat 4A against the whole tauschii genome. Most of 4A pairs with tauschii 4 in reverse, so its links cross; its far end pairs with the end of 5 and the start of 7, the translocated 5AL and 7BS segments." src="/img/orthofinder_synteny/wheat_4a.png" />

## Chain wheat and durum into collinear blocks {#collinear-blocks}

Stack durum over wheat with `wheat_orthogroups` in the band. Navigate both rows
to `1A 1B` and pick **Query sequence** in the palette button menu. Most links
join a durum chromosome to the wheat chromosome of its own subgenome; the
fainter diagonals are copies paired across subgenomes, durum 1A with wheat 1B
and durum 1B with wheat 1A:

<Figure caption="Durum 1A and 1B over wheat 1A and 1B from the orthogroups, each link colored by its durum chromosome. Most links run straight down, each durum chromosome to its own subgenome; the faint diagonals pair copies across subgenomes." src="/img/orthofinder_synteny/wheat_durum_orthogroups.png" />

An orthogroup is an unordered list of related genes.
[MCScanX](https://github.com/wyp1125/MCScanX)'s `MCScanX_h` chains ortholog
pairs that keep their order into collinear blocks. Start by writing every gene
pair an orthogroup holds between wheat and durum, adding `--homology` to the
command that wrote the blocks table:

<!-- from: scripts/build_orthofinder_synteny.sh -->

```bash
# --homology: every wheat-durum pair in an orthogroup, each copy of a duplicated
# gene included, so MCScanX_h chains whichever copies keep their order; a cell
# of more than 4 genes is a gene family and is left out
orthologs2jbrowse orthofinder Orthogroups.tsv -o tauschii.blocks \
  --bed tauschii=tauschii.bed --bed wheat=wheat.bed --bed urartu=urartu.bed \
  --bed durum=durum.bed --bed emmer=emmer.bed \
  --homology wheat:durum=x.homology --max-copies 4
```

`MCScanX_h` also reads `x.gff`, four columns per gene (chromosome, gene id,
start, end) with each chromosome name prefixed by a two-letter code for its
genome, written from the two BEDs:

```bash
awk -v OFS='\t' '{ print "aa" $1, $4, $2 + 1, $3 }' wheat.bed > x.gff
awk -v OFS='\t' '{ print "bb" $1, $4, $2 + 1, $3 }' durum.bed >> x.gff
```

<!-- from: scripts/build_orthofinder_synteny.sh -->

```bash
# -s 10: a block holds at least 10 gene pairs
# -m 24: at most 24 genes skipped between two pairs of a block
# -g 0: a skipped gene costs nothing, so -s alone sets the size cutoff
# -b 2: blocks between the two genomes only, none within one
# -a: write the .collinearity file and skip the HTML
MCScanX_h x -a -b 2 -s 10 -m 24 -g 0
```

Convert the blocks to PAF, one line per block, with each sequence named for its
assembly (`wheat#1#1A`):

<!-- from: scripts/build_orthofinder_synteny.sh -->

```bash
# --drop-overlapped-blocks: keep the densest of any blocks that overlap on
# either genome; the build script passes it for the wheat set only
# --outdir: the run also writes a wheat.bed and a durum.bed with every
# gene on +, which would replace the BEDs above
orthologs2jbrowse mcscanx --drop-overlapped-blocks \
  --gff x.gff --collinearity x.collinearity \
  --species aa=wheat --species bb=durum --outdir mcscanx \
  --paf wheat.durum.paf \
  --chrom-sizes wheat=wheat.chrom.sizes \
  --chrom-sizes durum=durum.chrom.sizes
```

One track over the concatenated PAF files of every pair supplies the links for
every band of a stack. With only the pair above, set `uri` to `wheat.durum.paf`,
list `wheat` and `durum` in both `assemblyNames`, and add
`"assemblyNameToPanSN": { "wheat": "wheat#1", "durum": "durum#1" }` to the
adapter, which otherwise reads a two-genome file by its columns:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "wheat_blocks",
  "name": "Wheat collinear blocks (MCScanX)",
  "assemblyNames": ["tauschii", "wheat", "urartu", "durum", "emmer"],
  "adapter": {
    "type": "PAFAdapter",
    "uri": "https://jbrowse.org/demos/orthofinder_wheat/wheat.blocks.paf.gz",
    "assemblyNames": ["tauschii", "wheat", "urartu", "durum", "emmer"]
  }
}
```

Pick `wheat_blocks` in the band instead. Each durum chromosome now pairs with
the wheat chromosome of its own subgenome:

<Figure caption="The same rows from the wheat_blocks track, one ribbon per collinear block. The cross-subgenome diagonals are gone: each durum chromosome pairs only with its own wheat counterpart." src="/img/orthofinder_synteny/wheat_durum_blocks.png" />

## Open rice against two maize copies {#grasses}

The other sets build with `bash build_orthofinder_synteny.sh <set>`
([Reproduce it end to end](#reproduce-it-end-to-end)), and each has a hosted
config at `https://jbrowse.org/demos/orthofinder_<set>/config.json`.

Maize went through a whole-genome duplication after it split from sorghum
(Schnable et al. 2009), so one rice region pairs with one sorghum region and two
maize regions.

### Stack one rice locus between sorghum and maize

Open the `grasses` config and stack sorghum over rice over maize, with
`grasses_orthogroups` in each band. Then:

- Turn on **sorghum genes**, **rice genes** and **maize genes**.
- Navigate the rows to `1:5,934,000-6,126,000[rev]`, `3:31,590,000-31,775,000`
  and `1:286,676,000-287,665,000 5:6,261,000-6,790,000[rev]`.
- Pick **Target sequence** in the palette button menu to color each link by the
  chromosome of its target gene.

<Figure caption="One rice locus between sorghum and maize. Rice pairs with one stretch of sorghum (green) but with two of maize, one on chromosome 1 (blue) and one on 5 (purple): the maize genome duplication." src="/img/orthofinder_synteny/grasses_maize_wgd.png" />

### Open a rice window against four grasses

Open the same five grasses as a
[multi-way synteny track](/docs/user_guides/multiway_synteny_display) on rice.
The display draws the rice genes in its top lane, so a separate gene track is
unnecessary:

```json session config=https://jbrowse.org/demos/orthofinder_grasses/config.json
{
  "defaultSession": {
    "name": "Grasses multi-way synteny track",
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "rice",
        "loc": "3:31,590,000-31,775,000",
        "tracks": [
          {
            "trackId": "grasses_orthogroups",
            "type": "MultiWaySyntenyDisplay",
            "rows": {
              "sort": ["sorghum", "brachypodium", "setaria", "maize"]
            },
            "height": 480
          }
        ]
      }
    ]
  }
}
```

<Figure caption="A rice window over four grass lanes, each in its own coordinates. Most ribbons run in step down the stack: gene order largely holds in every grass. Blue joins a lane drawn opposite to the one above it." src="/img/multiway_synteny/grasses_rice_lanes.png" />

A stacked view shows both maize copies at once. **Advanced → Launch → Linear
synteny view (visible region)** in the lane track menu offers a full row per
grass.

<Video src="/media/synteny/multiway_launch_stack.mp4" caption="Launching a stack from the lane track: the track menu entry, the dialog's row checkboxes, and Replace current view." />

## Stack the flies around melanogaster {#drosophila}

The `drosophila` set stacks _D. melanogaster_ with close relatives _D. simulans_
and _D. yakuba_ and the distant _D. pseudoobscura_ and _D. virilis_, which share
no genome duplication since they split. The chromosome arms (Muller elements)
mostly keep their gene content, while inversions reorder the genes inside each
arm. An inversion spanning the centromere of yakuba's chromosome 2 is the
exception, and moved part of 2L onto 2R and part of 2R onto 2L. In _D.
pseudoobscura_ melanogaster's 3L arm (Muller D) is the right arm of the X
(Richards et al. 2005).

Open the `drosophila` config and stack the flies as simulans, melanogaster,
yakuba, melanogaster, pseudoobscura, melanogaster, virilis, so every band sets
one fly against melanogaster, with `drosophila_orthogroups` in each band. Then:

- Pick **Show whole genome**, then **Square view - same bp per pixel**, in the
  header's ⋮ menu (`coord: { ratio: 1 }` in a session spec), which puts the rows
  on one bp/px, so row length on screen matches genome size.
- Pick **Re-order chromosomes...** in the same menu (`autoDiagonalize` in a
  session spec), which sorts each row's chromosomes against its neighbour so the
  links run along a diagonal.
- Pick **Reference** in the palette button menu to color each ribbon by its
  melanogaster arm.

<Figure caption="Four flies stacked with melanogaster between each pair, each ribbon colored by its melanogaster arm. Each arm stays one block, its genes reshuffled inside it, except where 2L (red) and 2R (purple) trade segments in yakuba; in pseudoobscura, 3L (brown) is part of the X. Each melanogaster row is ordered to face its neighbours, so its arm order differs from row to row." src="/img/orthofinder_synteny/drosophila.png" />

### Compare gene order in one 3L window

Open melanogaster at `3L:5,789,000-5,931,000` with the
[multi-way synteny display](/docs/user_guides/multiway_synteny_display), which
draws a lane per fly.

<Figure caption="Melanogaster 3L over four Drosophila lanes. Simulans keeps melanogaster's gene order, its ribbons running straight down; in yakuba the Bre1-to-vn genes sit further along, so their ribbons fan right; pseudoobscura and virilis, drawn reversed, keep Bre1, S6k, kri and vn together in the same order." src="/img/multiway_synteny/drosophila_lanes.png" />

## Open an orthogroup's alignment and gene tree {#orthogroup-alignments}

Run past the orthogroup step, OrthoFinder also aligns each orthogroup and infers
a gene tree for each orthogroup of four or more genes, and the
[MSA view plugin](https://github.com/GMOD/jbrowse-plugin-msaview) opens them
from a gene on the genome. Every set's config includes them, and the MSA view
opens from a gene of tauschii, rice or melanogaster.

Open melanogaster at the `l(2)gl` gene:

```json session config=https://jbrowse.org/demos/orthofinder_drosophila/config.json
{
  "defaultSession": {
    "name": "melanogaster l(2)gl",
    "views": [
      {
        "type": "LinearGenomeView",
        "assembly": "melanogaster",
        "loc": "2L:9,000-22,000",
        "tracks": ["melanogaster_genes"]
      }
    ]
  }
}
```

Right-click `l(2)gl`, pick **MSA view...** under **Launch**, and submit the
**Pre-loaded MSA datasets** tab. The view opens beside the genome with a row per
fly under OrthoFinder's tree for the orthogroup, and a click in the alignment
moves the genome view to that codon.

`MSA=1` builds this with the rest of a set, from the same OrthoFinder run as its
synteny tracks:

```bash
MSA=1 bash build_orthofinder_synteny.sh drosophila
```

`MSA=1` changes three OrthoFinder options: it runs without `-og`, with `-M msa`,
which OrthoFinder 2.5 (the `davidemms/orthofinder` container) needs before it
aligns anything, and with `-z`, which stops it trimming columns, and so
residues, out of a long alignment:

<!-- from: scripts/build_orthofinder_synteny.sh -->

```bash
orthofinder -f proteomes -M msa -z -S diamond -t "$(getconf _NPROCESSORS_ONLN)"
```

For the five flies the run took 15 minutes on 24 threads, on OrthoFinder 3.2,
the version every set's demo was built with.

The plugin finds the clicked gene's row in the alignment by translating its
transcript, so the build downloads the first genome (`MSA_GENOMES` names
others), cuts it to the sequences in its chrom.sizes, and uses it as the
assembly:

```json addassembly
{
  "name": "melanogaster",
  "sequence": {
    "type": "ReferenceSequenceTrack",
    "trackId": "melanogaster-ReferenceSequenceTrack",
    "adapter": {
      "type": "BgzipFastaAdapter",
      "uri": "melanogaster.fa.gz"
    }
  }
}
```

Last, the run's `Orthogroups/`, `MultipleSequenceAlignments/` and
`Resolved_Gene_Trees/` are copied into an `orthofinder/` folder beside
`config.json`, and the config lists the plugin and that folder:

```json
{
  "plugins": [
    {
      "name": "MsaView",
      "storePlugin": "MsaView",
      "esmUrl": "https://jbrowse.org/plugins/jbrowse-plugin-msaview/latest/dist/jbrowse-plugin-msaview.esm.js"
    }
  ],
  "msa": {
    "datasets": [
      {
        "datasetId": "drosophila_orthofinder",
        "name": "Drosophila orthogroups (OrthoFinder)",
        "adapter": {
          "type": "OrthoFinderMsaAdapter",
          "resultsLocation": { "uri": "orthofinder/" }
        }
      }
    ]
  }
}
```

How the plugin matches a gene to its protein, including the ids OrthoFinder
rewrites, is in its
[OrthoFinder docs](https://github.com/GMOD/jbrowse-plugin-msaview/blob/main/docs/your-own-alignments.md#an-orthofinder-run).

## Run it on your own genomes {#your-own-genomes}

The [build script](#reproduce-it-end-to-end) maps a set name to the NCBI
assemblies it downloads. Your own genomes need a FASTA and a GFF3 per genome.
[gffread](https://github.com/gpertea/gffread) translates each CDS into the
proteome and prints the transcript-to-gene map and FASTA index alongside.

Name the files in a manifest, one line per genome:

```bash
cat > my_genomes.tsv <<'EOF'
# name    genome                    annotation              aliases
speciesA  data/speciesA.fa.gz       data/speciesA.gff3.gz
speciesB  https://host/B.fa.gz      https://host/B.gff3.gz  GCF_000001405.40
EOF

bash build_orthofinder_synteny.sh my_genomes.tsv
npx --yes serve orthofinder_my_genomes_build/jbrowse2  # then open the printed URL
```

- Column 1 names the assembly, and columns 2 and 3 take a local path or URL.
- Column 4 is optional. An INSDC accession fetches NCBI's sequence report for
  chromosome names, and a file name supplies a two-column alias table.
- Column 2 also takes a proteome directly, which skips translation; its headers
  then need a `gene:<id>` tag matching `ID=gene:<id>` in the GFF3.
- A manifest needs at least two genomes.

## Reproduce it end to end

[`build_orthofinder_synteny.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_orthofinder_synteny.sh)
runs everything above and writes a `config.json` with the assemblies, gene
tracks, the synteny track and a stacked default session:

- Download each genome's proteins, GFF3 and sequence report from NCBI, keeping
  each gene's longest protein under its gene id so the table and the BEDs agree,
  and write a gene BED and chrom.sizes per genome.
- Run OrthoFinder to the orthogroups only, or with `MSA=1` on to an alignment
  and gene tree per orthogroup.
- Convert the orthogroups to a `.blocks` table, dropping cells over `MAXCOPIES`
  as gene families.
- Chain every pair of genomes into collinear blocks with `MCScanX_h`, and
  collect the blocks into one PAF.
- Write the assemblies, gene tracks, the orthogroups and blocks tracks and a
  stacked session, and with `MSA=1` the MSA view dataset.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_orthofinder_synteny.sh
bash build_orthofinder_synteny.sh wheat   # or: vertebrates, grasses, drosophila, solanaceae
npx --yes serve orthofinder_wheat_build/jbrowse2  # then open the printed URL
```

The script accepts these sets, each with the number of DIAMOND runs it takes to
build:

<!-- BEGIN GENERATED ORTHOFINDER_SETS -->

<!-- prettier-ignore -->
| Set | Genomes | DIAMOND runs | NCBI annotation |
| --- | --- | --- | --- |
| <code>vertebrates</code> | human, chicken, frog, gar, zebrafish | 25 | RefSeq |
| <code>grasses</code> | rice, sorghum, maize, brachypodium, setaria | 25 | RefSeq |
| <code>wheat</code> | tauschii, wheat, urartu, durum, emmer | 25 | RefSeq and GenBank |
| <code>drosophila</code> | melanogaster, simulans, yakuba, pseudoobscura, virilis | 25 | RefSeq |
| <code>solanaceae</code> | tomato, potato, pepper, tobacco, coffee | 25 | RefSeq and GenBank |

<!-- END GENERATED ORTHOFINDER_SETS -->

Two environment variables set the cuts:

<!-- BEGIN GENERATED ORTHOFINDER_CUTS -->

<!-- prettier-ignore -->
| Variable | Default | What it cuts |
| --- | --- | --- |
| <code>MAXSEQ</code> | 30 | sequence regions kept per genome, the ones with the most genes |
| <code>MAXCOPIES</code> | 4 | genes in one orthogroup cell past which it is a gene family rather than a set of copies |

<!-- END GENERATED ORTHOFINDER_CUTS -->

```bash
MAXSEQ=60 MAXCOPIES=6 bash build_orthofinder_synteny.sh wheat
```

## See also

- [](/docs/tutorials/multiway_synteny_grape_peach_cacao)
- [](/docs/tutorials/mcscan_synteny_grape_peach)
- [](/docs/tutorials/synteny_visualization)
- [](/docs/user_guides/linear_synteny_view)
- [](/docs/config_guides/synteny_track)
- [](/docs/config/mcscanblocksadapter)

## Citations

- Emms and Kelly (2019).
  [OrthoFinder: phylogenetic orthology inference for comparative genomics](https://doi.org/10.1186/s13059-019-1832-y)
- Emms, Liu, Belcher, Holmes and Kelly (2026).
  [OrthoFinder 3](https://doi.org/10.1038/s41592-026-03126-6)
- Wang et al. (2012).
  [MCScanX: a toolkit for detection and evolutionary analysis of gene synteny and collinearity](https://doi.org/10.1093/nar/gkr1293)
- Schnable et al. (2009).
  [The B73 maize genome: complexity, diversity, and dynamics](https://doi.org/10.1126/science.1178534)
- Devos, Dubcovsky, Dvořák, Chinoy and Gale (1995).
  [Structural evolution of wheat chromosomes 4A, 5A, and 7B and its impact on recombination](https://doi.org/10.1007/BF00220890)
- Richards et al. (2005).
  [Comparative genome sequencing of Drosophila pseudoobscura: chromosomal, gene, and cis-element evolution](https://doi.org/10.1101/gr.3059305)
