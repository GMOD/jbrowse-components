# shellcheck shell=bash
# The commands of tutorials/methylation.md, on the page's own HG002 reads. The
# SNRPN promoter is imprinted: methylated on one haplotype only

READS=https://jbrowse.org/demos/methylation/HG002_SNRPN_5mC_haplotagged.bam
HG38=https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz
SLICE=chr15:24900000-25000000
IMPRINTED='chr15 24954857 24956829'

slice_reads() {
  samtools view -b -o sample.bam "$READS" "$SLICE"
  samtools index sample.bam
  padded "$HG38" chr15 1 101991189 >reference.fa
  samtools faidx reference.fa
}

# The mean percent methylated a bedMethyl file gives an interval
percent() {
  awk -v c="$2" -v s="$3" -v e="$4" '$1 == c && $2 >= s && $3 <= e { t += $11; n++ }
    END { if (!n) exit 1; printf "%d\n", t / n }' "$1"
}

check_modkit() {
  tools ont-modkit
  slice_reads
  run_fence 'bgzip output.bedmethyl'
  zcat output.bedmethyl.gz >all.bed
  # one row per CpG, strands summed
  [ "$(cut -f1-3 all.bed | sort | uniq -d | wc -l)" = 0 ]
  # shellcheck disable=SC2086
  both=$(percent all.bed $IMPRINTED)

  run_fence '--modified-bases C --phased'
  # shellcheck disable=SC2086
  hp1=$(percent hp_bedmethyl/hp1.bedmethyl $IMPRINTED)
  # shellcheck disable=SC2086
  hp2=$(percent hp_bedmethyl/hp2.bedmethyl $IMPRINTED)
  [ -s hp_bedmethyl/combined.bedmethyl ]
  echo "imprinted region: both $both, hp1 $hp1, hp2 $hp2"
  awk -v a="$hp1" -v b="$hp2" -v m="$both" \
    'BEGIN { d = a > b ? a - b : b - a; exit !(d > 50 && m > 25 && m < 75) }'

  # the two haplotypes stand in for two samples
  bgzip -c hp_bedmethyl/hp1.bedmethyl >normal.bedmethyl.gz
  bgzip -c hp_bedmethyl/hp2.bedmethyl >tumor.bedmethyl.gz
  tabix -p bed normal.bedmethyl.gz
  tabix -p bed tumor.bedmethyl.gz
  {
    printf 'chr15\t24910000\t24912000\tflank1\n'
    printf '%s\timprinted\n' "${IMPRINTED// /$'\t'}"
    printf 'chr15\t24980000\t24982000\tflank2\n'
  } >regions.bed
  run_fence 'modkit dmr pair'
  run_fence 'sort -k5,5gr dmr.bed'
  [ "$(head -1 printed | cut -f2)" = 24954857 ]
}

check_haplotag() {
  slice_reads
  # reads with no HP tag, in a read group naming the sample, and SNPs called and
  # phased from them
  samtools view -u -x HP -x PS sample.bam |
    samtools addreplacerg -r ID:HG002 -r SM:HG002 -o reads.bam -
  samtools index reads.bam
  bcftools mpileup -X ont -d 200 -f reference.fa -r "$SLICE" reads.bam |
    bcftools call -mv -V indels | bcftools view -i 'QUAL > 50 && GT = "het"' -Oz -o called.vcf.gz
  tabix -p vcf called.vcf.gz
  whatshap phase --reference reference.fa -o phased.vcf.gz called.vcf.gz reads.bam
  tabix -p vcf phased.vcf.gz
  run_fence 'whatshap haplotag'
  # the same two groups of reads the published HP tags give, whichever is 1
  for bam in sample haplotagged; do
    samtools view -d HP "$bam.bam" |
      awk -v OFS='\t' '{ match($0, /HP:i:[12]/); print $1, substr($0, RSTART + 5, 1) }' |
      sort -u >"$bam.hp"
  done
  join sample.hp haplotagged.hp |
    awk '{ n++; if ($2 == $3) same++ } END { print same + 0 " of " n + 0 " reads agree"
      exit !(n > 50 && (same > 0.9 * n || same < 0.1 * n)) }'
}
