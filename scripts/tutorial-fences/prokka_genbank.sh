# shellcheck shell=bash
# The commands of tutorials/prokka_genbank.md, on the assembly they download

check_sakai() {
  tools prokka=1.15.6
  npm_tools @jbrowse/cli@next
  run_fence 'wget -c'
  run_fence 'gzip -dc'
  run_fence 'prokka --outdir annotation'
  # the page's lines, whose last column is the day Prokka ran
  locus=$(fence 'annotation/sakai.gbk')
  diff -b <(sed 's/ [^ ]*$//' "$locus.expected") <(bash "$locus" | sed 's/ [^ ]*$//')
  # every gene, name and position of the demo's file, dates aside
  undated() { grep -v '^LOCUS'; }
  curl -fsS https://jbrowse.org/demos/prokka_sakai/sakai.gbk.gz | zcat | undated >published.gbk
  undated <annotation/sakai.gbk | diff published.gbk - | sed -n 1,20p | tee changed
  [ ! -s changed ]

  cd annotation || exit
  # the page's assembly and track. 5.0.0-rc.2's text-index skips the track in the
  # page's own form, a uri with no adapter
  # (fixed in b139378cde: load the page's track once a release has it)
  jbrowse add-assembly sakai.gbk --name sakai --load inPlace \
    --config '{"circularRefNames":["NC_002695.2","NC_002127.1","NC_002128.1"]}'
  jbrowse add-track sakai.gbk --trackId sakai_prokka --assemblyNames sakai --load inPlace
  run_fence 'jbrowse text-index --tracks sakai_prokka'
  # the two Shiga toxin operons the page searches for, and a locus tag
  [ "$(grep -ohiE '^(stxa_[0-9]|sakai_05419) ' trix/*.ix | tr -d ' ' | sort | paste -sd,)" = sakai_05419,stxa_1,stxa_2 ]
  # stxA_1's protein is the 319 residues the page counts
  [ "$(awk '/gene="stxA_1"/ { on = 1 } on && /translation=/ { t = 1 } t { s = s $0 }
    t && /"$/ { gsub(/.*translation="|[ "]/, "", s); print length(s); exit }' sakai.gbk)" = 319 ]
}
