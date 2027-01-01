---
title: Feature sequence panel
description: Sequence extraction for selected features
guide_category: Sequence tools
search_tags: codon translation cds
---

**Show feature sequence** in the feature details panel displays the sequence
under the selected feature. The panel's ⋮ menu copies or downloads it as FASTA,
and reverse-complements a genomic sequence.

## Gene features

For a gene or transcript, the dropdown at the top of the panel picks what to
show:

- **CDS:** the coding sequences joined, the stop codon included
- **Protein:** the translation of the CDS, in the genetic code a `transl_table`
  attribute on the CDS names, such as `transl_table=2` for vertebrate
  mitochondria. Without one it is the code the
  [assembly config](/docs/config_guides/assemblies#configuring-alternative-genetic-codes-translation-tables)
  gives that sequence, else the standard code (NCBI table 1). `transl_except` is
  applied too.
- **cDNA:** the exon sequences joined
- **Genomic w/ full introns:** the whole gene region
- **Genomic w/ Nbp intron:** the exons plus N intronic bases beside each splice
  site
- **Genomic w/ full introns +/- Nbp up+down stream** and **Genomic w/ Nbp intron
  +/- Nbp up+down stream:** the same two with N bases added upstream and
  downstream

For a type with an N, the ⋮ menu has a **Flanking bases** or **Intron bases**
slider (100bp and 10bp by default), and the type's name follows it.

<Figure caption="The sequence panel for HBB, colored by region: flanks red, UTR blue, CDS yellow, introns white." src="/img/feature_detail_sequence.png" />

**Protein** highlights in amber each residue whose translation a `transl_except`
attribute overrides, or that GENCODE or Ensembl marks as a selenocysteine with a
row of its own. In _SELENOP_, ten in-frame UGA stop codons annotated as
`transl_except=(...,aa:Sec)` translate to selenocysteine (U):

<Figure caption="SELENOP's translation, the transl_except residues highlighted amber." src="/img/feature_detail_protein.png" />

<Figure caption="The sequence type set to Genomic w/ full introns +/- 100bp up+down stream, with the ⋮ menu's Flanking bases slider open." src="/img/upstream_downstream_details.png" />

<Video src="/media/ui/feature_sequence_types.mp4" caption="A transcript's feature sequence with three types taken from the dropdown in turn." />

## Other feature types

For any other feature, the panel shows the sequence under it as one span.
**Genomic +/- Nbp up+down stream** adds flanking bases, and the ⋮ menu's
**Flanking bases** slider sets how many.

## See also

- [](/docs/user_guides/sequence_track)
- [](/docs/user_guides/gene_track)
- [Assembly configuration: alternative genetic codes](/docs/config_guides/assemblies#configuring-alternative-genetic-codes-translation-tables)
