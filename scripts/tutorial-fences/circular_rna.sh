# shellcheck shell=bash
# The commands of tutorials/circular_rna.md, on the page's RNase R reads

HG38=https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz
REFSEQ=https://jbrowse.org/genomes/GRCh38/ncbi_refseq/GCA_000001405.15_GRCh38_full_analysis_set.refseq_annotation.sorted.gff.gz

check_star_chimeric() {
  tools star
  padded "$HG38" chr7 100010000 100050000 >genome.fa
  # the stretch's RefSeq exons, as the GTF STAR reads
  tabix "$REFSEQ" chr7:100010000-100050000 |
    awk -F'\t' -v OFS='\t' '$3 == "exon" && $4 >= 100010000 && $5 <= 100050000 {
      match($9, /Parent=[^;]*/)
      t = substr($9, RSTART + 7, RLENGTH - 7)
      $9 = "gene_id \"" t "\"; transcript_id \"" t "\";"
      print }' >genes.gtf
  run_fence '--runMode genomeGenerate'
  samtools view -u https://jbrowse.org/demos/circrna/SRR1636985.slice.bam \
    chr7:100010000-100050000 | samtools collate -u -O - |
    samtools fastq -1 r1.fq.gz -2 r2.fq.gz -0 /dev/null -s /dev/null -
  run_fence '--chimOutType WithinBAM SoftClip Junctions'
  [ -s Aligned.sortedByCoord.out.bam.bai ]
  [ "$(samtools view Aligned.sortedByCoord.out.bam | grep -c 'SA:Z:')" -gt 0 ]
  run_fence 'n[k] >= 2'
  # ZKSCAN1's circle, as the page's figures draw it
  tabix backsplice.bed.gz chr7:100023419-100024307 | tee circle
  awk '$2 == 100023418 && $3 == 100024307 { ok = $5 >= 15 } END { exit !ok }' circle
}
