# shellcheck shell=bash
# The commands of tutorials/hepatitis_b.md, on the genome they fetch

check_hbv() {
  npm_tools @jbrowse/cli@next
  # NCBI can answer an error with status 200
  for try in 1 2 3 4; do
    run_fence 'curl -o hbv.gb'
    if grep -c '^LOCUS' hbv.gb && grep -c '^ORIGIN' hbv.gb; then break; fi
    sleep $((try * 10))
  done
  run_fence "grep '^     CDS'"
  # seven proteins, three of them across the origin
  [ "$(grep -c '^     CDS  ' hbv.gb)" = 7 ]
  [ "$(grep -c '^     CDS  .*3182,1\.\.' hbv.gb)" = 3 ]
  # the pregenomic RNA, longer than the genome
  grep -q '^     mRNA  *join(1820\.\.3182,1\.\.1932)' hbv.gb

  # the page's assembly and track, from the one file
  jbrowse add-assembly hbv.gb --name hbv --load inPlace
  jbrowse add-track hbv.gb --trackId hbv_genes --assemblyNames hbv --load inPlace
  grep -q GenbankSequenceAdapter config.json
  grep -q GenbankAdapter config.json
}
