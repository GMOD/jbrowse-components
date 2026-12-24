---
title: Look up a gene on genomes.jbrowse.org
sidebar_label: genomes.jbrowse.org (basic usage)
description:
  Open a hosted genome, find a gene, add conservation and regulation tracks from
  its catalog, filter a variant track, and put your own file beside them
guide_category: Tutorials
tutorial_category: Getting started
---

A genome browser lays a genome out as a horizontal line and stacks what is known
about it underneath, such as genes, conservation, regulation and variants.
genomes.jbrowse.org has one ready to open for the human genome and for tens of
thousands of other genome assemblies, each with a catalog of tracks. We look up
the human tumor suppressor gene _TP53_, see where it is switched on, and add a
file of our own.

<Figure src="/img/genomes_basics/promoter_regulation.png" caption="TP53 on hg38 with regulation tracks from the catalog. H3K4me3 and H3K27ac, marks of an active promoter, peak at the gene's start in every cell line." />

## Open a genome

Type a species, a common name, an assembly name or an accession into the search
box at the top of [genomes.jbrowse.org](https://genomes.jbrowse.org). For this
page, open **hg38**.

<Figure src="/img/genomes_basics/site_search.png" caption="The site's search box, with UCSC's genomes and NCBI accessions in one list." />

## Search for TP53

The browser opens on one track, **NCBI RefSeq - RefSeq All**, with the catalog
of the others down the right side. Type `TP53` into the location box at the top
and press Enter. The box also takes a range such as `chr17:7,668,400-7,687,550`.

<Figure src="/img/genomes_basics/search_tp53.png" caption="TP53 typed into the location box, then part of the gene, with the two controls that trim its transcripts." />

_TP53_ has more transcripts than fit in the track. Click the `Isoforms trimmed`
chip and choose **Representative transcript** to draw one per gene, or **+N
more** beside the gene's name to see them all.

## Add a conservation track

Every checkbox in the track selector is a track. Type `phyloP` into **Filter
tracks** and tick **Basewise Conservation (phyloP) - 100-way vertebrate
alignment**.

<Video src="/media/genomes_basics/find_a_track.mp4" caption="The track catalog narrowed by typing phyloP into Filter tracks, and the conservation track it adds." />

phyloP compares each base across a hundred vertebrates. Blue above the line is a
base that changes more slowly than expected, usually because a change does harm,
and red below it is one that changes faster. The blue stands over the coding
exons.

## Turn on regulation tracks at the promoter

Clear the filter and tick these five, which are under **Regulation** and
**Expression**:

- **CpG Islands**
- **ENCODE cCREs - ENCODE4 cCREs**
- **Layered H3K4Me3 (hg19)** and **Layered H3K27Ac (hg19)**, which are on hg38
  coordinates in spite of their names
- **EPDnew Promoters - EPDnew v6**

The two layered tracks have a row for each of seven cell lines. The figure at
the top of the page shows all five. _TP53_ reads right to left, so its start is
at the right, where it meets the neighboring gene _WRAP53_.

## Filter gnomAD to loss-of-function variants

**gnomAD v4.1.1 - Exomes**, under Variation and Repeats, holds far more variants
than fit in the track. A filter keeps the ones that match an expression:

- Choose **Filter by → Edit filters...** in the track menu. **Insert field…**
  lists the columns the file has.
- Type `feature.annot == 'pLoF'` to keep the variants predicted to break the
  gene.
- Add `feature.AF >= 0.00001` on a second line to drop the rarest. A variant has
  to pass every line. Loss of function in _TP53_ is so rare that a cutoff of
  0.001 leaves an empty track.

<Figure src="/img/genomes_basics/gnomad_filter_menu.png" caption="Filter by → Edit filters... in the gnomAD track's menu, and the dialog it opens." />

<Video src="/media/genomes_basics/gnomad_filter.mp4" caption="gnomAD Exomes over TP53, filtered to one consequence class." />

The same steps work on other variant and gene tracks. On **ClinVar Variants -
ClinVar SNVs**, `feature.clinSign == 'Pathogenic'` keeps the records with
exactly that classification, so "Likely pathogenic" ones are dropped.

## Put your own file beside the hosted tracks

Choose **Add track...** in the track selector's ☰ menu and give it a file from
your computer or a web address, such as a BAM, VCF, BED, GFF3 or bigWig aligned
to hg38. Your track draws under the hosted ones, and the same menus filter and
color it.

A BAM or a compressed VCF needs its index file too: the
[web quickstart](/docs/quickstart_web#adding-tracks) lists the index for each
format. [JBrowse Desktop](/docs/quickstart_desktop) does the same with files on
your disk and saves the session.

## Look up the gene in another species

Type `axolotl` into the site's search box, open `GCF_040938575.1`, and type
`TP53` into its location box.

<Figure src="/img/genomes_basics/genark_axolotl.png" caption="Axolotl TP53, found by its symbol." />

Most species have a smaller catalog than human. Where an assembly is listed
twice, pick the `GCF_` accession: it has NCBI's RefSeq genes, which the `GCA_`
one lacks.

To use a track's data outside JBrowse, choose **About track** in its menu, which
shows the file's address.

## See also

- [](/docs/tutorials/genomes_synteny)
- [](/docs/tutorials/genomes_proteins)
- [](/docs/user_guides/basic_usage)
- [](/docs/user_guides/gene_track)
- [](/docs/user_guides/hub_url)
- [](/docs/agents_hosted_data)

## External links

- [UCSC hg38 conservation downloads](https://hgdownload.soe.ucsc.edu/goldenPath/hg38/phyloP100way/)

## Citations

- Pollard et al. (2010).
  [Detection of nonneutral substitution rates on mammalian phylogenies](https://pmc.ncbi.nlm.nih.gov/articles/PMC2798823/),
  the phyloP method
