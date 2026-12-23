# shellcheck shell=bash
# The command of tutorials/protein_variants_sickle_cell.md, on the callset it reads,
# against the slice the page's track loads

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
