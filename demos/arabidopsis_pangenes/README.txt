1001 Genomes Plus Arabidopsis pan-genes, indexed for JBrowse 2
===============================================================

The consensus gene annotation of the 27 1001 Genomes Plus Phase 1 accessions
(Igolkina et al., Nature Genetics 57:2289-2301, 2025,
doi:10.1038/s41588-025-02293-0), joined on its gene ids. The authors annotated
each accession and reconciled the gene models on their pan-genome coordinates
by majority vote, so one gene has one id (AT1Gr10000615) in every accession
whose genome holds its locus. Nothing here is aligned: the ids are the join.

Source
------

  https://1001genomes.org/data/1001Gp/27genomes/releases/current/annotations/
    genes_v05_<id>.gff.gz          fetched 2026-12-10
  https://1001genomes.org/data/1001Gp/27genomes/releases/current/assemblies/
    <id>.scaffolds_corrected.v2.1.fasta.gz.fai   for the chrom.sizes only

  85-3 (22001) is annotated on its corrected assembly 22001f, whose
  chromosomes 3 and 5 differ from 22001's, and its GFF3 names them 22001f_Chr1
  and 220011_Chr2 to 220011_Chr5; 85-3.chrom.sizes is 22001f's and
  85-3.aliases.txt maps both prefixes. 10015 is in the annotation release but
  has no assembly in the arabidopsis_pangenome demo; it is named by its id.

Files
-----

  pangenes.blocks.gz         one row per gene id two or more accessions share,
                             a column per accession (blockAssemblies order in
                             config.json), then presence (accessions with the
                             id) and pangene (core in all 27, dispensable in
                             2 to 26; private genes, in one, link nothing)
  <name>.bed.gz              each accession's genes by id
  <name>.pangenes.gff3.gz    each accession's GFF3, gene lines given presence=
                             and pangene=, bgzipped and tabix-indexed
  pangenes.pav.bed.gz        on Col-0.6909's genes, a line per gene per
                             accession: sample, state (present or absent)
  <name>.chrom.sizes         Chr1 to Chr5, from the assembly's .fai
  <name>.aliases.txt         Chr1 to Chr5 against the annotation's names

Counts over the 27 (gene loci, TE genes included, no filtering): 34,819 ids,
26,009 core, 6,627 dispensable, 2,183 private. RPS5 (AT1G12220,
AT1Gr10000615) is in 14 of the 27.

Reproduce
---------

  bash scripts/build_arabidopsis_pangenes.sh   (GMOD/jbrowse-components)
  orthologs2jbrowse pangenes (github.com/cmdcolin/orthologs2jbrowse, branch
  pangenes-presence-absence until it lands)

Terms
-----

  The 1001 Genomes Plus data are released by the 1001 Genomes consortium
  (https://1001genomes.org); cite Igolkina et al. 2025, not this
  redistribution.
