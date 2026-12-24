# shellcheck shell=bash
# The command of tutorials/variant_interpretation.md, on BRCA2 in ExAC, whose VCF
# VEP annotated on GRCh37, and on calls SnpEff annotated

# `with_stop <key> <vcf.gz>` prints the place of each record that has the term in
# the second field of one of its annotations
with_stop() {
  bcftools query -f "%POS\t%REF\t%ALT\t%INFO/$1\n" "$2" | awk -F'\t' -v OFS='\t' '{
    n = split($4, entry, ","); on = 0
    for (i = 1; i <= n; i++) { split(entry[i], field, "|"); if ("&" field[2] "&" ~ /&stop_gained&/) on = 1 }
    if (on) print $1, $2, $3 }'
}

check_vep() {
  bcftools view -r 13:32889000-32974000 -Oz -o calls.vcf.gz \
    https://storage.googleapis.com/gcp-public-data--gnomad/legacy/exac_browser/ExAC.r1.sites.vep.vcf.gz
  run_fence 'bcftools index -t stops.vcf.gz'
  [ -s stops.vcf.gz.tbi ]
  bcftools query -f '%POS\t%REF\t%ALT\n' stops.vcf.gz >mine
  with_stop CSQ calls.vcf.gz | cmp - mine
  # the page's two: p.Tyr3308Ter, by the G of a record that lists a synonymous T
  # as well, and p.Lys3326Ter
  grep -xP '32972574\tC\tG,T' mine
  grep -xP '32972626\tA\tT' mine
}

check_snpeff() {
  curl -fsS https://jbrowse.org/code/jb2/main/test_data/1000g_snpeff_chr1/ALL.chr1.phase3.155M.snpeff.vcf.gz -o calls.vcf.gz
  run_fence 'bcftools index -t stops.vcf.gz' 's/CSQ/ANN/'
  bcftools query -f '%POS\t%REF\t%ALT\n' stops.vcf.gz | tee mine
  [ -s mine ]
  with_stop ANN calls.vcf.gz | cmp - mine
}
