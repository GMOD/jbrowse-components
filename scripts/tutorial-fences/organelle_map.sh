# shellcheck shell=bash
# The commands of tutorials/organelle_map.md, on the genome they fetch

check_mito() {
  npm_tools @jbrowse/cli@next
  # shellcheck source=/dev/null
  source "$(fence 'ACC=NC_012920.1')"
  export ACC
  # NCBI can answer an error with status 200
  for try in 1 2 3 4; do
    run_fence 'curl -o genome.fa'
    run_fence 'curl -o genes.gff3'
    if grep -c '^>' genome.fa && grep -c '^##gff-version 3' genes.gff3; then break; fi
    sleep $((try * 10))
  done
  run_fence 'grep -e'
  run_fence 'samtools faidx genome.fa'
  [ "$(cut -f1,2 genome.fa.fai)" = $'NC_012920.1\t16569' ]
  run_fence 'jbrowse sort-gff genes.gff3'
  run_fence 'tabix -p gff genes.gff.gz'
  # the pragma the page keeps, and the record JBrowse cuts the D-loop at the
  # origin by
  zcat genes.gff.gz | sed -n 1p | grep '^##gff-version 3'
  tabix genes.gff.gz NC_012920.1 >rows
  grep -c 'Is_circular=true' rows
  # the genome's 13 proteins, 22 tRNAs and 2 rRNAs, ND6 the one protein whose
  # gene is on the reverse strand
  [ "$(cut -f3 rows | grep -cx CDS)" = 13 ]
  [ "$(cut -f3 rows | grep -cx tRNA)" = 22 ]
  [ "$(cut -f3 rows | grep -cx rRNA)" = 2 ]
  [ "$(awk -F'\t' '$3 == "CDS" && $7 == "-"' rows | grep -oP '[;\t]gene=\K[^;]+')" = ND6 ]
}
