# shellcheck shell=bash
# The commands of tutorials/hg38_vertebrates_synteny.md, on the chains the page
# names, against the indexed alignments the page's tracks load

check_chain() {
  npm_tools @jbrowse/cli@next
  curl -fsS https://genome-browser.s3.amazonaws.com/goldenPath/hg38/liftOver/hg38ToPanTro6.over.chain.gz \
    -o genomeA.genomeB.over.chain.gz
  run_fence 'gzip -dc genomeA.genomeB.over.chain.gz'
  [ -s genomeA_genomeB.pif.gz.csi ]
  # a row for each chain, in the published index at the same places: chimpanzee,
  # which UCSC's file name puts second, first
  places() { grep -P '^[qt]' | cut -f1-9 | LC_ALL=C sort; }
  zcat genomeA_genomeB.pif.gz | places >mine
  [ "$(wc -l <mine)" = $((2 * $(grep -c '^chain' genomeA_genomeB.chain))) ]
  curl -fsS https://jbrowse.org/ucsc/hg38/liftOver/hg38ToPanTro6.over.pif.gz | zcat | places | cmp - mine
  grep -P '^qchr2B\t128755405\t.*\tchr2\t242193529\t' mine | sed -n 1p >chr2
  [ -s chr2 ]
}

check_hal() {
  local ecoli=https://jbrowse.org/demos/ecoli_pangenome
  containers
  { echo '>chr'
    samtools faidx "$ecoli/K12.fa.gz" chr:540001-700000 | tail -n +2; } >genomeA.fa
  { echo '>chr'
    samtools faidx "$ecoli/IAI39.fa.gz" chr:506521-669600 | tail -n +2; } >straight.fa
  # with 20 kb turned around, for a chain on the other strand
  inverted straight.fa 100001 120000 >genomeB.fa
  # a HAL file of the two
  printf '(genomeA:0.02,genomeB:0.02);\n\ngenomeA genomeA.fa\ngenomeB genomeB.fa\n' >seqfile.txt
  cactus() {
    docker run --rm -u "$(id -u):$(id -g)" -w /data -v "$PWD":/data \
      quay.io/comparative-genomics-toolkit/cactus:v4.0.0 "$@"
  }
  cactus cactus ./align seqfile.txt alignment.hal
  # shellcheck disable=SC2317
  cactus-hal2chains() { cactus cactus-hal2chains "$@"; }
  export -f cactus cactus-hal2chains
  run_fence 'cactus-hal2chains ./js'
  [ "$(ls chains-dir)" = genomeB_vs_genomeA.chain.gz ]
  # genomeA is the query, and both strands lie where minimap2 puts them
  zcat chains-dir/genomeB_vs_genomeA.chain.gz >mine.chain
  chain2paf -i mine.chain >mine.paf
  minimap2 -cx asm20 --secondary=no genomeB.fa genomeA.fa >direct.paf
  spans() {
    awk -v OFS='\t' '$11 > 1000 { s = $5; if (!(s in q) || $3 < q[s]) q[s] = $3; if ($4 > Q[s]) Q[s] = $4
        if (!(s in t) || $8 < t[s]) t[s] = $8; if ($9 > T[s]) T[s] = $9 }
      END { print "+", q["+"], Q["+"], t["+"], T["+"]; print "-", q["-"], Q["-"], t["-"], T["-"] }' "$1"
  }
  paste <(spans mine.paf) <(spans direct.paf) | tee both
  awk '{ for (i = 2; i <= 5; i++) { d = $i - $(i + 5); if ($i == "" || d > 300 || d < -300) exit 1 } }' both
  awk '$1 == "-" && $4 > 99000 && $5 < 121000 { ok = 1 } END { exit !ok }' both
}

check_apes() {
  local target query chains=https://cgl.gi.ucsc.edu/data/cactus/t2t-apes/8-t2t-apes-2023v2/chains
  npm_tools @jbrowse/cli@next
  # the demo names an ape by its RefSeq accession and Cactus by its GenBank one
  while read -r target query; do
    curl -fsS "$chains/${target/GCF/GCA}_vs_${query/GCF/GCA}.chain.gz" -o "${target}_vs_$query.chain.gz"
    run_fence 'chain2paf -i pair.chain' "s/genomeA/$target/g; s/genomeB/$query/g"
  done <<'PAIRS'
hg38 GCF_028858775.2
GCF_028858775.2 GCF_029289425.2
PAIRS
  run_fence 'jbrowse make-pif apes.paf' >warning 2>&1
  cat warning
  # the page says it warns of the pairs the file lacks
  grep 'GCF_029289425.2<->hg38' warning
  # MAPT's stretch of 17q in the file the page's track loads
  rows() { tabix "$1" 'thg38#0#chr17:45000000-46500000' | awk -F'\t' '$6 ~ /^GCF_028858775.2#/' | cut -f1-9 | sort; }
  rows apes.pif.gz >mine
  mkdir published
  (cd published && rows https://jbrowse.org/demos/t2t_apes_cactus/apes.pif.gz) | cmp - mine
  # the chimpanzee runs the other way on both sides of MAPT, and with human over it
  awk -F'\t' '$5 == "+" && $3 < 45894000 && $4 > 46028000 && $4 - $3 < 5e6 { over = 1 }
    $5 == "-" && $3 < 44e6 && $4 > 48e6 { around = 1 }
    END { exit !(over && around) }' mine
  tabix apes.pif.gz 'tGCF_028858775.2#0#CM054453.2:20000000-30000000' | grep -c 'GCF_029289425.2#0#'
}
