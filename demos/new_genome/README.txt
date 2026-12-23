A browser for a newly assembled genome: Cardamine amara, haplotype 1
====================================================================

The session behind website/docs/tutorials/new_genome.md, and the files that
page downloads.

Inputs, made by scripts/build_new_genome_inputs.sh
--------------------------------------------------

  genome.fa.gz     GCA_056512385.1, isolate C087_203, a diploid (2n = 2x = 16).
                   CM152318.1-CM152325.1 are renamed chr1-chr8. The assembly
                   has no organelle genomes.
  genes.gff3.gz    the annotation submitted with it (Sandean et al. 2026,
                   doi:10.1038/s41597-026-08540-1), renamed to match
  rnaseq.bam       ERR17338134, Darwin Tree of Life RNA-seq of another C. amara
                   plant (SAMEA110449532), HISAT2, cut to
                   chr2:23,700,000-24,700,000. Not among the runs the
                   authors' annotation used.
  repeats.out.gz   RepeatMasker with a RepeatModeler library of this genome

Everything else is written by scripts/build_new_genome.sh, which also reads
TAIR10.fa.gz and TAIR10.genes.gff.gz from demos/arabidopsis_pangenome.

ACYSMY_006539 (chr2:24,230,225-24,232,791)
------------------------------------------

One published model over the Arabidopsis genes NdhO (AT1G74880) and ARR15
(AT1G74890). In ERR17338134, 141 to 548 reads cross each of its other nine
introns and none crosses chr2:24,231,034-24,231,825; no read or read pair spans
chr2:24,231,279-24,231,476, which has no coverage. Helixer 0.3.8 (land_plant)
also predicts two genes there.
