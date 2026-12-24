---
title: 'Dog pangenome: count copies of the amylase gene'
sidebar_label: Pangenome (dog)
description:
  Count the copies of AMY2B in dog, wolf and dingo assemblies from the genes
  found in each one, see where a longer row or a finished assembly gives the
  wrong count, and find the FGF4 copies that sit far from the gene
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: Other species
---

Most dogs have extra copies of _AMY2B_, the gene for the pancreatic enzyme that
digests starch, and wolves have one on each chromosome (Axelsson et al. 2013).
The copies stand in a row and are nearly identical, so short reads stack up on
one place and show the copies only as depth. In an assembly each copy has its
own place, and we can count the genes. A count can still be wrong, and we look
at how to tell, at `chr6:47,361,678-47,478,786` of the reference canFam4.

<Figure caption="AMY2B in six dog and wolf assemblies. Orange is the repeat that holds the gene and gray the sequence on either side, each joined to the row above." src="/img/pangenome/dog_rows_amy2b.png" />

## Prerequisites

The figures need only a browser. To [run the build script](#reproduce) you need
`python3`, `samtools` and `minimap2`.

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,minimap2,python -->

```bash
# Debian/Ubuntu
sudo apt install samtools minimap2 python-is-python3
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools minimap2 python
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,minimap2,python -->

## The data

The haplotypes are the 25 of the
[dog pangenome graph](https://genomes.jbrowse.org/pangenomes/dog/) on
genomes.jbrowse.org: 16 dogs, two wolves and two dingoes, five of them with both
haplotypes assembled. The reference is canFam4, a German Shepherd. You don't
need the files to follow the page, and the build script reads the stretch it
needs of each from GenBank.

| What it is                                        | File                                                                                                                                                                                                                   |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The assemblies and their GenBank accessions       | [README.txt](https://jbrowse.org/demos/dog_pangenome/README.txt), with the Great Dane (GCA_005444595.1) and a newer Alfie from the [graph's README](https://jbrowse.org/demos/dog_pangenome/dog-canfam4-mc.README.txt) |
| The genes NCBI annotates on canFam4               | [ncbiRefSeq.gff.gz](https://jbrowse.org/ucsc/canFam4/ncbiRefSeq.gff.gz)                                                                                                                                                |
| The _FGF4_ transcript, for the copies of its mRNA | [XM_038562502.1](https://www.ncbi.nlm.nih.gov/nuccore/XM_038562502.1)                                                                                                                                                  |

## Count the AMY2B genes in each row {#count}

Click **Open or rebuild this view** under the figure above, then **Open in
JBrowse Web**. It shows the track **AMY2B copies on one chromosome of each
animal**. All rows start at the same place and share one scale. They are sorted
by copy number, and not by ancestry.

- **An orange bar** is one copy of the repeat that holds _AMY2B_, 14.9 kb long.
  The bars are drawn 120 bp short at each end so that neighbors do not touch.
- **Each gene** is found by aligning canFam4's _AMY2B_ to that copy. NCBI calls
  the gene LOC607460 on canFam4.
- **A pale ribbon** compares a row with the row above it. It is orange between
  two copies of the repeat, and gray between the sequence on either side.
- **A ribbon that widens** goes from the last copy in one row to all the further
  copies in the row below. The copies match each other about equally, so the
  ribbons do not show which copies were added.
- **[rev]** marks a contig that runs the other way, the Mexican wolf's. Its row
  is turned round to match canFam4's.

Count the orange bars: one in canFam4 and the Mexican wolf, two in the Basenji,
three in the beagle, four in the Labrador of the assembly ROS_Cfam_1.0 and six
in Alfie, another Labrador. These are the copies in each assembly, on one of the
animal's two chromosomes, and [the count can be too low](#collapsed).

A drawn copy need not be a working gene. In ROS_Cfam_1.0 the fourth copy's
reading frame is broken by three small insertions. They are probably sequencing
errors, since all four copies in this assembly have 17 to 37 small insertions
and deletions against canFam4, and the other dogs' copies in the figure have at
most 6.

A dog has two of chromosome 6, so its copy number is the sum of two haplotypes.
Alfie's other haplotype has four, which makes ten.

## Check a count against the row's length {#length}

With one repeat of 14.9 kb per copy, the length of a row should give the same
count. Between two fixed points either side of the gene, canFam4 measures 55.0
kb, and most rows do agree:

| Haplotypes                                                                   | Length           | Copies by length     | _AMY2B_ genes found |
| ---------------------------------------------------------------------------- | ---------------- | -------------------- | ------------------- |
| canFam4, boxer, one Bernese, husky, two dingoes, two Mexican wolf haplotypes | 54.1 to 55.3 kb  | 1                    | 1                   |
| The other Bernese                                                            | 55.1 kb          | 1 or more            | 1 or more           |
| Two Greenland wolf haplotypes                                                | 60.5 kb          | 1.4                  | 1                   |
| Great Dane                                                                   | 53.2 kb          | not known            | not known           |
| Basenji                                                                      | 69.8 kb          | 2                    | 2                   |
| Beagle, whippet, Shiba Inu, New Guinea singing dog (both), cattle dog (one)  | 84.7 to 84.9 kb  | 3                    | 3                   |
| Cairn terrier, retriever Yella                                               | 90.1 and 86.5 kb | 3.4 and 3.1, or more | 3 or more           |
| Labrador Alfie (one), Labrador ROS_Cfam_1.0                                  | 99.6 and 99.8 kb | 4                    | 4                   |
| Mixed breed                                                                  | 124.9 kb         | 5.7 or more          | 5 or more           |
| Labrador Alfie (the other)                                                   | 129.2 kb         | 6                    | 6                   |

The cattle dog's other haplotype is left out, because its three copies are in
two places about 1 Mb apart. Three of the rows show why the genes, and not the
length, are the thing to count:

- **The Greenland wolf**, which is not in the figure, is 5.5 kb longer than
  canFam4 and has no second gene. The extra sequence lies beside the gene and is
  not a copy of it.
- **The Great Dane** is as long as canFam4 and has no gene. Its assembly has 19
  kb of unknown bases (N) there, so the gene is missing from the assembly, which
  says nothing about the dog.
- **The mixed breed** has five whole genes and part of a sixth, which ends at a
  gap in the assembly.

To print each assembly's length and genes, with a note where one has a gap, you
need:

- The two scripts fetched in
  [Draw your own assemblies](/docs/tutorials/pangenome_fly#your-own-assemblies).
- `canFam4.fa`, the genome from
  [UCSC](https://hgdownload.soe.ucsc.edu/goldenPath/canFam4/bigZips/canFam4.fa.gz)
  (809 MB), unpacked with `gunzip`.
- `genes.gff3.gz`, the canFam4 genes under [The data](#the-data), renamed.
- `dog1.fa` and `dog2.fa`, your assemblies, such as two of the panel's from
  GenBank.

<!-- from: scripts/build_species_gene_rows.sh -->

```bash
# --list: print each assembly's length and genes, and draw nothing
python3 assembly_gene_rows.py --list chr6:47,355,000-47,410,000 dog1.fa dog2.fa \
  --reference canFam4.fa --genes genes.gff3.gz
```

## Ask whether the assembly holds every copy {#collapsed}

An assembler can merge copies this alike, or stop among them. Besides the Great
Dane, four haplotypes in the table have a gap in the repeat: the Cairn terrier,
Yella and the mixed breed just past their last _AMY2B_, and one Bernese where
the repeat starts. Their counts are the fewest the haplotype can have.

A row with no gap can also be short. The Basenji, China, has two copies in the
assembly, but each has almost three times the read depth of single-copy
sequence, about six copies in all (Edwards et al. 2021). A row also shows one
haplotype only. Tasha, the boxer, has one _AMY2B_ in the assembly and 12 in the
genome by read depth, spread over three versions of the locus. At least one of
the three has a single copy, so the row may be right for that one (Jagannathan
et al. 2021).

Known copy numbers for a breed are a check too. German Shepherds had 15.8 copies
per dog on average, by digital PCR (Arendt et al. 2014), and canFam4, a German
Shepherd, has one. The low counts for dingoes and wolves do fit: 49 of 51 wolves
and 22 of 25 dingoes had two copies in all, as one per chromosome gives (Arendt
et al. 2016).

To count copies in one dog, take the depth of its reads over the gene against
the depth beside it. [](/docs/tutorials/population_cnv) shows copy numbers
counted from depth in human genomes, and how to
[count them in your own](/docs/tutorials/population_cnv#your-own-samples).

## Find a copy far from the gene {#fgf4}

Not every extra copy stands beside the first. Dachshunds, corgis and basset
hounds have short legs from a copy of _FGF4_ inserted elsewhere on chromosome
18, 28 Mb from the gene itself (Parker et al. 2009).

Open the track selector with the button at the top left of the view. Untick
**AMY2B copies on one chromosome of each animal**, because a track draws nothing
away from its own genes, and tick **FGF4 on chromosome 18, one assembly per
row**. Then type `chr18:20,719,000-20,731,878` in the location box.

<Figure caption="The site of the FGF4 copy on chromosome 18, in canFam4, a Cairn terrier and a Labrador. The copy is one unbroken block." src="/img/pangenome/dog_rows_fgf4_18.png" />

The Cairn terrier has 2.7 kb that the rows above and below it lack, with _FGF4_
inside. The gene has three exons where it normally sits, at `chr18:48,869,443`,
and here it is one block, because the copy was made from the gene's spliced
mRNA. Of the 25 haplotypes, the mixed breed is the only other one with it.

A second such copy, on chromosome 12, goes with short legs and disc disease
(Brown et al. 2017). To see it, swap tracks again, to **FGF4 on chromosome 12,
one assembly per row** at `chr12:33,929,000-33,943,208`. The beagle alone has
it.

## Compare with the dog graph {#graph}

The [dog graph page](https://genomes.jbrowse.org/pangenomes/dog/) draws the same
haplotypes as a pangenome graph, and its examples include these three loci. It
groups haplotypes by how their sequence differs from canFam4, not by gene. At
[_AMY2B_](https://genomes.jbrowse.org/pangenomes/dog/?region=chr6%3A47%2C370%2C000-47%2C402%2C000)
a graph can write extra copies as an insertion, or as part of the gene replaced
by something longer, which looks like a loss. The page leaves four haplotypes
out here, the Great Dane among them, and its **Method** fold says so. Take copy
numbers from the rows here. A single insertion, such as either _FGF4_ copy,
reads the same in both.

The page's **Open in JBrowse** button opens the graph, and its **Files** fold
lists the files behind it. To load a graph like it in your own JBrowse, see
[](/docs/tutorials/pangenome_prepare_graph).

## Reproduce it end to end {#reproduce}

The build script makes the data behind the figures and the table. It:

- reads the stretch around each locus from the assemblies in GenBank
- finds the genes in each one, and prints every haplotype's length and genes,
  with a note where the stretch has a gap
- aligns the rows drawn here and writes a JBrowse config

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_species_gene_rows.sh
bash build_species_gene_rows.sh dog
```

The graph on genomes.jbrowse.org comes from
[`build_dog_pangenome_cactus.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_dog_pangenome_cactus.sh),
about 16 hours on 20 cores. It patches an error that stops Minigraph-Cactus
v4.0.0 on this panel's chromosome 3
([issue 2120](https://github.com/ComparativeGenomicsToolkit/cactus/issues/2120)).
[](/docs/tutorials/pangenome_cactus) teaches the steps.

## See also

- [](/docs/tutorials/dog10k_svs)
- [](/docs/tutorials/pangenome_hprc)
- [](/docs/tutorials/pangenome_mouse)
- [](/docs/user_guides/multiway_synteny_display)
- [](/docs/user_guides/graph_genome_view)

## Citations

- Arendt et al. (2014).
  [Amylase activity is associated with AMY2B copy numbers in dog: implications for dog domestication, diet and diabetes](https://doi.org/10.1111/age.12179)
- Arendt et al. (2016).
  [Diet adaptation in dog reflects spread of prehistoric agriculture](https://doi.org/10.1038/hdy.2016.48)
- Axelsson et al. (2013).
  [The genomic signature of dog domestication reveals adaptation to a starch-rich diet](https://doi.org/10.1038/nature11837)
- Brown et al. (2017).
  [FGF4 retrogene on CFA12 is responsible for chondrodystrophy and intervertebral disc disease in dogs](https://doi.org/10.1073/pnas.1709082114)
- Edwards et al. (2021).
  [Chromosome-length genome assembly and structural variations of the primal Basenji dog (Canis lupus familiaris) genome](https://doi.org/10.1186/s12864-021-07493-6)
- Jagannathan et al. (2021).
  [Dog10K_Boxer_Tasha_1.0: A Long-Read Assembly of the Dog Reference Genome](https://doi.org/10.3390/genes12060847)
- Li (2018).
  [Minimap2: pairwise alignment for nucleotide sequences](https://doi.org/10.1093/bioinformatics/bty191)
- Parker et al. (2009).
  [An expressed fgf4 retrogene is associated with breed-defining chondrodysplasia in domestic dogs](https://doi.org/10.1126/science.1173275)
