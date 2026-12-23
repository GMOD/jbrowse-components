# shellcheck shell=bash
# The commands of tutorials/new_genome.md, on the files the page downloads. One
# check runs them in order, since each adds to the folder the last wrote

LOCUS=chr2:24230225-24232791

check_browser() {
  npm_tools @jbrowse/cli@next
  run_fence 'wget -c'
  run_fence 'jbrowse create jbrowse2'
  run_fence 'jbrowse add-assembly'
  run_fence '--trackId genes '
  stop_npx_serve
  run_fence 'npx --yes serve'
  grep -q '<html' served.html
  run_fence '--trackId rnaseq'

  run_fence "printf '#genoName"
  run_fence '--trackId repeats '
  run_fence '--trackId genes_density'
  run_fence '--trackId ltr_density'
  # genes on the chromosome's arm outnumber those beside its centromere, and LTR
  # retrotransposons do the reverse
  bigWigToBedGraph -chrom=chr2 genes.sorted.gff3.density.bw genes.bg
  bigWigToBedGraph -chrom=chr2 ltr.bed.density.bw ltr.bg
  arm_over_middle genes.bg
  if arm_over_middle ltr.bg; then return 1; fi

  # Arabidopsis chromosome 1 holds NdhO and ARR15, and lifts in a quarter the time
  gzip -dc TAIR10.genes.gff.gz | awk -F'\t' '/^#/ || $1 == "Chr1"' >chr1.gff
  gzip -c chr1.gff >TAIR10.genes.gff.gz
  run_fence 'liftoff -g'
  run_fence 'bedtools intersect'
  grep -qx "$LOCUS 2" check.txt

  run_fence 'jbrowse text-index'
  grep -qi '^arr15 ' jbrowse2/trix/cardamine_amara.ix
  awk '/^```json$/ { on = 1; next } /^```/ { on = 0 } on' \
    "$REPO/website/docs/tutorials/new_genome.md" >session.json
  run_fence 'jbrowse set-default-session'
  jbrowse validate jbrowse2/config.json
  rm -rf ./*.gz ./*.mmi ./*_db ./*.gff3 intermediate_files jbrowse2
}

# counts at 22-27 Mb of chr2 add up to more than those at 9-14 Mb
arm_over_middle() {
  awk '$2 >= 22e6 && $2 < 27e6 { arm += $4 * ($3 - $2) }
    $2 >= 9e6 && $2 < 14e6 { middle += $4 * ($3 - $2) }
    END { print arm, middle; exit !(arm > middle) }' "$1"
}

# the two genes at LOCUS, from the reads of rnaseq.bam that lie around them
check_hisat2() {
  local demo=https://jbrowse.org/demos/new_genome region=chr2:24200000-24260000
  samtools faidx "$demo/genome.fa.gz" $region | sed '1s/.*/>chr2/' >genome.fa
  samtools view -u "$demo/rnaseq.bam" $region | samtools collate -Ou - |
    samtools fastq -1 reads_1.fastq -2 reads_2.fastq -0 /dev/null -s /dev/null
  run_fence 'hisat2-build'
  samtools index rnaseq.bam
  # spliced reads on both genes, 24,200,000 less than on the genome
  [ "$(samtools view rnaseq.bam chr2:30225-31033 | awk '$6 ~ /N/' | wc -l)" -gt 500 ]
  [ "$(samtools view rnaseq.bam chr2:31826-32791 | awk '$6 ~ /N/' | wc -l)" -gt 200 ]
  # and none across the intron that joins them in the published model
  [ "$(samtools depth -a -r chr2:31300-31450 rnaseq.bam | awk '$3 > 0' | wc -l)" = 0 ]
}
