# shellcheck shell=bash
# The commands of tutorials/hic_structural_variants.md. The tables they print are
# on the page, from the two .hic files the script reads by default

check_pairs() {
  # npm's own lines are not in the page's output
  export npm_config_loglevel=silent
  run_fence 'npm install @gmod/hic'
}

check_bcr_abl1() {
  npm install @gmod/hic generic-filehandle2
  cp "$REPO/scripts/rank_hic_translocations.mjs" .
  run_fence '--pair chr9,chr22'
  # balanced, the page says, ABL1 with BCR is no longer at the top
  node rank_hic_translocations.mjs --norm INTER_SCALE --res 250000 --pair chr9,chr22 >balanced
  sed -n 3p balanced | tee top
  [ "$(grep -c '^chr9:[0-9]' top)" = 1 ]
  [ "$(grep -cE '^chr9:130[0-9]{6} +chr22:23' top)" = 0 ]
}

check_chr3_chr10() {
  npm install @gmod/hic generic-filehandle2
  cp "$REPO/scripts/rank_hic_translocations.mjs" .
  run_fence '--pair chr3,chr10'
}
