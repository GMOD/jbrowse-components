# shellcheck shell=bash
# The commands of tutorials/ld_human.md, on 200 kb around LCT cut from the
# release and on the mosquitoes' whole arm, against the tables its figures draw

POPGEN=https://jbrowse.org/demos/popgen

# `sample_lists` writes unrelated.samples and panel.samples from the hosted slice
# and the release's table of populations
sample_lists() {
  bcftools query -l "$POPGEN/lct_1kg38_chr2_pooled_wide.vcf.gz" >unrelated.samples
  [ "$(wc -l <unrelated.samples)" = 2504 ]
  curl -fsS https://jbrowse.org/demos/kgp-trio/20130606_g1k_3202_samples_ped_population.txt |
    awk 'NR == FNR { ok[$1] = 1; next } $7 == "EUR" && ($2 in ok) { print $2 }' unrelated.samples - |
    sort >panel.samples
  [ "$(wc -l <panel.samples)" = 503 ]
}

check_lct() {
  sample_lists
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
  # the hosted pooled slice is the page's pooled.vcf.gz, here for one gene
  bcftools view -r chr2:135787850-135876467 -Oz -o pooled.vcf.gz \
    "$POPGEN/lct_1kg38_chr2_pooled_wide.vcf.gz"
  bcftools query -l "$POPGEN/lct_1kg38_chr2_6pop.vcf.gz" >sub.samples
  # a name the slice lacks is what --force-samples is for
  echo NA00000 >>sub.samples
  run_fence 'bcftools view -S sub.samples'
  # 25 people of each of six populations, as many as the figure has rows for
  [ "$(bcftools query -l lct_1kg38_chr2_6pop.vcf.gz | wc -l)" = 150 ]
  bcftools view -H -r chr2:135787850-135876467 "$POPGEN/lct_1kg38_chr2_6pop.vcf.gz" |
    cmp - <(bcftools view -H lct_1kg38_chr2_6pop.vcf.gz)
}

check_mosquitoes() {
  npm_tools @jbrowse/cli@next
  local f
  for f in common.bed common.bim common.fam samples.meta.txt samples.2L.txt; do
    curl -fsSO "https://jbrowse.org/demos/ag1000g/$f"
  done
  awk 'NR == FNR { split($0, m, "\t"); pop[m[1]] = m[3]; next }
    pop[$1] == "CMgam" { print $1 "\t" $1 }' samples.meta.txt samples.2L.txt >keep.CMgam.txt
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
