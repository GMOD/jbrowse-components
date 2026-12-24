# shellcheck shell=bash
# The commands of tutorials/pangenome_arabidopsis.md, on the stretches around
# RPS5 that they download. The last one's output is on the page

check_list() {
  run_fence 'gene_rows/arabidopsis/rps5.fa.gz'
  run_fence 'python3 assembly_gene_rows.py --list'
}
