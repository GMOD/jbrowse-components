---
title: 'Mouse pangenome: find a deletion in the reference strain'
sidebar_label: Pangenome (mouse)
description:
  Stack strain assemblies at Nnt, where the mm39 reference lacks five exons, to
  tell whether a strain gained sequence or the reference lost it
guide_category: Tutorials
tutorial_category: Pangenomes
tutorial_subcategory: Other species
---

Sequence that a strain has and the reference lacks is reported as an insertion
in that strain, even where the reference is the genome that changed. The mouse
reference, mm39 (GRCm39), is a C57BL/6J mouse, and C57BL/6J has lost five exons
of _Nnt_, a gene for a mitochondrial enzyme, which leaves the strain glucose
intolerant (Freeman et al. 2006). Aligned to mm39, every other strain appears to
have an insertion there. We compare the strains' own assemblies to see which
genome changed, at `chr13:119,462,000-119,572,512` of mm39.

<Figure caption="Nnt on mm39 and three strains' assemblies. A gray ribbon joins sequence that aligns between a row and the next." src="/img/pangenome/mouse_rows_nnt.png" />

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

The strains are the 18 assemblies of the
[mouse strain graph](https://genomes.jbrowse.org/pangenomes/mouse/) on
genomes.jbrowse.org, from 17 inbred and wild-derived strains. Most come from
Helmy et al. (2026). You don't need the files to follow the page, and the build
script reads the stretch it needs of each from GenBank.

| What it is                                               | File                                                                 |
| -------------------------------------------------------- | -------------------------------------------------------------------- |
| The strain assemblies and their GenBank accessions       | [README.txt](https://jbrowse.org/demos/mouse_pangenome/README.txt)   |
| The genes NCBI annotates on mm39                         | [ncbiRefSeq.gff.gz](https://jbrowse.org/ucsc/mm39/ncbiRefSeq.gff.gz) |
| The full _Nnt_ transcript, with the exons C57BL/6J lacks | [NM_008710.3](https://www.ncbi.nlm.nih.gov/nuccore/NM_008710.3)      |

## Find the exons mm39 lacks at Nnt {#nnt}

Click **Open or rebuild this view** under the figure above, then **Open in
JBrowse Web**. It shows the track **Nnt, one assembly per row**. All rows start
at the same place and share one scale.

- **A ribbon** joins sequence that aligns between a row and the row below it.
- **White space between ribbons** is sequence that one of the two rows lacks, or
  has somewhere else.
- **Each gene** is found by aligning the full _Nnt_ transcript to that
  assembly's sequence, and its blocks are the exons the assembly has.

The first two rows match from end to end. The second row is a separate
telomere-to-telomere assembly of C57BL/6J, so the missing exons are not a
mistake in mm39. The gap below it opens toward C57BL/6NJ, which has 16.4 kb that
C57BL/6J lacks, with five exons inside. Click _Nnt_ in a row to count its coding
exons: under **Subfeatures**, the details list 16 CDS parts on the C57BL/6J rows
and 21 on the others.

mm39's own annotation gives no hint of this. NCBI's gene track for mm39 has only
the _Nnt_ transcript without the five exons, and a read from those exons has no
place on mm39's copy of the gene to align.

## Decide which genome changed {#which-changed}

The two rows alone cannot answer that, because 16.4 kb lost from C57BL/6J and
16.4 kb gained by C57BL/6NJ would draw the same ribbons. Ask two more questions
of the other strains.

- **Who else has the sequence.** All 16 other strains in the panel have it, and
  C57BL/6J alone lacks it. One loss in C57BL/6J explains that, where the
  alternative needs the same insertion to be in every other strain.
- **Whether a distant relative has it.** CAST/EiJ, the bottom row, comes from
  wild mice of another subspecies, _Mus musculus castaneus_. What it shares with
  C57BL/6NJ was most likely in their common ancestor.

The sequence itself agrees, since it holds five exons that complete the gene's
transcript. C57BL/6J lost them.

## Compare a true insertion at Myo5a {#myo5a}

The DBA/2J strain has a diluted coat color, caused by a retrovirus that inserted
itself in the pigment gene _Myo5a_ (Jenkins et al. 1981). Open the track
selector with the button at the top left of the view. Untick **Nnt, one assembly
per row**, because a track draws nothing away from its own genes, and tick
**Myo5a, one assembly per row**. Then type `chr9:75,078,000-75,126,773` in the
location box.

<Figure caption="Part of Myo5a on mm39 and three strains' assemblies. The gap above DBA/2J's row and the one below it are the same 8.7 kb." src="/img/pangenome/mouse_rows_myo5a.png" />

Between mm39 and the row below it, this looks just like _Nnt_: the lower row has
sequence that mm39 lacks. The rows further down differ. Below DBA/2J the ribbons
close again, since C57BL/6NJ and CAST/EiJ match mm39, and so does every other
strain in the panel. The sequence is in one strain only, so DBA/2J gained it.

The sequence itself agrees here too. The 8.7 kb lies in an intron, adds no exon,
and aligns along its length to the 8.4 kb genome of the AKV murine leukemia
virus.

|                                | _Nnt_                   | _Myo5a_          |
| ------------------------------ | ----------------------- | ---------------- |
| Reported against mm39 as       | an insertion            | an insertion     |
| Strains that have the sequence | all 16 besides C57BL/6J | DBA/2J alone     |
| CAST/EiJ, the distant relative | has it                  | lacks it         |
| What the sequence is           | exons of the same gene  | a retrovirus     |
| So what happened               | C57BL/6J lost it        | DBA/2J gained it |

A count can mislead where a loss is shared. Most laboratory strains have
C57BL/6J's deletion of three exons of _Mx1_, an antiviral gene (Staeheli et al.
1988), so there the wild-derived strains, which keep the exons, answer the
question.

## Read the same allele in the mouse graph {#graph}

The [mouse graph page](https://genomes.jbrowse.org/pangenomes/mouse/) draws the
panel as a pangenome graph on mm39. Open
[_Nnt_ there](https://genomes.jbrowse.org/pangenomes/mouse/?region=chr13%3A119%2C460%2C000-119%2C560%2C000):
its rows are the strains grouped by how they differ from mm39. Both groups whose
name starts "intact Nnt" have a light purple mark, "longer sequence here", at
119.51 Mb. That mark is the 16.4 kb you saw above. The page's other examples are
read the same way, starting from the question of which strains share a row.

The page's **Open in JBrowse** button opens the graph itself, and its **Files**
fold lists the files behind it. To load a graph like it in your own JBrowse, see
[](/docs/tutorials/pangenome_prepare_graph).

## Try your own assemblies

[Draw your own assemblies](/docs/tutorials/pangenome_fly#your-own-assemblies) in
the fly tutorial makes this picture from any set of FASTA files, and gives the
two scripts to download. Where the reference has lost exons, its annotation has
lost them too, so the script also needs a full transcript.

This command downloads the one for _Nnt_ and names it. The two numbers are where
the coding sequence starts and ends, from the CDS line of its GenBank record:

```bash
curl -f "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=nuccore&id=NM_008710.3&rettype=fasta" |
  sed '1s/.*/>Nnt CDS=162-3422/' > Nnt.fa
```

The other inputs, with each genome unpacked by `gunzip`:

- `mm39.fa`, from
  [UCSC](https://hgdownload.soe.ucsc.edu/goldenPath/mm39/bigZips/mm39.fa.gz)
  (871 MB)
- `genes.gff3.gz`, the mm39 genes under [The data](#the-data), renamed
- `C57BL_6NJ.fa` and `CAST_EiJ.fa`, two of the strains, from UCSC's copies of
  [GCA_921999865.2](https://hgdownload.soe.ucsc.edu/hubs/GCA/921/999/865/GCA_921999865.2/GCA_921999865.2.fa.gz)
  (820 MB) and
  [GCA_921999005.2](https://hgdownload.soe.ucsc.edu/hubs/GCA/921/999/005/GCA_921999005.2/GCA_921999005.2.fa.gz)
  (817 MB)

<!-- from: scripts/build_species_gene_rows.sh -->

```bash
# --transcripts: look for this transcript of Nnt in place of the annotated one
python3 assembly_gene_rows.py chr13:119,462,000-119,556,000 C57BL_6NJ.fa CAST_EiJ.fa \
  --reference mm39.fa --genes genes.gff3.gz --transcripts Nnt.fa --out nnt
```

Open `nnt/config.json` in JBrowse Desktop, as the fly tutorial shows.

## Reproduce it end to end {#reproduce}

The build script makes the data behind both figures. It:

- reads the stretch around each gene from the 18 assemblies and mm39 in GenBank
- finds the genes in each one, and prints what every strain has
- aligns the rows drawn here and writes a JBrowse config

```bash
curl -fO https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_species_gene_rows.sh
bash build_species_gene_rows.sh mouse
```

The graph on genomes.jbrowse.org is built with `minigraph`, one chromosome at a
time, by
[`build_mouse_pangenome.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_mouse_pangenome.sh),
in about 31 hours on 16 cores. [](/docs/tutorials/pangenome_celegans) teaches
those steps on a small genome.

## See also

- [](/docs/tutorials/pangenome_hprc)
- [](/docs/tutorials/pangenome_dog)
- [](/docs/tutorials/pangenome_fly)
- [](/docs/user_guides/multiway_synteny_display)
- [](/docs/user_guides/graph_genome_view)

## Citations

- Freeman et al. (2006).
  [Deletion of nicotinamide nucleotide transhydrogenase: a new quantitive trait locus accounting for glucose intolerance in C57BL/6J mice](https://doi.org/10.2337/db06-0358)
- Helmy et al. (2026).
  [High-quality mouse reference genomes reveal the structural complexity of the murine protein-coding landscape](https://doi.org/10.1016/j.xgen.2025.101074)
- Jenkins et al. (1981).
  [Dilute (d) coat colour mutation of DBA/2J mice is associated with the site of integration of an ecotropic MuLV genome](https://doi.org/10.1038/293370a0)
- Li (2018).
  [Minimap2: pairwise alignment for nucleotide sequences](https://doi.org/10.1093/bioinformatics/bty191)
- Staeheli et al. (1988).
  [Influenza virus-susceptible mice carry Mx genes with a large deletion or a nonsense mutation](https://doi.org/10.1128/mcb.8.10.4518-4523.1988)
- Toye et al. (2005).
  [A genetic and physiological study of impaired glucose homeostasis control in C57BL/6J mice](https://doi.org/10.1007/s00125-005-1680-z),
  which found the deletion
