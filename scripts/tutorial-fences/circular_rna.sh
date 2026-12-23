# shellcheck shell=bash
# The commands of tutorials/circular_rna.md, on the page's RNase R reads

HG38=https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz

check_star_chimeric() {
  tools star
  padded "$HG38" chr7 100010000 100050000 >genome.fa
  STAR --runMode genomeGenerate --genomeDir star_index --genomeFastaFiles genome.fa \
    --genomeSAindexNbases 6
  samtools view -u https://jbrowse.org/demos/circrna/SRR1636985.slice.bam \
    chr7:100010000-100050000 | samtools collate -u -O - |
    samtools fastq -1 r1.fq.gz -2 r2.fq.gz -0 /dev/null -s /dev/null -
  run_fence '--chimOutType WithinBAM SoftClip Junctions'
  [ "$(samtools view Aligned.sortedByCoord.out.bam | grep -c 'SA:Z:')" -gt 0 ]
  run_fence 'n[k] >= 2'
  # ZKSCAN1's circle, as the page's figures draw it
  tabix backsplice.bed.gz chr7:100023419-100024307 | tee circle
  awk '$2 == 100023418 && $3 == 100024307 { ok = $5 >= 15 } END { exit !ok }' circle
}
