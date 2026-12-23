# shellcheck shell=bash
# The commands of tutorials/dog10k_roh.md, on the chr38 genotypes the page
# downloads, against the runs its figure draws and the counts it gives

check_runs() {
  npm_tools @jbrowse/cli@next
  run_fence 'wget -c https://jbrowse.org/demos/dog10k/roh/dog10k_roh.chr38.vcf.gz '
  run_fence 'bcftools roh -G30'
  run_fence 'roh positions are 1-based'
  run_fence 'jbrowse sort-bed dog10k_roh.chr38.bed'
  [ -s dog10k_roh.chr38.bed.gz.csi ]
  cmp <(zcat dog10k_roh.chr38.bed.gz) <(zcat "$REPO/test_data/dog10k/dog10k_roh.chr38.bed.gz")
  # breed dogs with a run over 1 Mb and over 5 Mb, village dogs and wolves with
  # one over 1 Mb, and the longest run
  awk -F'\t' 'NR == FNR { if (FNR > 1) kind[$2] = $3 == "Village dog" || $3 == "Gray wolf" ? $3 : "Breed"; next }
    /^#/ { next }
    $5 > max[$4] { max[$4] = $5 }
    END {
      for (s in kind) { n[kind[s]]++; if (max[s] > 1e6) mb[kind[s]]++; if (max[s] > 5e6) five[kind[s]]++
        if (max[s] > max[top]) top = s }
      print n["Breed"], mb["Breed"], five["Breed"], mb["Village dog"] + 0, n["Gray wolf"], mb["Gray wolf"]
      printf "%s %.1f\n", top, max[top] / 1e6
    }' dog10k_roh_samples.tsv dog10k_roh.chr38.bed | tee counts
  diff counts - <<'COUNTS'
35 27 9 0 8 5
Collie 3 15.1
COUNTS
  # Collie 3's alt genotypes on either side of the run's end at 20.70 Mb
  for at in 20650000-20700000 20702000-20750000; do
    bcftools query -r "chr38:$at" -s COLL000003 -f '[%GT\n]' dog10k_roh.chr38.vcf.gz |
      awk '/1/ { alt++; if (/0/) het++ } END { print het + 0, alt }'
  done | paste -s | tee edge
  awk '{ exit !($1 < 0.02 * $2 && $3 > 0.3 * $4 && $2 > 100) }' edge
}
