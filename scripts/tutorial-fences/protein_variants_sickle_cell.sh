# shellcheck shell=bash
# The commands of tutorials/protein_variants_sickle_cell.md, on the callsets they
# read, against the copies the page's tracks load

check_slice() {
  run_fence 'tabix -p vcf 1kGP_3202'
  [ -s 1kGP_3202.chr11_HBB.vcf.gz.tbi ]
  records() { zcat | grep -v '^##'; }
  curl -fsS https://jbrowse.org/demos/hbb_1000g/1kGP_3202.chr11_HBB.vcf.gz | records |
    cmp - <(records <1kGP_3202.chr11_HBB.vcf.gz)
  # the sickle variant, which nearly everyone with the allele has one copy of
  bcftools query -r chr11:5227002 -i 'REF="T" && ALT="A"' -f '[%GT\n]' 1kGP_3202.chr11_HBB.vcf.gz |
    awk '{ n[gsub(/1/, "")]++; people++ }
      END { print people, n[1] + 0, n[2] + 0; exit !(people == 3202 && n[1] > 100 && n[2] < n[1] / 10) }'
}

DOG10K=https://jbrowse.org/demos/dog10k_sod1

check_dog_slice() {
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
