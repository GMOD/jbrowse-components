# shellcheck shell=bash
# The commands of tutorials/dog10k_selection.md, on the Dog10K share itself:
# bcftools reads only the IGF1 windows of each callset

DOG10K=https://kiddlabshare.med.umich.edu/dog10K

check_scan() {
  run_fence 'WINDOW=20000'
  local bed=dog10k_size_fst_build/dog10k_size_fst_igf1_20kb.bed.gz
  # two megabases in 20 kb bins, less any with too few sites to score
  [ "$(zcat $bed | awk '$3 - $2 != 20000' | wc -l)" = 0 ]
  [ "$(zcat $bed | wc -l)" -gt 80 ]
  # the highest bin is in the window the page then slices around IGF1
  zcat $bed | sort -k5,5gr | sed -n 1p | tee top
  awk '{ exit !($2 >= 41350000 && $3 <= 41750000) }' top
}

check_slice() {
  # the page's samples TSV, from the panel step of the script that makes it
  curl -fsS "$DOG10K/sample-information/dog10K-alignment-sample-table.2022-02-23-v7.txt" \
    -o samples.txt
  awk "/^PY\$/ { exit } on { print } /<<'PY'\$/ { on = 1 }" \
    "$REPO/scripts/build_dog10k_igf1.sh" >panel.py
  python3 panel.py
  mv igf1.samples expected.samples
  run_fence '> igf1.samples'
  cmp igf1.samples expected.samples

  run_fence 'bcftools view -q 0.05:minor'
  bcftools query -l dog10k_igf1.vcf.gz | sort >in_vcf
  [ "$(comm -23 in_vcf <(sort igf1.samples) | wc -l)" = 0 ]
  [ "$(bcftools view -H -r chr15:41495479-41567874 dog10k_igf1.vcf.gz | wc -l)" -gt 50 ]
  [ "$(bcftools view -H -Q 0.05:minor -e 'MAF >= 0.05' dog10k_igf1.vcf.gz | wc -l)" = 0 ]

  awk -F'\t' '$3 == "Toy/small" { print $1 }' dog10k_igf1_samples.tsv >groupA.samples
  awk -F'\t' '$3 == "Giant" { print $1 }' dog10k_igf1_samples.tsv >groupB.samples
  mv dog10k_igf1.vcf.gz calls.vcf.gz
  run_fence '--fst GROUP method=wc'
  # the lines the page prints
  grep -A3 '^#CHROM.*WC_FST' "$REPO/website/docs/tutorials/dog10k_selection.md" |
    sed '/^```/,$d' >page
  head -"$(wc -l <page)" fst_site.A.B.fst.var | diff page -

  run_fence 'bgzip > fst_site.bed.gz'
  [ "$(zcat fst_site.bed.gz | awk 'NF != 5 || $5 < 0 || $3 != $2 + 1' | wc -l)" = 0 ]
  [ "$(tabix fst_site.bed.gz chr15:41478001-41572000 | wc -l)" -gt 50 ]
}
