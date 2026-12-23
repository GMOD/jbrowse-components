# shellcheck shell=bash
# The commands of tutorials/rnaseq.md, on the page's own reads

DEMO=${RNASEQ_DEMO_BASE:-https://jbrowse.org/demos/rnaseq}
HG38=https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz

# read count and strand of the junction that skips ATP5F1C's 37 bp exon
skipping() {
  awk '$2 == 7802854 && $3 == 7807658 { print $5, $6 }' junctions.bed
}

check_regtools() {
  tools regtools
  curl -fsS "$DEMO/ENCFF118PSU.muscle.slice.bam" -o rnaseq.bam
  samtools index rnaseq.bam
  run_fence 'regtools junctions extract'
  skipping | tee skip
  # the count the page's table gives
  [ "$(cat skip)" = '365 +' ]
  run_fence 'bgzip > junctions.bed.gz'
  [ "$(tabix junctions.bed.gz chr10:7805000-7805001 | wc -l)" = 2 ]
}

check_star() {
  tools star
  padded "$HG38" chr10 7785000 7810000 >genome.fa
  STAR --runMode genomeGenerate --genomeDir star_index --genomeFastaFiles genome.fa \
    --genomeSAindexNbases 6
  curl -fsS "$DEMO/ENCFF118PSU.muscle.slice.bam" -o muscle.bam
  samtools collate -u -O muscle.bam |
    samtools fastq -1 R1.fq.gz -2 R2.fq.gz -0 /dev/null -s /dev/null -
  run_fence '--outSAMstrandField intronMotif'
  [ "$(samtools view Aligned.sortedByCoord.out.bam | grep -c 'XS:A:+')" -gt 1000 ]
  run_fence 'SJ.out.tab > junctions.bed'
  skipping | tee skip
  awk '{ ok = $1 > 200 && $2 == "+" } END { exit !ok }' skip
}
