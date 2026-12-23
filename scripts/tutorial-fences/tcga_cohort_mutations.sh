# shellcheck shell=bash
# The commands of tutorials/tcga_cohort_mutations.md, on the demo's callset and on
# a few of the MAFs it was made from, against the demo's own files

DEMO=https://jbrowse.org/demos/tcga

check_recurrence() {
  run_fence 'python3 mutation_recurrence.py' "s|^curl -fO https://raw.*/\(.*\)|cp $REPO/scripts/\1 .|"
  curl -fsS "$DEMO/tcga_brca_mutation_recurrence_by_subtype.bedGraph.gz" | zcat | cmp - by_subtype.bedGraph
  # the rows the page prints: PIK3CA and TP53
  local row
  for row in '#chrom start end HR+/HER2- HER2+ triple-negative unknown' \
    'chr3 179199065 179234302 41.11 31.95 11.19 31.5' 'chr17 7670683 7676564 20 40.83 81.82 33.07'; do
    [ "$(tr '\t' ' ' <by_subtype.bedGraph | grep -cxF -- "$row")" = 1 ]
  done
}

check_mafs() {
  # five primary tumors, one of them in two aliquots, and a metastasis
  mkdir mafs
  curl -fsS --retry 5 --retry-all-errors -o mafs.tar.gz https://api.gdc.cancer.gov/data -H 'Content-Type: application/json' -d '{"ids": [
    "b867a860-ac5b-470a-b5a3-dcdb865b0975", "a5056a39-67d7-420c-82fc-3a086b6ec75e",
    "c1a21a51-b8b7-453d-932e-2eacbaed8c2d", "59f3c2eb-63b8-4c60-bce2-90a9b1192c19",
    "248ecaee-df6a-4671-bfa3-915724d9a6b8", "1cbdeee4-5a7a-4867-a0e7-69d18754ce26",
    "ae4e23d8-78a4-474f-9ccb-4242fff41438"]}'
  tar xzf mafs.tar.gz -C mafs
  run_fence 'python3 maf_to_vcf.py mafs/' "s|^curl -fO https://raw.*/\(.*\)|cp $REPO/scripts/\1 .|"
  bcftools query -l cohort.vcf.gz | tee tumors
  # the metastasis, 06, is left out, and one of the two aliquots
  [ "$(paste -sd' ' tumors)" = 'TCGA-3C-AAAU-01A TCGA-3C-AALK-01A TCGA-A1-A0SB-01A TCGA-A1-A0SD-01A TCGA-A7-A26J-01A' ]
  curl -fsSO "$DEMO/tcga_brca_mutations.vcf.gz"
  # each tumor's calls, their read counts and consequences, as the demo has them
  calls() {
    bcftools query -S tumors -i 'GT="alt"' \
      -f '[%CHROM\t%POS\t%REF\t%ALT\t%SAMPLE\t%GT\t%AD\t%GENE\t%CSQ\n]' "$1" | sort
  }
  calls cohort.vcf.gz >mine
  calls tcga_brca_mutations.vcf.gz >published
  [ "$(wc -l <mine)" -gt 100 ]
  # an indel among them, whose first base is not in the MAF's allele columns
  awk 'length($3) != length($4) { n++ } END { print n + 0, "indels"; exit !n }' mine
  cmp published mine
  tabix cohort.vcf.gz chr3 | cut -f1 | sort -u | grep -cx chr3
}
