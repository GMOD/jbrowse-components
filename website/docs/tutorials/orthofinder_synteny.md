---
title: Synteny from OrthoFinder results (bread wheat and its relatives)
sidebar_label: Synteny (OrthoFinder)
description:
  Put OrthoFinder's gene families back on their chromosomes, and stack a wild
  ancestor over bread wheat's three subgenomes
guide_category: Tutorials
tutorial_category: Synteny & comparative genomics
tutorial_subcategory: Ortholog tables
---

OrthoFinder sorts the genes of several genomes into families descended from one
ancestral gene. Placing those genes on their chromosomes shows which regions
share ancestry, even between genomes too different to align as DNA. Here, a wild
ancestor of bread wheat shows the pieces of chromosomes 5 and 7 that moved onto
wheat's 4A.

<Figure caption="Aegilops tauschii over bread wheat, each ribbon colored by its tauschii chromosome. Each chromosome fans down to its A, B and D copies, and two diagonals run to 4A." src="/img/orthofinder_synteny/wheat.png" />

## Prerequisites

- the results folder of an
  [OrthoFinder](https://github.com/OrthoFinder/OrthoFinder) run, or a protein
  FASTA and a GFF3 per genome [to run it on](#your-own-genomes)
- [orthologs2jbrowse](https://github.com/cmdcolin/orthologs2jbrowse)
- [MCScanX](https://github.com/wyp1125/MCScanX) (`MCScanX_h`), for the
  [collinear blocks](#collinear-blocks) only
- for the [build script](#reproduce-it-end-to-end) only, the NCBI `datasets`
  CLI, htslib and `node`
- A running JBrowse instance (the [web quickstart](/docs/quickstart_web) or the
  [desktop quickstart](/docs/quickstart_desktop))

<!-- BEGIN GENERATED TUTORIAL_INSTALL mcscanx,orthofinder,orthologs2jbrowse,datasets,htslib,node,gffread -->

```bash
# Debian/Ubuntu
sudo apt install tabix nodejs gffread
# or conda, which has every tool above
conda install -c bioconda -c conda-forge mcscanx orthofinder \
  ncbi-datasets-cli htslib nodejs gffread
# or Linux x86_64 binaries for the tools apt lacks
wget -P ~/.local/bin \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/datasets \
  https://ftp.ncbi.nlm.nih.gov/pub/datasets/command-line/v2/linux-amd64/dataformat
chmod +x ~/.local/bin/datasets ~/.local/bin/dataformat
# any platform
pip install git+https://github.com/cmdcolin/orthologs2jbrowse
```

<!-- END GENERATED TUTORIAL_INSTALL mcscanx,orthofinder,orthologs2jbrowse,datasets,htslib,node,gffread -->

## The data

Bread wheat has three subgenomes, A, B and D, from three wild grasses. The
[build script](#reproduce-it-end-to-end) ran OrthoFinder on bread wheat and four
relatives:

| What it is                                        | File                                                                             |
| ------------------------------------------------- | -------------------------------------------------------------------------------- |
| _Aegilops tauschii_, the wild source of wheat's D | [GCF_002575655.3](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_002575655.3/) |
| Bread wheat, with A, B and D                      | [GCF_018294505.1](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_018294505.1/) |
| _Triticum urartu_, the wild source of A           | [GCF_003073215.2](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_003073215.2/) |
| Durum wheat, with A and B                         | [GCA_900231445.1](https://www.ncbi.nlm.nih.gov/datasets/genome/GCA_900231445.1/) |
| Wild emmer, the wild ancestor of durum            | [GCF_002162155.2](https://www.ncbi.nlm.nih.gov/datasets/genome/GCF_002162155.2/) |

## Download our OrthoFinder results, or use your own

The sessions below read a hosted copy. To run the commands, use your own
OrthoFinder results or download ours (about 12 MB):

```bash
wheat=https://jbrowse.org/demos/orthofinder_wheat
wget -c $wheat/orthofinder/Orthogroups/Orthogroups.tsv
for name in tauschii wheat urartu durum emmer; do
  wget -c $wheat/$name.bed.gz
done
gunzip -kf ./*.bed.gz
wget -c $wheat/{wheat,urartu,durum,emmer}.chrom.sizes
wget -qO- $wheat/tauschii.fa.gz.fai | cut -f1,2 > tauschii.chrom.sizes
```

## Find the orthogroup table in your results

OrthoFinder calls each family an orthogroup. Its table has one row per
orthogroup and one column per genome, and is in `Results_<date>/Orthogroups/`:

- `Orthogroups.tsv` from a complete run
- `MCL_Orthogroups.tsv` from a run stopped early with `-og`, which works too

```text
Orthogroup	speciesA	speciesB
OG0000001	geneA1	geneB1, geneB2
OG0000002	geneA2	geneB3
```

## Write a BED of gene positions for each genome

JBrowse finds each gene by the id in the fourth column of a BED. Use the same
ids as the protein FASTAs OrthoFinder read. For NCBI proteins, that is the
`protein_id` of the coding rows in the GFF3:

```bash
# key: the GFF3 attribute that holds your protein FASTA's ids
awk -F'\t' -v OFS='\t' -v key=protein_id '
  $3 == "CDS" && match(";" $9, ";" key "=[^;]+") {
    n = length(key) + 2
    id = substr(";" $9, RSTART + n, RLENGTH - n)
    # a protein on two sequences, such as X and Y, is placed on the first
    if (!(id in chrom)) chrom[id] = $1
    if ($1 != chrom[id]) next
    if (!(id in start) || $4 < start[id]) start[id] = $4
    if ($5 > end[id]) end[id] = $5
    strand[id] = $7
  }
  END { for (id in start) print chrom[id], start[id] - 1, end[id], id, 0, strand[id] }
' speciesA.gff3 | sort -k1,1 -k2,2n > speciesA.bed
```

```text
NC_003070.9	3759	5630	NP_171609.1	0	+
```

## Convert the orthogroups to a table JBrowse reads {#producing-the-blocks-table}

JBrowse reads one gene id per cell, so `orthologs2jbrowse` writes a gene with
three copies as three rows. For the five wheat genomes:

<!-- from: scripts/build_orthofinder_synteny.sh -->

```bash
# --bed name=file: name is the genome's column in the table, which is its
#   proteome's file name. The output has its columns in this order
# --max-copies 4: leave out a cell of more genes than this, a gene family rather
#   than copies of one gene
orthologs2jbrowse orthofinder Orthogroups.tsv -o tauschii.blocks \
  --bed tauschii=tauschii.bed --bed wheat=wheat.bed --bed urartu=urartu.bed \
  --bed durum=durum.bed --bed emmer=emmer.bed \
  --max-copies 4
gzip -kf tauschii.blocks ./*.bed
```

The command prints the share of ids each BED placed. A low share means the BED
and the table use different ids.

## Load the genomes and the table

An assembly for this view needs only sequence names and lengths, in a
`.chrom.sizes` file. The header of an NCBI GFF3 has them:

```bash
awk -v OFS='\t' '$1 == "##sequence-region" { print $2, $4 }' \
  speciesA.gff3 > speciesA.chrom.sizes
```

Without that header, use the first two columns of the FASTA's `.fai`, or load
the FASTA itself. Load one assembly per genome, under the name the track uses:

```json addassembly
{ "name": "wheat", "uri": "wheat.chrom.sizes" }
```

`genomeColumns` names the table's columns in order, each with its BED:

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

## Stack the ancestor over wheat's three subgenomes {#stacking-the-wheat-genomes}

1. In **Add → Linear synteny view**, choose the orthogroup track, tick
   `tauschii` and `wheat`, and click **Launch**.
2. Type `1A 1B 1D 2A 2B 2D 3A 3B 3D 4A 4B 4D 5A 5B 5D 6A 6B 6D 7A 7B 7D` into
   the wheat row's location box, which leaves out the unplaced sequence.
3. Pick **Query sequence** from the palette button to color each ribbon by its
   tauschii chromosome.

This session has those settings, with fainter, straight ribbons:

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

The session draws the figure at the top of the page. Each tauschii chromosome
pairs with three wheat chromosomes, one in each subgenome.

## Zoom to the segments that moved onto 4A

Three bundles of ribbons break the pattern:

- from tauschii 5 to wheat 4A
- from tauschii 7 to wheat 4A
- from the end of tauschii 4 to the end of wheat 5A

Type `4A` into the wheat row's location box to see that chromosome alone:

<Figure caption="Wheat 4A against the whole tauschii genome. Most of it pairs with tauschii 4 in reverse, and its far end pairs with 5 and 7." src="/img/orthofinder_synteny/wheat_4a.png" />

Wheat 4A and 5A traded the ends of their long arms, and 4A later took a piece of
the short arm of 7B ([Devos et al. 1995](https://doi.org/10.1007/BF00220890)).

## Chain the pairs into collinear blocks {#collinear-blocks}

An orthogroup is an unordered list, so when two genomes each have several copies
of a gene, some ribbons join the wrong two. Durum and bread wheat both have an A
and a B copy:

1. In a second **Add → Linear synteny view**, tick `durum` and `wheat` and
   untick `tauschii`.
2. Click **Reverse rows** to put durum on top, then **Launch**.
3. Type `1A 1B` into both location boxes, and pick **Query sequence** from the
   palette button.

<Figure caption="Durum 1A and 1B over wheat 1A and 1B, from the orthogroups. The faint diagonals pair a gene with its copy in the other subgenome." src="/img/orthofinder_synteny/wheat_durum_orthogroups.png" />

`MCScanX_h`, from MCScanX, keeps the pairs that stay in the same order along
both genomes. Add `--homology` to the conversion to write the pairs it reads:

<!-- from: scripts/build_orthofinder_synteny.sh -->

```bash
orthologs2jbrowse orthofinder Orthogroups.tsv -o tauschii.blocks \
  --bed tauschii=tauschii.bed --bed wheat=wheat.bed --bed urartu=urartu.bed \
  --bed durum=durum.bed --bed emmer=emmer.bed \
  --homology wheat:durum=x.homology --max-copies 4
```

`MCScanX_h` also reads the gene positions, with a two-letter code for the genome
in front of each chromosome name:

```bash
awk -v OFS='\t' '{ print "aa" $1, $4, $2 + 1, $3 }' wheat.bed > x.gff
awk -v OFS='\t' '{ print "bb" $1, $4, $2 + 1, $3 }' durum.bed >> x.gff
```

<!-- from: scripts/build_orthofinder_synteny.sh -->

```bash
# -s 10: a block holds at least 10 gene pairs
# -m 24: at most 24 genes skipped between two pairs of a block
# -g 0: no penalty for a skipped gene, so -s alone sets the size cutoff
# -b 2: blocks between the two genomes only, none within one
# -a: write the .collinearity file and skip the HTML
MCScanX_h x -a -b 2 -s 10 -m 24 -g 0
```

Use the conda build above, since `MCScanX_h` compiled with a recent g++ can
abort. Then convert the blocks to a PAF with one line per block:

<!-- from: scripts/build_orthofinder_synteny.sh -->

```bash
# --drop-overlapped-blocks: keep the densest of any blocks that overlap
# --outdir: the run also writes a wheat.bed and a durum.bed with every gene
#   on +, which would replace the BEDs above
orthologs2jbrowse mcscanx --drop-overlapped-blocks \
  --gff x.gff --collinearity x.collinearity \
  --species aa=wheat --species bb=durum --outdir mcscanx \
  --paf wheat.durum.paf \
  --chrom-sizes wheat=wheat.chrom.sizes \
  --chrom-sizes durum=durum.chrom.sizes
```

The hosted track joins the PAFs of every pair of the five genomes:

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

To load the one pair above instead, change the track:

- set `uri` to `wheat.durum.paf`
- list `wheat` and `durum` in both `assemblyNames`
- add `"assemblyNameToPanSN": { "wheat": "wheat#1", "durum": "durum#1" }` to the
  adapter

In the view's track selector, pick **durum → wheat**, turn the orthogroup track
off and turn the block track on: <!-- menu-path-ok -->

<Figure caption="The same rows from the block track, one ribbon per block. Each durum chromosome pairs only with its own wheat counterpart." src="/img/orthofinder_synteny/wheat_durum_blocks.png" />

## Run OrthoFinder on your own genomes {#your-own-genomes}

Start from each genome's proteins and GFF3, which NCBI names `protein.faa` and
`genomic.gff`. Rename them after the genome, as `speciesA.faa` and
`speciesA.gff3`. Keep the longest protein of each gene:

```bash
# a coding row names its gene by locus_tag, or by gene where it has no locus_tag
mkdir -p proteomes
awk -F'\t' '
  function attr(name) {
    if (!match(";" $9, ";" name "=[^;]+")) return ""
    return substr(";" $9, RSTART + length(name) + 2, RLENGTH - length(name) - 2)
  }
  FNR == NR {
    if ($3 == "CDS") {
      id = attr("protein_id")
      if (id == "") next
      # a protein on two sequences, such as X and Y, counts once
      if (!(id in seqid)) seqid[id] = $1
      if ($1 != seqid[id]) next
      gene[id] = attr("locus_tag")
      if (gene[id] == "") gene[id] = attr("gene")
      len[id] += $5 - $4 + 1
    }
    next
  }
  FNR == 1 {
    for (id in gene) if (len[id] > len[best[gene[id]]]) best[gene[id]] = id
  }
  /^>/ { split($0, word, /[> ]/); keep = best[gene[word[2]]] == word[2] }
  keep
' speciesA.gff3 speciesA.faa > proteomes/speciesA.fa
```

Then run OrthoFinder on the folder. The file names become the table's column
names:

<!-- from: scripts/build_orthofinder_synteny.sh -->

```bash
# -og stops after the orthogroups, skipping the gene trees and the species
# tree, which are most of the runtime.
# -S diamond picks the aligner; -t is threads.
orthofinder -f proteomes -og -S diamond -t "$(getconf _NPROCESSORS_ONLN)"
```

With `-og`, OrthoFinder 3 names the table `MCL_Orthogroups.tsv`. Pass that to
`orthologs2jbrowse orthofinder` where the commands above say `Orthogroups.tsv`.

The [build script](#reproduce-it-end-to-end) also runs every step on this page
from a genome and an annotation each, and needs `gffread` to translate the
genes. List the genomes in a manifest, as local paths or URLs:

```bash
cat > my_genomes.tsv <<'EOF'
# name    genome                    annotation              aliases
speciesA  data/speciesA.fa.gz       data/speciesA.gff3.gz
speciesB  https://host/B.fa.gz      https://host/B.gff3.gz  GCF_000001405.40
EOF

bash build_orthofinder_synteny.sh my_genomes.tsv
npx --yes serve orthofinder_my_genomes_build/jbrowse2  # then open the printed URL
```

The optional fourth column gives the chromosomes their usual names, from an NCBI
accession or a two-column table of aliases.

With `MSA=1`, the script also keeps OrthoFinder's alignment and gene tree for
each orthogroup, which the MSA view plugin opens from a gene on the genome
([OrthoFinder in the plugin's docs](https://github.com/GMOD/jbrowse-plugin-msaview/blob/main/docs/your-own-alignments.md#an-orthofinder-run)).

## Reproduce it end to end

[`build_orthofinder_synteny.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_orthofinder_synteny.sh)
builds the wheat set:

- Download each genome's proteins, GFF3 and sequence report from NCBI, and keep
  each gene's longest protein under its gene id.
- Run OrthoFinder, and convert the orthogroups to a table with a gene BED and a
  `.chrom.sizes` per genome.
- Chain every pair of genomes into collinear blocks with `MCScanX_h`.
- Write the config with gene tracks, both synteny tracks and a stacked session.

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_orthofinder_synteny.sh
bash build_orthofinder_synteny.sh wheat
npx --yes serve orthofinder_wheat_build/jbrowse2  # then open the printed URL
```

<details>
<summary>Other genome sets and cutoffs the script takes</summary>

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

Each set has a hosted config to open, such as
`https://jbrowse.org/demos/orthofinder_drosophila/config.json`. Two variables
set the cutoffs:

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

</details>

## See also

- [](/docs/tutorials/mcscan_synteny_grape_peach)
- [](/docs/tutorials/brassica_ancestral_blocks_synteny)
- [](/docs/tutorials/homoeolog_synteny)
- [](/docs/user_guides/linear_synteny_view)
- [](/docs/config_guides/synteny_track)
- [](/docs/config/mcscanblocksadapter)

## Citations

- Devos, Dubcovsky, Dvořák, Chinoy and Gale (1995).
  [Structural evolution of wheat chromosomes 4A, 5A, and 7B and its impact on recombination](https://doi.org/10.1007/BF00220890)
- Emms and Kelly (2019).
  [OrthoFinder: phylogenetic orthology inference for comparative genomics](https://doi.org/10.1186/s13059-019-1832-y)
- Emms, Liu, Belcher, Holmes and Kelly (2026).
  [OrthoFinder: improved phylogenetic orthology inference with enhanced accuracy and scalability](https://doi.org/10.1038/s41592-026-03126-6)
- Wang et al. (2012).
  [MCScanX: a toolkit for detection and evolutionary analysis of gene synteny and collinearity](https://doi.org/10.1093/nar/gkr1293)
