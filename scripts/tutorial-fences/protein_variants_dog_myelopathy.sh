# shellcheck shell=bash
# The commands of tutorials/protein_variants_dog_myelopathy.md, on the callset and
# table they read, against the copies the page's track loads

DOG10K=https://jbrowse.org/demos/dog10k_sod1

check_slice() {
  run_fence 'bcftools annotate -r chr31:27118000-27128000'
  [ -s dog10k_sod1.vcf.gz.tbi ]
  run_fence 'curl -o sample-table.txt'
  run_fence 'printf'
  # the same animals, in the same order of categories; breeds within one sort by
  # the reader's locale
  curl -fsS "$DOG10K/dog10k_samples.tsv" -o published.tsv
  cmp <(sort published.tsv) <(sort samples.tsv)
  cmp <(cut -f2 published.tsv) <(cut -f2 samples.tsv)
  records() { zcat | grep -v '^##'; }
  curl -fsS "$DOG10K/dog10k_sod1.vcf.gz" | records | cmp - <(records <dog10k_sod1.vcf.gz)
  # codon 40: 198 of the 1,920 dogs have the change, and no wolf or coyote
  bcftools query -r chr31:27123057-27123059 -f '[%SAMPLE\t%GT\n]' dog10k_sod1.vcf.gz |
    awk -F'\t' 'NR == FNR { wild[$1] = $2 == "Wolf" || $2 == "Coyote"; next }
      { n[wild[$1]]++; if ($2 ~ /1/) has[wild[$1]]++ }
      END { print has[0], n[0], has[1] + 0; exit !(has[0] == 198 && n[0] == 1920 && !has[1]) }' samples.tsv -
}
