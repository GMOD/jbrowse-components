# shellcheck shell=bash
# The commands of tutorials/pangenome_arabidopsis_genes.md, on the three
# annotations they name, against the demo's table of all 27

PANGENES=https://jbrowse.org/demos/arabidopsis_pangenes

check_pangenes() {
  for id in 6909 6966 10024; do
    curl -fsSO --retry 3 "https://1001genomes.org/data/1001Gp/27genomes/releases/current/annotations/genes_v05_$id.gff.gz"
  done
  run_fence 'orthologs2jbrowse pangenes'
  run_fence 'gzip -f pangenes.blocks'
  run_fence 'for f in *.pangenes.gff3'
  [ "$(tr -s '\t\n ,' ' ' <columns.txt)" = 'Col-0.6909 Sq-1 Tnz-1 ' ]
  # each accession's genes are where the demo has them
  for name in Col-0.6909 Sq-1 Tnz-1; do
    curl -fsS "$PANGENES/$name.bed.gz" | zcat | cmp - <(zcat "$name.bed.gz")
    [ -s "$name.pangenes.gff3.gz.tbi" ]
  done
  # and each gene is present in, or absent from, the same accessions
  states() {
    zcat | awk -F'\t' '
      NR == 1 && /^#/ { for (i = 1; i <= NF; i++) at[$i] = i; next }
      $at["sample"] ~ /^(Col-0.6909|Sq-1|Tnz-1)$/ { print $4, $at["sample"], $at["state"] }' | sort
  }
  states <pangenes.pav.bed.gz >mine
  curl -fsS "$PANGENES/pangenes.pav.bed.gz" | states >published
  wc -l mine published
  [ "$(grep -c ' absent$' mine)" -gt 500 ]
  [ "$(comm -23 mine published | wc -l)" = 0 ]
}
