---
title: 'Fly pangenome: tell apart the duplicated alleles of one gene'
sidebar_label: Pangenome (fly)
description:
  Stack assemblies at a nicotine resistance gene, tell apart strains whose
  duplications differ, and draw the same picture from assemblies of your own
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: Other species
---

Two strains with an extra copy of the same gene need not have the same allele.
In _Drosophila melanogaster_, the second largest effect on nicotine resistance
maps to two detoxification genes, _Cyp28d1_ and _Cyp28d2_ (Marriage et al.
2014). Chakraborty et al. (2019) found several different duplications there.

We line up the assemblies of the strains they studied at
`chr2L:5,197,000-5,260,005` of the reference dm6, and tell the alleles apart by
which genes repeat and where each repeat ends.

<Figure caption="Cyp28d1, in red, and Cyp28d2, in blue, on dm6 and five strains. A gray ribbon joins sequence that aligns between a row and the next." src="/img/pangenome/fly_rows_cyp28d1.png" />

## Prerequisites

The figure needs only a browser. To
[draw your own assemblies](#your-own-assemblies) you need:

- `python3`, `samtools` and `minimap2`
- [JBrowse Desktop](/docs/quickstart_desktop), version 5

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,minimap2,python -->

```bash
# Debian/Ubuntu
sudo apt install samtools minimap2 python-is-python3
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools minimap2 python
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,minimap2,python -->

## The data

The strains are among the 29 assemblies of the
[fly pangenome graph](https://genomes.jbrowse.org/pangenomes/fly/) on
genomes.jbrowse.org. Thirteen are founders of the Drosophila Synthetic
Population Resource (DSPR), with names such as A1 and B4.

The last three files are for [Draw your own assemblies](#your-own-assemblies):

| What it is                                     | File                                                                                                                                                                          |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The 29 assemblies and their GenBank accessions | [README.txt](https://jbrowse.org/demos/fly_pangenome/README.txt)                                                                                                              |
| The dm6 genome                                 | [dm6.fa.gz](https://genome-browser.s3.amazonaws.com/goldenPath/dm6/bigZips/dm6.fa.gz)                                                                                         |
| The genes NCBI annotates on dm6                | [ncbiRefSeq.gff.gz](https://jbrowse.org/ucsc/dm6/ncbiRefSeq.gff.gz)                                                                                                           |
| Founder B4's assembly                          | [GCA_003402005.1_ASM340200v1_genomic.fna.gz](https://ftp.ncbi.nlm.nih.gov/genomes/all/GCA/003/402/005/GCA_003402005.1_ASM340200v1/GCA_003402005.1_ASM340200v1_genomic.fna.gz) |

## Read the repeats at Cyp28d1 {#cyp28d1}

Click **Open or rebuild this view** under the figure, then **Open in JBrowse
Web**. In the track **Cyp28d1, one assembly per row**, all rows start at the
same place and share one scale.

- **A ribbon** joins sequence that aligns between a row and the row below it.
- **White space between ribbons** is sequence that one of the two rows lacks, or
  has somewhere else.
- **The genes** are dm6's transcripts aligned to each strain's sequence, so a
  second copy is drawn as a second gene.

dm6 has one copy of each gene. In the rows below it:

- **A4** has a second _Cyp28d1_ and no second _Cyp28d2_.
- **B4** has a second _Cyp28d1_ and, in the space before it, the last three
  quarters of _Cyp28d2_, too short to be drawn as a gene.[^b4]
- **A1** has B4's duplication, with a 4.7 kb transposon in the middle of the
  second _Cyp28d1_. That copy is likely broken.
- **A2** repeats 15 kb with both genes whole, and CG7742, the gray gene that
  overlaps the end of _Cyp28d1_.
- **B1** has A2's stretch three times, with a 7.5 kb transposon in the second.

A count alone would call A4, B4 and A1 the same, with two copies of _Cyp28d1_
each.

Between A1 and A2, read the genes and not the ribbons. A stretch is paired only
once, so ribbons between rows with different duplications jump from repeat to
repeat.

[^b4]:
    Chakraborty et al. call this copy nearly complete, with only part of the
    first exon missing. In the assembly it lacks the whole first exon, with the
    start codon, and nearly all of the second.

## Sort the panel into alleles {#panel}

The [build script](#reproduce) looks for the genes in all 29 assemblies. A copy
split by a transposon counts, and part of a gene does not. Length is measured
between two fixed points on either side, 25.0 kb apart in dm6:

| Allele                                        | _Cyp28d1_ and _Cyp28d2_ found | Length          | Assemblies                             |
| --------------------------------------------- | ----------------------------- | --------------- | -------------------------------------- |
| Single copy, as in dm6                        | 1 and 1                       | 24.9 to 25.2 kb | the other 19                           |
| Second _Cyp28d1_                              | 2 and 1                       | 30.3 kb         | A4 (KSA2), A4_HiFi                     |
| _Cyp28d1_ and part of _Cyp28d2_               | 2 and 1                       | 31.1 kb         | B4 (RVC3_B4)                           |
| The same with a transposon in the second copy | 2 and 1                       | 35.8 kb         | A1 (Canton-S_A1), BDSC_1282, BDSC_6027 |
| Both genes, twice                             | 2 and 2                       | 40.2, 40.6 kb   | A2 (BOG1_A2), CantonS_Yunnan           |
| Both genes, three times                       | 3 and 3                       | 63.0 kb         | B1 (BER1_B1)                           |
| Second _Cyp28d2_                              | 1 and 2                       | 28.2 kb         | SAM_HiFi                               |

- **A seventh allele** in the paper, A7, has single copies and a 185 bp
  transposon in an intron of _Cyp28d2_, which a count of genes does not show.
- **SAM_HiFi**, a later assembly, has an allele that none of the paper's strains
  has.
- **A strain's name does not tell you its allele.** A1 and CantonS_Yunnan are
  both Canton-S stocks, and CantonS_Yunnan has A2's allele.

In the paper, A2 and B4 resist nicotine best and have the highest expression of
_Cyp28d1_, with A4 next in resistance. A1, whose second copy is split, has less
of both than B4. B1 was not in the flies tested.

## Compare with the fly graph {#graph}

The fly graph page draws the same 29 assemblies as a pangenome graph on dm6.
Open
[_Cyp28d1_ there](https://genomes.jbrowse.org/pangenomes/fly/?region=chr2L%3A5%2C200%2C000-5%2C220%2C000).
Its rows group the strains by how their sequence differs from dm6.

- **Right:** A2 and B1 read as insertions.
- **Wrong:** A1, A4 and B4 look as if they had lost _Cyp28d2_, because the graph
  writes their repeats as a longer replacement for all or part of it. The page
  leaves six such strains out here, as its **Method** fold says.

At a repeat like this one, count genes on the assemblies. At a single insertion,
such as the transposons in the page's _garnet_, _forked_ and _white_ examples,
the graph and the assemblies read alike.

**Open in JBrowse** opens the graph itself, and **Files** lists its files. To
load your own graph, see [](/docs/tutorials/pangenome_prepare_graph).

## Draw your own assemblies {#your-own-assemblies}

The rows need no graph. `assembly_gene_rows.py` takes a region of a reference
genome, that genome's genes, and a FASTA file for each assembly. It needs the
second script beside it:

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/assembly_gene_rows.py
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/hprc_gene_rows.py
```

To try it on dm6 and founder B4, download about 90 MB:

```bash
curl -f https://genome-browser.s3.amazonaws.com/goldenPath/dm6/bigZips/dm6.fa.gz | gunzip > dm6.fa
curl -f -o genes.gff3.gz https://jbrowse.org/ucsc/dm6/ncbiRefSeq.gff.gz
curl -f https://ftp.ncbi.nlm.nih.gov/genomes/all/GCA/003/402/005/GCA_003402005.1_ASM340200v1/GCA_003402005.1_ASM340200v1_genomic.fna.gz | gunzip > B4.fa
```

Give the assemblies in the order you want the rows, each FASTA file plain or
compressed with `bgzip`:

<!-- from: scripts/build_species_gene_rows.sh -->

```bash
# --genes: GFF3 whose sequence names are the reference FASTA's
# --out: the folder to write
python3 assembly_gene_rows.py chr2L:5,197,000-5,222,000 B4.fa \
  --reference dm6.fa --genes genes.gff3.gz --out cyp28d1
```

```text output
dm6  chr2L:5197000-5222000        25.0 kb  Msp300 Cyp28d2 Cyp28d1 CG7742(-) CG14034(-) TpnC25D tkv(-)
B4   CM010521.1:5166335-5197424   31.1 kb  Msp300 Cyp28d2 Cyp28d1 Cyp28d1 CG7742(-) CG14034(-) TpnC25D tkv(-)
wrote cyp28d1/config.json
```

The script finds the region by its two ends, so your chromosomes can have any
names. `(-)` marks a gene on the reverse strand.

To see the rows, choose **File → Open config.json or .jbrowse file...** on
JBrowse Desktop's start screen and pick `cyp28d1/config.json`.

- **To check many assemblies**, add `--list`, which prints the genes of each and
  draws nothing. A note names any assembly with a gap in the region.
- **If an end is "in it 2 times", or a note says a copy is outside a row**, your
  region ends in a repeat, and the count can be too low. Start or stop it
  further out.
- **If a gene you expect is missing**, lower `--identity` from 0.9. If the
  reference's own copy has lost exons, as for the
  [mouse gene _Nnt_](/docs/tutorials/pangenome_mouse), give a transcript with
  `--transcripts`.
- **If the ribbons break up**, put a row with one copy between two that have
  different repeats, or use `--preset asm20` for assemblies that differ more.
- **If an assembly "runs the other way"**, reverse-complement that sequence with
  `samtools faidx -i --mark-strand no your.fa CONTIG > flipped.fa`.
- **A partial copy**, such as B4's _Cyp28d2_, shows as white space. A copy is
  drawn when nine tenths of the transcript is there.
- **A copy split by more than 10 kb**, as by a long transposon, is not counted
  when the assembly has another copy. The row is still longer than the
  reference's, so compare the lengths too.

## Reproduce it end to end {#reproduce}

The build script makes the data behind the figure and the table. It:

- downloads the stretch around the genes, for dm6 and the 29 assemblies, from
  GenBank
- prints the length and genes of each
- aligns the rows drawn here and writes a JBrowse config

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_species_gene_rows.sh
bash build_species_gene_rows.sh fly
```

The graph on genomes.jbrowse.org comes from
[`build_fly_pangenome_cactus.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_fly_pangenome_cactus.sh),
which runs Minigraph-Cactus on the same assemblies.
[](/docs/tutorials/pangenome_cactus) teaches the steps.

## See also

- [](/docs/tutorials/pangenome_hprc)
- [](/docs/tutorials/pangenome_dog)
- [](/docs/tutorials/pangenome_mouse)
- [](/docs/user_guides/multiway_synteny_display)
- [](/docs/user_guides/graph_genome_view)

## Citations

- Chakraborty et al. (2019).
  [Structural variants exhibit widespread allelic heterogeneity and shape variation in complex traits](https://doi.org/10.1038/s41467-019-12884-1)
- Li (2018).
  [Minimap2: pairwise alignment for nucleotide sequences](https://doi.org/10.1093/bioinformatics/bty191)
- Marriage et al. (2014).
  [Fine-mapping nicotine resistance loci in Drosophila using a multiparent advanced generation inter-cross population](https://doi.org/10.1534/genetics.114.162107),
  which mapped the resistance
