# shellcheck shell=bash
# The commands of tutorials/organelle_map.md, on the genome they fetch

check_mito() {
  npm_tools @jbrowse/cli@next
  # shellcheck source=/dev/null
  source "$(fence 'ACC=NC_012920.1')"
  export ACC
  # NCBI can answer an error with status 200
  for try in 1 2 3 4; do
    run_fence 'curl -o genome.gb'
    if grep -c '^LOCUS' genome.gb && grep -c '^ORIGIN' genome.gb; then break; fi
    sleep $((try * 10))
  done
  run_fence 'grep -e'
  # the genome's 13 proteins, 22 tRNAs and 2 rRNAs, ND6 the one protein whose
  # gene is on the reverse strand
  [ "$(grep -c '^     CDS  ' genome.gb)" = 13 ]
  [ "$(grep -c '^     tRNA  ' genome.gb)" = 22 ]
  [ "$(grep -c '^     rRNA  ' genome.gb)" = 2 ]
  [ "$(grep -A1 '^     CDS  *complement' genome.gb | grep -oP '/gene="\K[^"]+')" = ND6 ]
  # every CDS names the code the page gives the assembly
  [ "$(grep -c '/transl_table=2$' genome.gb)" = 13 ]

  # the page's assembly and track, from the one file
  jbrowse add-assembly genome.gb --name human_mito --load inPlace \
    --config '{"geneticCodes":{"NC_012920.1":2}}'
  jbrowse add-track genome.gb --trackId mito_genes --assemblyNames human_mito --load inPlace
  grep -q GenbankSequenceAdapter config.json
  grep -q GenbankAdapter config.json
}
