---
title: 'Arabidopsis pangenome: find accessions that lost a resistance gene'
sidebar_label: Pangenome (Arabidopsis)
description:
  Stack the assemblies of Arabidopsis thaliana accessions at the disease
  resistance gene RPS5, find the 13 of 26 that lack it, and see why the length
  of the sequence does not show who lost the gene
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: Other species
---

The gene _RPS5_ lets _Arabidopsis thaliana_ recognize a protein that the
bacterium _Pseudomonas syringae_ injects into its cells. Some wild accessions
have the gene and others have lost it whole, and both forms are old (Tian et al.
2002).

We look for _RPS5_ in 26 accessions' own assemblies, at
`Chr1:4,136,000-4,153,000` of the reference TAIR10. The length of the sequence
there suggests the wrong answer for one of them.

<Figure caption="RPS5, in red, on TAIR10 and four accessions, two of which lack it. A gray ribbon joins sequence that aligns between a row and the next." src="/img/pangenome/arabidopsis_rows_rps5.png" />

## Prerequisites

The figure needs only a browser. To [check a missing gene](#missing) or
[run the build script](#reproduce) you need `python3`, `samtools` and
`minimap2`.

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,minimap2,python -->

```bash
# Debian/Ubuntu
sudo apt install samtools minimap2 python-is-python3
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools minimap2 python
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,minimap2,python -->

## The data

The reference is TAIR10, the assembly of the Columbia (Col-0) accession. The
others are the 26 assemblies of the 1001 Genomes Plus project (Igolkina et al.
2025). One of them, Col-0.6909, is Columbia again.

You don't need the files to follow the page. The commands under
[Check that a missing gene is missing](#missing) download the first two.

| What it is                                       | File                                                                                       |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| The stretch around _RPS5_ from all 27 assemblies | [rps5.fa.gz](https://jbrowse.org/demos/gene_rows/arabidopsis/rps5.fa.gz)                   |
| The genes NCBI annotates on TAIR10               | [TAIR10.genes.gff.gz](https://jbrowse.org/demos/arabidopsis_pangenome/TAIR10.genes.gff.gz) |
| Each accession's number and country              | [README.txt](https://jbrowse.org/demos/arabidopsis_pangenome/README.txt)                   |

## See which rows have RPS5 {#rps5}

Click **Open or rebuild this view** under the figure above, then **Open in
JBrowse Web**. It shows the track **RPS5, one assembly per row**. All rows start
at the same place and share one scale.

- **A ribbon** joins sequence that aligns between a row and the row below it.
- **White space between ribbons** is sequence that one of the two rows lacks, or
  has somewhere else.
- **The genes** are found by aligning TAIR10's transcripts to each accession's
  sequence. A gene that is not drawn was not found.

In KBS-Mac-74 the ribbons close where _RPS5_ stands in TAIR10. The gene is gone,
but its neighbors _RFL1_ (blue, a close relative of _RPS5_) and AT1G12230 are
there. If the whole row ended there, the assembly could be to blame.

The bottom row, a second assembly of Col-0, has every gene TAIR10 has, so the
difference is between accessions and not between assemblies.

The deletion starts 0.5 kb before _RPS5_ and takes all the coding sequence of
two genes: _RPS5_ and AT1G12211, the gray gene under _RFL1_ on the other strand.

About 190 bp of other sequence stand in its place. Henk et al. (1999) found a
192 bp insert at the breakpoint of an _RPS5_ deletion, and read it as the mark
of a broken chromosome whose ends were rejoined.

## Compare the gene with the row's length {#length}

Each row's length is at its right edge. Losing _RPS5_ takes away 3.8 kb, so
KBS-Mac-74's row is 13.2 kb where TAIR10's is 17.0 kb. In the two rows below it,
length and gene do not go together:

- **TueWa1-2** is the longest at 24.7 kb and has _RPS5_. Its extra sequence is
  in _FMO_, _RFL1_ and the end of _RPS5_, so those genes are drawn in pieces.
- **Nyl-7** is 16.8 kb, almost the same as TAIR10, and lacks _RPS5_. It has 3.6
  kb more to the left of _RFL1_, which makes up for the loss.

The ribbons keep Nyl-7's two changes apart. Between Nyl-7 and the Col-0 row
under it, the gap left of _RFL1_ is wide on Nyl-7's side, and the gap at _RPS5_
is wide on Col-0's side.

The build script prints the length and the genes of every accession:

| Accessions                                                                                             | Length          | _RPS5_ |
| ------------------------------------------------------------------------------------------------------ | --------------- | ------ |
| 35-1, 85-3, Angit-1, Elh-2, IP-Cum-1, IP-Gra-0, IP-Pva-1, KBS-Mac-74, Lerik1-4, Stiav-1, Taz-0, TRA-01 | 13.2 kb         | lost   |
| Nyl-7                                                                                                  | 16.8 kb         | lost   |
| Areeiro-1, Col-0.6909, ET-86.4, Fly2-2, HSm, IP-Ven-0, Noveg-3, Qar-8a, Rabacal-1, Sq-1, T690, Tnz-1   | 16.9 to 17.6 kb | kept   |
| TueWa1-2                                                                                               | 24.7 kb         | kept   |

Thirteen of the 26 accessions lack the gene, and a cutoff on length would miss
Nyl-7. In a list of variants against TAIR10, Nyl-7 is one deletion and one
insertion, and only the deletion's position says that a gene is lost.

## Check that a missing gene is missing {#missing}

A gene can also go undrawn because it has changed too much to match. _RFL1_
shows the risk:

- In the 13 accessions without _RPS5_, _RFL1_ differs from TAIR10's at 3 to 4
  bases in 100. In the 13 with _RPS5_, fewer than 1 in 200 differ. Each gap
  counts once.
- A search that asks for 97% identity misses _RFL1_ in the 13 without _RPS5_.
- The rows here ask for 90%, which finds _RFL1_ in every accession and still
  finds no _RPS5_ in the 13.

Tian et al. (2002) found this divided stretch around the deletion, and took it
as the mark of two old forms kept side by side by selection.

To see the limit at work, fetch the script from
[Draw your own assemblies](/docs/tutorials/pangenome_fly#your-own-assemblies),
the genes, and the stretch from each assembly:

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/assembly_gene_rows.py
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/hprc_gene_rows.py
curl -f -o genes.gff3.gz https://jbrowse.org/demos/arabidopsis_pangenome/TAIR10.genes.gff.gz
# write one FASTA per assembly, such as Nyl-7.fa, from records named ACCESSION#CONTIG:START-END
curl -f https://jbrowse.org/demos/gene_rows/arabidopsis/rps5.fa.gz | gunzip -c |
  awk '/^>/ { split(substr($1, 2), name, "#"); file = name[1] ".fa"; print ">" name[2], $2 >file; next }
    { print >file }'
```

Then list the genes at a limit of 97%:

<!-- from: scripts/build_species_gene_rows.sh -->

```bash
# --list: print each accession's length and genes, and draw nothing
# --identity: how closely a copy has to match its transcript, 0.9 unless given
python3 assembly_gene_rows.py --list Chr1:4,136,000-4,153,000 KBS-Mac-74.fa Nyl-7.fa \
  --reference TAIR10.fa --genes genes.gff3.gz --identity 0.97
```

```text output
TAIR10      Chr1:4136000-4153000        17.0 kb  FMO AT1G12211(-) RFL1 RPS5 AT1G12230
KBS-Mac-74  1741_Chr1:4115123-4128306   13.2 kb  FMO
Nyl-7       6069_Chr1:4126795-4143610   16.8 kb  FMO AT1G12230
```

Two more checks agree that _RPS5_ is lost:

- We searched the five chromosomes of each assembly for 2,640 stretches of 31
  bases from its coding sequence. None of the 13 has more than 19 of them, and
  every other accession has at least 2,390.
- The gene annotation made for each accession has the same 13 without it.

[](/docs/tutorials/pangenome_arabidopsis_genes) draws every gene of every
accession as a table of what is there.

## Compare with the Arabidopsis graph {#graph}

The
[Arabidopsis graph page](https://genomes.jbrowse.org/pangenomes/arabidopsis/)
draws the same accessions as a pangenome graph on TAIR10. Open
[_RPS5_ there](https://genomes.jbrowse.org/pangenomes/arabidopsis/?region=Chr1%3A4%2C132%2C000-4%2C157%2C000).
Its rows group the accessions by their changes. Two rows are labeled "RPS5
deletion", and one of them is Nyl-7 alone. Hovering over the yellow mark in
Nyl-7's row gives its other change, "12 bp replaced by 3.64 kb".

The page opens on _RPM1_, another resistance gene that some accessions lost
whole (Grant et al. 1998). Two of the 26 lack it: KBS-Mac-74 and Elh-2.

The page's **Open in JBrowse** button opens the graph, and its **Files** fold
lists the files behind it. To load a graph like it in your own JBrowse, see
[](/docs/tutorials/pangenome_prepare_graph).

## Reproduce it end to end {#reproduce}

The build script makes the data behind the figure and the table. It:

- reads the stretch around _RPS5_ of the 27 assemblies from jbrowse.org, 104 kB
- finds the genes in each one, and prints every accession's length and genes
- aligns the rows drawn here and writes a JBrowse config

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_species_gene_rows.sh
bash build_species_gene_rows.sh arabidopsis
```

The graph on genomes.jbrowse.org comes from
[`build_arabidopsis_pangenome_cactus.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_arabidopsis_pangenome_cactus.sh),
which takes about 4 hours on 20 cores. In one accession, 85-3, chromosomes 3 and
5 have swapped ends. The script cuts them where they switch so that
Minigraph-Cactus keeps both parts. [](/docs/tutorials/pangenome_cactus) teaches
the steps.

## See also

- [](/docs/tutorials/syri_synteny)
- [](/docs/tutorials/pangenome_hprc)
- [](/docs/tutorials/pangenome_mouse)
- [](/docs/user_guides/multiway_synteny_display)
- [](/docs/user_guides/graph_genome_view)

## Citations

- Grant et al. (1998).
  [Independent deletions of a pathogen-resistance gene in Brassica and Arabidopsis](https://doi.org/10.1073/pnas.95.26.15843)
- Henk et al. (1999).
  [A new Ac-like transposon of Arabidopsis is associated with a deletion of the RPS5 disease resistance gene](https://doi.org/10.1093/genetics/151.4.1581)
- Igolkina et al. (2025).
  [A comparison of 27 Arabidopsis thaliana genomes and the path toward an unbiased characterization of genetic polymorphism](https://doi.org/10.1038/s41588-025-02293-0)
- Li (2018).
  [Minimap2: pairwise alignment for nucleotide sequences](https://doi.org/10.1093/bioinformatics/bty191)
- Tian et al. (2002).
  [Signature of balancing selection in Arabidopsis](https://doi.org/10.1073/pnas.172203599)
