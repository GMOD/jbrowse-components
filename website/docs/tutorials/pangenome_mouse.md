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
in the strain, even where the reference is the genome that changed.

The mouse reference, mm39 (GRCm39), is a C57BL/6J mouse. That strain has lost
five exons of _Nnt_, a gene for a mitochondrial enzyme, and is glucose
intolerant as a result (Freeman et al. 2006). We compare the assemblies of other
strains to see which genome changed, at `chr13:119,462,000-119,572,512` of mm39.

<Figure caption="Nnt on mm39 and three strains' assemblies. A gray ribbon joins sequence that aligns between a row and the next." src="/img/pangenome/mouse_rows_nnt.png" />

## Prerequisites

The figures need only a browser. To [run the build script](#reproduce) or draw
[your own assemblies](#try-your-own-assemblies) you need `python3`, `samtools`
and `minimap2`. Your own assemblies open in
[JBrowse Desktop](/docs/quickstart_desktop), version 5.

<!-- BEGIN GENERATED TUTORIAL_INSTALL samtools,minimap2,python -->

```bash
# Debian/Ubuntu
sudo apt install samtools minimap2 python-is-python3
# or conda, which has every tool above
conda install -c bioconda -c conda-forge samtools minimap2 python
```

<!-- END GENERATED TUTORIAL_INSTALL samtools,minimap2,python -->

## The data

The 18 assemblies are those of the
[mouse strain graph](https://genomes.jbrowse.org/pangenomes/mouse/) on
genomes.jbrowse.org, from 17 inbred and wild-derived strains. Helmy et al.
(2026) published 16 of them. You don't need the files to follow the page.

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
  assembly's sequence. Its blocks are the exons the assembly has.

Go down the rows:

- **mm39 and C57BL/6J, assembled again** match from end to end. The second is a
  separate telomere-to-telomere assembly, so the missing exons are not a mistake
  in mm39.
- **C57BL/6NJ** has 16.4 kb that C57BL/6J lacks, with five exons inside.
  CAST/EiJ has those exons too.

Each row's name gives its number of coding exons. To see them listed, click
_Nnt_ in a row. Under **Subfeatures**, the details list each one as a CDS part.

mm39 alone gives no hint of this. NCBI annotates only an _Nnt_ transcript
without the five exons, and a read from those exons has no place to align in
mm39's copy.

## Decide which genome changed {#which-changed}

A loss in C57BL/6J and a gain in C57BL/6NJ would draw the same ribbons, so ask
two questions of the other strains:

- **Who else has the sequence?** All 16 other strains in the panel do. One loss
  in C57BL/6J explains that, where a gain needs the same insertion in all 16.
- **Does a distant relative have it?** CAST/EiJ, the bottom row, comes from wild
  _Mus musculus castaneus_, another subspecies. What it shares with C57BL/6NJ
  was most likely in their common ancestor.

The sequence itself agrees, since its five exons complete the gene's transcript.
C57BL/6J lost them.

## Compare a true insertion at Myo5a {#myo5a}

The DBA/2J strain has a diluted coat color, caused by a retrovirus that inserted
itself in the pigment gene _Myo5a_ (Jenkins et al. 1981). To see it:

1. Open the track selector with the button at the top left of the view.
2. Untick **Nnt, one assembly per row**, which draws nothing away from _Nnt_,
   and tick **Myo5a, one assembly per row**.
3. Type `chr9:75,078,000-75,126,773` in the location box.

<Figure caption="Part of Myo5a on mm39 and three strains' assemblies. The gap above DBA/2J's row and the one below it are the same 8.7 kb." src="/img/pangenome/mouse_rows_myo5a.png" />

Between mm39 and DBA/2J this looks just like _Nnt_. The other strains tell them
apart:

- **Below DBA/2J the ribbons close again**, since C57BL/6NJ and CAST/EiJ match
  mm39. So does every other strain in the panel, so DBA/2J gained the sequence.
- **The sequence is a virus.** The 8.7 kb lies in an intron, adds no exon, and
  aligns along its length to the 8.4 kb genome of the AKV murine leukemia virus.

|                                | _Nnt_                   | _Myo5a_          |
| ------------------------------ | ----------------------- | ---------------- |
| Reported against mm39 as       | an insertion            | an insertion     |
| Strains that have the sequence | all 16 besides C57BL/6J | DBA/2J alone     |
| CAST/EiJ, the distant relative | has it                  | lacks it         |
| What the sequence is           | exons of the same gene  | a retrovirus     |
| So what happened               | C57BL/6J lost it        | DBA/2J gained it |

A count can mislead where a loss is shared. Most laboratory strains have
C57BL/6J's deletion of three exons of _Mx1_, an antiviral gene (Staeheli et al.
1988). There the wild-derived strains, which keep the exons, answer the
question.

## Read the same allele in the mouse graph {#graph}

The mouse graph page draws the panel as a pangenome graph on mm39:

1. Open
   [_Nnt_ there](https://genomes.jbrowse.org/pangenomes/mouse/?region=chr13%3A119%2C460%2C000-119%2C560%2C000).
   The rows group the strains by how they differ from mm39.
2. Find the two rows whose name ends in "intact Nnt". Both have a yellow mark,
   "adds, or longer here", at 119.51 Mb, which is the 16.4 kb above.

**Open in JBrowse** opens the graph itself, and **Files** lists its files. To
load your own graph, see [](/docs/tutorials/pangenome_prepare_graph).

## Try your own assemblies

[Draw your own assemblies](/docs/tutorials/pangenome_fly#your-own-assemblies) in
the fly tutorial makes this picture from any set of FASTA files. Download the
two scripts it names.

Where the reference has lost exons, so has its annotation, and the script needs
a full transcript. This downloads the one for _Nnt_. The two numbers are from
the CDS line of its GenBank record:

```bash
curl -f "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=nuccore&id=NM_008710.3&rettype=fasta" |
  sed '1s/.*/>Nnt CDS=162-3422/' > Nnt.fa
```

The other inputs, with each genome unpacked by `gunzip`:

- `mm39.fa`, from
  [UCSC](https://genome-browser.s3.amazonaws.com/goldenPath/mm39/bigZips/mm39.fa.gz)
  (871 MB)
- `genes.gff3.gz`, the mm39 genes under [The data](#the-data), renamed
- `C57BL_6NJ.fa` and `CAST_EiJ.fa`, two of the strains, from UCSC's copies of
  [GCA_921999865.2](https://genome-browser.s3.amazonaws.com/hubs/GCA/921/999/865/GCA_921999865.2/GCA_921999865.2.fa.gz)
  (820 MB) and
  [GCA_921999005.2](https://genome-browser.s3.amazonaws.com/hubs/GCA/921/999/005/GCA_921999005.2/GCA_921999005.2.fa.gz)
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
