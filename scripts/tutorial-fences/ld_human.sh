# shellcheck shell=bash
# The commands of tutorials/ld_human.md, on 200 kb around LCT cut from the
# release and on the mosquitoes' whole arm, against the tables its figures draw

POPGEN=https://jbrowse.org/demos/popgen

check_lct() {
  run_fence 'one sample ID per line'
  bcftools query -l "$POPGEN/lct_1kg38_chr2_pooled_wide.vcf.gz" | sort | cmp - unrelated.samples
  [ "$(wc -l <panel.samples)" = 503 ]
  run_fence '-r fetches the 3.4 Mb region' 's/-r chr2:133800000-137200000/-r chr2:135700000-135900000/'
  [ -s panel.vcf.gz.csi ]
  bcftools view -H -r chr2:135700000-135900000 "$POPGEN/lct_1kg38_chr2_pooled_wide.vcf.gz" |
    cmp - <(bcftools view -H pooled.vcf.gz)
  bcftools query -l panel.vcf.gz | cmp - panel.samples

  local cohort
  for cohort in eur:panel pooled:pooled; do
    run_fence 'bcftools view -m2 -M2 -v snps panel.vcf.gz' "s/panel\./${cohort#*:}./g"
    run_fence '0.35 is a high MAF floor' "s/panel\./${cohort#*:}./g; s/chr2_eur/chr2_${cohort%:*}/g"
    table=lct_1kg38_chr2_${cohort%:*}.ld.gz
    # the published pairs whose variants are both in the region
    mkdir -p published
    (cd published && tabix -h "$POPGEN/$table" chr2:135700000-135900000) |
      awk -F'\t' '/^#/ || $5 <= 135900000' >published.ld
    [ "$(wc -l <published.ld)" -gt 1000 ]
    zcat "$table" | cmp - published.ld
    tabix "$table" chr2:135800000-135850000 | grep -c .
  done
}

check_haplotypes() {
  # the hosted pooled slice is the page's pooled.vcf.gz, here for LCT and MCM6
  bcftools view -r chr2:135787850-135876467 -Oz -o pooled.vcf.gz \
    "$POPGEN/lct_1kg38_chr2_pooled_wide.vcf.gz"
  bcftools query -l "$POPGEN/lct_1kg38_chr2_6pop.vcf.gz" >sub.samples
  # a name the slice lacks is what --force-samples is for
  echo NA00000 >>sub.samples
  run_fence 'bcftools view -S sub.samples'
  # 25 people of each of six populations, two rows each in the figure
  [ "$(bcftools query -l lct_1kg38_chr2_6pop.vcf.gz | wc -l)" = 150 ]
  bcftools view -H -r chr2:135787850-135876467 "$POPGEN/lct_1kg38_chr2_6pop.vcf.gz" |
    cmp - <(bcftools view -H lct_1kg38_chr2_6pop.vcf.gz)
}

check_mosquitoes() {
  npm_tools @jbrowse/cli@next
  run_fence '3 MB; the build script made it'
  run_fence 'the display uploads n(n-1)/2 cells'
  # one variant to 50 kb at most
  awk -F_ 'NR > 1 && $2 - at < 50000 { bad = 1 } { at = $2 } END { exit bad || NR < 500 }' grid.snplist
  zcat ag1000g_2L_CMgam.vcor.gz >mine
  curl -fsS "$POPGEN/ag1000g_2L_CMgam.vcor.gz" | zcat | cmp - mine
  [ -s ag1000g_2L_CMgam.vcor.gz.csi ]
  # LD over 5 Mb and more is higher inside the inversion than on the rest of 2L
  awk 'NR > 1 && $5 - $2 > 5e6 {
      if ($2 > 20524058 && $5 < 42165532) { i += $7; n++ } else if ($5 < 20524058) { o += $7; m++ } }
    END { print i / n, o / m; exit !(i / n > 4 * o / m) }' mine
}

# The reader's own VCF, here the LCT slice, through the fileset step and the grid
check_own_vcf() {
  bcftools view -m2 -M2 -v snps -r chr2:135700000-135900000 \
    "$POPGEN/lct_1kg38_chr2_pooled_wide.vcf.gz" | bcftools norm -d both |
    bcftools annotate -x ID -Oz -o calls.snvs.vcf.gz
  run_fence 'names each variant <chromosome>_<position>'
  plink2 --bfile common --allow-extra-chr --maf 0.2 --write-snplist --out sel
  awk -F_ -v g=50000 '{ p = $NF + 0; if (p >= nxt) { print; nxt = p + g } }' sel.snplist >grid.snplist
  [ "$(wc -l <grid.snplist)" = 4 ]
  # the page's own awk, on a chromosome name that holds a _
  sed 's/^[^_]*_/NC_004354.4_/' sel.snplist >sel.nc && mv sel.nc sel.snplist
  sed -n "/^awk -F'_'/,/grid.snplist$/p" "$(fence 'grid.snplist')" >grid.sh
  [ "$(wc -l <grid.sh)" = 2 ]
  bash grid.sh
  [ "$(wc -l <grid.snplist)" = 4 ]
}
