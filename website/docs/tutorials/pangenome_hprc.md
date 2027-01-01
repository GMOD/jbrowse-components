---
title: "Human pangenome (HPRC): compare a gene's structural versions"
sidebar_label: Pangenome (HPRC)
description:
  See which genes are deleted, duplicated or inverted in assembled human
  haplotypes, find who has a deletion, and draw a gene of your own
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: HPRC release 2
---

People differ by whole genes: one chromosome has two copies where another has
one, or has a gene the reference genome lacks. The Human Pangenome Reference
Consortium (HPRC) has assembled both haplotypes of more than 200 people, so we
can align the sequences and see which genes each person has.

Below are the α-globin genes, at `chr16:165,472-185,496` of GRCh38.

<Figure caption="The α-globin genes on GRCh38 and on three people's haplotypes, which have one, two and three copies. A gray ribbon joins sequence that aligns between a row and the next." src="/img/pangenome/hprc_rows_hba.png" />

## Prerequisites

The figures need only a browser. To [draw your own gene](#draw-your-own-gene)
you need:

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

[HPRC release 2](https://doi.org/10.64898/2026.07.21.739710). The page needs no
download: the script for your own gene fetches the stretch it needs from each
assembly.

| What it is                                         | File                                                                                                                                                                     |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The list of assemblies, two per person             | [assemblies_release2_v1.0.index.csv](https://raw.githubusercontent.com/human-pangenomics/hprc_intermediate_assembly/main/data_tables/assemblies_release2_v1.0.index.csv) |
| The genes annotated on each assembly, one BED each | [README.txt](https://jbrowse.org/pangenome/hprc-grch38/genes/README.txt)                                                                                                 |

## Read the rows at the α-globin genes {#read-the-rows}

Click **Open or rebuild this view** under the figure above, then **Open in
JBrowse Web**. The track is **HBA1 and HBA2, one haplotype per row**.

- **The rows** are GRCh38, then one haplotype each, all on one scale. A
  haplotype is the sequence of one of a person's two chromosomes: `HG00642.2` is
  the second haplotype of HG00642.
- **A ribbon** joins sequence that aligns between a row and the row below it.
- **White space between ribbons** is sequence that one of the two rows lacks, or
  has somewhere else.
- **The genes** are found by aligning GRCh38's transcripts to each haplotype, so
  a second copy is drawn as a second gene.

The first and last gaps are each 3.8 kb:

- **HG00642.2 has one α-globin gene.** The gap opens on GRCh38's side. This is
  the −α3.7 deletion, a crossover between the two genes (Embury et al. 1980).
  The remaining gene is labelled _HBA1_, its best match.
- **HG00735.1 has three.** The gap opens on its side, over sequence that the row
  above lacks.

Click a gene for its position in that person's assembly.

## Find deletions at CFHR3 and CFHR1 {#cfhr}

_CFHR1_ to _CFHR5_ sit beside _CFH_, the gene for complement factor H. The
deletion of _CFHR3_ and _CFHR1_ goes with:

- a lower risk of age-related macular degeneration (Hughes et al. 2006)
- antibodies to factor H in atypical hemolytic uremic syndrome: 14 of 16
  patients with them had neither gene's protein (Józsi et al. 2008)

Each step from here has its own track, which is blank away from its genes. To
swap tracks:

1. Open the track selector with the button at the top left of the view.
2. Untick the α-globin track and tick **CFHR3 and CFHR1, one haplotype per
   row**.
3. Type `chr1:196,735,504-197,144,066` in the location box.

<Figure caption="The CFHR genes on GRCh38 and four haplotypes. Ribbons close over genes the lower row lacks and open over genes the upper row lacks." src="/img/pangenome/hprc_rows_cfhr.png" />

- **NA19700.1** has that deletion: the ribbons above it close over _CFHR3_ and
  _CFHR1_.
- **HG03195.1** has a different one, of _CFHR1_ and _CFHR4_.
- **HG01934.1** has two copies each of _CFHR1_ and _CFHR4_. The gap above it
  holds all four, because HG03195.1 has neither gene.

## Find a gene GRCh38 lacks at GSTT1 {#gstt1}

GRCh38's chromosome 22 has the common deletion of _GSTT1_, so a read from the
gene has no place on that chromosome to align. Tick **GSTT1, one haplotype per
row** at `chr22:23,973,439-24,105,552`.

<Figure caption="GSTT1 on GRCh38, which lacks it, on a haplotype that has it, and on another that lacks it." src="/img/pangenome/hprc_rows_gstt.png" />

HG00133.1 has 54 kb between the two ribbons, with _GSTT1_ inside. HG00128.2 has
the same 54 kb deletion as GRCh38, which Sprenger et al. (2000) mapped.

## Find an inversion at FLNA and EMD {#inversions}

An inversion loses no sequence, so read depth does not change. The rows show it
as a blue ribbon that crosses itself. Tick **FLNA and EMD, one haplotype per
row** at `chrX:154,321,350-154,405,883`.

<Figure caption="FLNA and EMD on GRCh38 and three haplotypes. Blue ribbons, which cross, join sequence that runs in opposite directions." src="/img/pangenome/hprc_rows_flna.png" />

In HG00126.2 _EMD_ comes before _FLNA_, and both genes point the other way. The
crossing ribbon is wider than the two genes because it includes the inverted
repeats on either side, whose recombination causes the inversion (Small et al.
1997).

## Count copies in the AMY1 array {#amylase}

The salivary amylase gene _AMY1_ sits in an array whose length varies from
person to person. Yilmaz et al. (2024) found 30 arrangements of the genes in 98
people. Tick **AMY1, one haplotype per row** at `chr1:103,564,353-103,985,775`.

<Figure caption="The amylase genes on GRCh38 and four haplotypes with 1, 3, 5 and 7 copies of AMY1, in red." src="/img/pangenome/hprc_rows_amy.png" />

Count the red genes for the copy number, not the gaps. The copies are nearly
identical, so the aligner chooses which ones to pair, and a white gap marks the
unpaired ones, not necessarily the added ones.

## Group haplotypes by ancestry to see who has the deletion {#who-has-it}

A genotype track shows how common each version is. We aligned the CFHR genes of
all 464 annotated haplotypes to GRCh38 and wrote the two deletions found in more
than one haplotype as a VCF, with a phased genotype per person.

Tick **Genes (GRCh38)** and **CFHR deletions in 464 haplotypes, called from the
assemblies**, at `chr1:196,735,000-196,960,000`. The second draws one line per
haplotype, grouped by 1000 Genomes ancestry.

<Figure caption="Two CFHR deletions as red bars under the genes they remove, and below them one line per haplotype, in bands by ancestry. A blue line is a haplotype with that deletion." src="/img/pangenome/hprc_cfhr_carriers.png" />

| Ancestry          | _CFHR3_ and _CFHR1_ deleted | _CFHR1_ and _CFHR4_ deleted |
| ----------------- | --------------------------- | --------------------------- |
| African (AFR)     | 71 of 136                   | 8 of 136                    |
| South Asian (SAS) | 31 of 72                    | 1 of 72                     |
| American (AMR)    | 15 of 88                    | 0 of 88                     |
| European (EUR)    | 7 of 60                     | 1 of 60                     |
| East Asian (EAS)  | 1 of 100                    | 1 of 100                    |
| Other             | 2 of 8                      | 0 of 8                      |
| All               | 127 of 464                  | 11 of 464                   |

- The table counts haplotypes. The percentage beside a deletion's name on the
  track counts people with at least one copy: 97 of 232 for the first, 30 of
  them with it on both chromosomes.
- The eight haplotypes of the Other row are at the foot of the track, without a
  label.
- Rarer losses are left out, such as NA19443.2's deletion of _CFHR5_.
- Two of the 127, HG02273.2 and HG04204.1, are assembly errors. By their short
  reads, both people have two copies of _CFHR3_ and _CFHR1_.
- Counts from HPRC's graph, as on genomes.jbrowse.org, are out of 462, because
  the graph leaves out HG00272.

Click a deletion to list each person's genotype. `1|0` means the first haplotype
has it, which is the row named `.1`.

## Draw your own gene

Give our script a gene symbol, and it lists the versions found in a sample of 40
haplotypes, from the genes annotated on each assembly:

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/hprc_gene_rows.py
python3 hprc_gene_rows.py CFHR1
```

```text output
GRCh38   307.6 kb  CFH CFHR3 CFHR1 CFHR4 CFHR2
    25   307.6 kb  CFH CFHR3 CFHR1 CFHR4 CFHR2
                   NA19776.1 HG03486.1 HG00272.1 HG00097.1
    14   222.9 kb  CFH CFHR4 CFHR2
                   HG00323.2 HG01358.1 HG04228.2 HG03583.2
     1   185.7 kb  CFH CFHR3 CFHR2
                   HG03239.2
```

Each version has its count, its length, its genes from left to right and up to
four of its haplotypes. `(-)` marks a gene on the reverse strand.

To draw some, give two to five haplotypes after the gene, from the list or any
other in release 2. A ribbon joins only neighboring rows, so put a haplotype
with every gene between two that lack different ones:

<!-- from: scripts/build_hprc_haplotypes.sh -->

```bash
python3 hprc_gene_rows.py CFHR1 HG00323.2 HG00097.1 HG03239.2
```

```text output
GRCh38       328.1 kb  CFH CFHR3 CFHR1 CFHR4 CFHR2
HG00323.2    243.4 kb  CFH CFHR4 CFHR2
HG00097.1    328.1 kb  CFH CFHR3 CFHR1 CFHR4 CFHR2
HG03239.2    206.2 kb  CFH CFHR3 CFHR2
wrote CFHR1/config.json
```

The rows run between the nearest genes that every row has once, plus a little
sequence at both ends, so they are longer than in the list. Most genes take
under a minute.

On JBrowse Desktop's start screen, choose **File → Open config.json or .jbrowse
file...** and pick `CFHR1/config.json`. The view opens with GRCh38 on top and
your haplotypes below it in the order you gave them.

- **To choose which to draw**, take one haplotype of each common version, or for
  a gene that varies in copy number the fewest, a middle count and the most. A
  version seen once can be an assembly error, so [check it](#limits) before you
  rely on it.
- **To see more of the panel**, add `--sample 150` to the first command. Each
  haplotype is a 2 MB download, kept in `hprc_cache` for the next gene.
- **To choose where the rows start and end**, give two genes in place of one, as
  in `CFH..CFHR5`.
- **To see who has a version**, turn on **HPRC release 2 structural variants, by
  ancestry** in the track selector. It draws HPRC's own calls, which
  [have limits](#limits).

We drew 26 clinically common genes, and counted the copies of each a second way,
by how often short stretches of it recur in the assembly. The two counts agreed
in every row, once the near-identical pseudogene of _CYP21A2_ was left out of
the second.

Of the 26, 22 read as clearly as the figures here, including _CYP2D6_, _C4A_,
_RHD_, _GSTM1_, _UGT2B17_, _HP_ and _F8_. Four need care:

- _SMN1_ and _MAPT_: repeats around each gene crowd the rows with ribbons.
- _HLA-DRB5_: alleles very different from GRCh38's, such as many of _HLA-DRB1_,
  go unnamed.
- _DEFB4A_: its repeat has copies in two places on chromosome 8 and the rows
  show one, so its copies can't be counted.

## Check where the picture can mislead {#limits}

- **The list of versions can miss a gene, so draw the haplotype to check.** The
  list reads an annotation copied over from GRCh38, which has two _C4_ genes for
  HG00128.1 where its sequence has three.
- **The list can lose a gene beside a near copy of it.** It shows _CYP2D6_
  missing from 11 of 40 haplotypes at full length, and all four we drew have it.
  The list marks such a version as probably having the gene.
- **HPRC's variant calls can put a haplotype's copies in the wrong place.** The
  graph they come from can merge similar genes. Of the 138 haplotypes in its
  _CFHR3_-_CFHR1_ deletion record, 11 have _CFHR3_ and lack _CFHR1_ and _CFHR4_.
  Where genes repeat, align the assemblies, as the rows here do.
- **No variant in the track does not mean no variant.** HPRC's calls have no
  record for the deletion of the whole _RHD_ gene (Wagner and Flegel 2000),
  which 87 of the 464 haplotypes have.
- **Names of near-identical copies are a best guess.** The transcripts of _SMN1_
  and _SMN2_ differ by two bases. Copies that match several alike take the first
  name. In a drawing of your own, every _AMY1_ copy on a haplotype is labelled
  _AMY1A_, though the GRCh38 row also has _AMY1B_ and _AMY1C_.
- **A deletion in an antibody gene cluster can be the cell line's.** Nearly
  every assembly comes from a
  [B-cell line](https://raw.githubusercontent.com/human-pangenomics/hprc_intermediate_assembly/main/data_tables/sample/hprc_release2_sample_metadata.csv),
  and B cells delete parts of _IGH_, _IGK_ and _IGL_ by V(D)J recombination
  (Rodriguez et al. 2021). Check it against other data from the donor.
- **An assembly can have a gap, be wrong or end early.** The script refuses a
  haplotype with more than 1,000 unknown bases in the stretch, such as HG02818.1
  at _F8_, or whose sequence breaks between the two outer genes.

## Reproduce it end to end

The build script makes the data behind every figure here. It:

- runs `hprc_gene_rows.py` at the five loci for the haplotypes in the figures
- reads the CFHR genes of every annotated haplotype, about 1 GB with the gene
  files, aligns them to GRCh38 and writes the deletions as a VCF
- joins the results into one JBrowse config

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_hprc_haplotypes.sh
bash build_hprc_haplotypes.sh
```

To draw HPRC's pangenome graph itself, or haplotype rows read from its walks as
in the JBrowse 5 paper, open
[HPRC's graph and the rows read from it](/docs/tutorials/pangenome_prepare_graph#hprc-graph-and-rows).
The graph guide covers
[its layouts](/docs/user_guides/graph_genome_view#three-layouts) and
[highlighting haplotypes on it](/docs/user_guides/graph_genome_view#bubbles-genes-and-walks-on-the-drawing).

## See also

- [](/docs/user_guides/multiway_synteny_display)
- [](/docs/user_guides/multivariant_track)
- [](/docs/user_guides/graph_genome_view)
- [](/docs/tutorials/hg002_haplotypes)
- [](/docs/tutorials/pangenome_prepare_graph)

## External links

- [HPRC page on genomes.jbrowse.org](https://genomes.jbrowse.org/pangenomes/hprc/),
  for the release's pangenome graph.
- [minimap2](https://github.com/lh3/minimap2)

## Citations

- [HPRC release 2](https://doi.org/10.64898/2026.07.21.739710)
- Hughes et al. (2006).
  [A common CFH haplotype, with deletion of CFHR1 and CFHR3, is associated with lower risk of age-related macular degeneration](https://doi.org/10.1038/ng1890)
- Józsi et al. (2008).
  [Factor H autoantibodies in atypical hemolytic uremic syndrome correlate with CFHR1/CFHR3 deficiency](https://doi.org/10.1182/blood-2007-09-109876)
- Sprenger et al. (2000).
  [Characterization of the glutathione S-transferase GSTT1 deletion](https://doi.org/10.1097/00008571-200008000-00009)
- Small et al. (1997).
  [Emerin deletion reveals a common X-chromosome inversion mediated by inverted repeats](https://doi.org/10.1038/ng0597-96)
- Yilmaz et al. (2024).
  [Reconstruction of the human amylase locus reveals ancient duplications seeding modern-day variation](https://doi.org/10.1126/science.adn0609)
- Embury et al. (1980).
  [Two different molecular organizations account for the single alpha-globin gene of the alpha-thalassemia-2 genotype](https://doi.org/10.1172/JCI109984)
- Rodriguez et al. (2021).
  [Limitations of lymphoblastoid cell lines for establishing genetic reference datasets in the immunoglobulin loci](https://doi.org/10.1371/journal.pone.0261374)
- Wagner and Flegel (2000).
  [RHD gene deletion occurred in the Rhesus box](https://pubmed.ncbi.nlm.nih.gov/10845894/)
- Fiddes et al. (2018).
  [Comparative Annotation Toolkit (CAT)](https://doi.org/10.1101/gr.233460.117),
  which annotated the genes the list of versions reads.
- Li (2018).
  [Minimap2: pairwise alignment for nucleotide sequences](https://doi.org/10.1093/bioinformatics/bty191)
