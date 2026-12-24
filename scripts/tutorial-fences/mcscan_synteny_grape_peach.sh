# shellcheck shell=bash
# The commands of tutorials/mcscan_synteny_grape_peach.md, on the start of grape
# chr11 and the stretches of peach and cacao it pairs with. Each keeps its own
# coordinates and gene names, so the outputs compare with the demo's

GRAPE=https://jbrowse.org/demos/grape_peach_cacao

# `stretch <name> <chrom> <start> <end>` cuts the downloaded name.fa to the
# stretch, with N before it, and name.ncbi.gff to the genes inside. The organelle
# rows stay in for the page's awk to drop, since gffread fails on some of them
stretch() {
  samtools faidx "$1.fa"
  {
    echo ">$2"
    {
      head -c "$(($3 - 1))" /dev/zero | tr '\0' N
      samtools faidx "$1.fa" "$2:$3-$4" | tail -n +2 | tr -d '\n'
    } | fold -w 60
    echo
  } >"$1.cut.fa"
  # a gene past either end leaves with its transcripts, whose rows follow it
  awk -F'\t' -v c="$2" -v s="$3" -v e="$4" '
    /^##gff-version/ { print }
    $3 == "region" && /genome=(chloroplast|mitochondrion)/ { organelle[$1] }
    $1 in organelle { print; next }
    $1 != c || $3 == "region" { next }
    $9 !~ /Parent=/ { on = $4 >= s && $5 <= e }
    on && ($7 == "+" || $7 == "-")' "$1.ncbi.gff" >"$1.cut.gff"
  rm "$1.fa.fai"
  mv "$1.cut.fa" "$1.fa"
  mv "$1.cut.gff" "$1.ncbi.gff"
}

check_mcscan() {
  run_fence 'datasets download genome accession'
  stretch grape NC_081815.1 1 6000000
  stretch peach NC_034015.1 18000000 22300000
  stretch cacao NC_030858.1 3200000 7700000
  local sp
  for sp in grape peach cacao; do
    curl -fsS "$GRAPE/$sp.bed.gz" | zcat >"published.$sp.bed"
  done
  curl -fsS "$GRAPE/grape.peach.anchors.gz" | zcat >published.anchors
  curl -fsS "$GRAPE/grape.peach.anchors.simple.gz" | zcat >published.simple
  curl -fsS "$GRAPE/grape.blocks.gz" | zcat | cut -f1-3 >published.blocks

  run_fence 'for sp in grape peach cacao'
  # the chloroplast went in and did not come out
  [ "$(grep -c 'genome=chloroplast' peach.ncbi.gff)" = 1 ]
  [ "$(grep -c 'genome=chloroplast' peach.gff3)" = 0 ]
  # the published gene places, in the stretch
  for sp in grape peach cacao; do
    awk -F'\t' 'NR == FNR { mine[$4] = 1; next } $4 in mine' "$sp.bed" "published.$sp.bed" | cmp - "$sp.bed"
    [ "$(wc -l <"$sp.bed")" -gt 450 ]
    # and a coding sequence for every gene
    [ "$(grep -c '^>' "$sp.cds")" -ge "$(wc -l <"$sp.bed")" ]
    awk 'NR == FNR { cds[$1] = 1; next } !(">" $4 in cds) { exit 1 }' "$sp.cds" "$sp.bed"
  done

  run_fence 'jcvi.compara.synteny screen'
  zcat grape.peach.anchors.gz | cmp - grape.peach.anchors
  zcat grape.peach.anchors.simple.gz | cmp - grape.peach.anchors.simple
  # nearly the published gene pairs, since a gene's best match can lie outside
  # the stretch
  pairs() {
    awk 'FILENAME ~ /bed$/ { mine[$4] = 1; next } $1 in mine && $2 in mine { print $1, $2 }' \
      grape.bed peach.bed "$1" | sort -u
  }
  pairs grape.peach.anchors >mine
  pairs published.anchors >published
  [ "$(wc -l <published)" -gt 400 ]
  mostly_same mine published 95
  # so are the ends, size and strand of the two blocks that lie inside it whole
  comm -12 <(sort grape.peach.anchors.simple) <(sort published.simple) | tee blocks
  [ "$(wc -l <blocks)" -ge 2 ]

  run_fence 'jcvi.formats.base join'
  zcat grape.blocks.gz | cmp - grape.blocks
  # a row for every grape gene, and nearly every ortholog is the published one
  cut -f1 grape.blocks | cmp - <(cut -f4 grape.bed)
  awk -F'\t' 'FILENAME ~ /bed$/ { mine[$4] = 1; next }
    FILENAME == "published.blocks" { peach[$1] = $2; cacao[$1] = $3; next }
    { if (peach[$1] in mine) { n++; same += $2 == peach[$1] }
      if (cacao[$1] in mine) { m++; alike += $3 == cacao[$1] } }
    END { print same, "of", n, "peach,", alike, "of", m, "cacao"
      exit !(n > 400 && m > 400 && same > 0.95 * n && alike > 0.95 * m) }' \
    peach.bed cacao.bed published.blocks grape.blocks
}
