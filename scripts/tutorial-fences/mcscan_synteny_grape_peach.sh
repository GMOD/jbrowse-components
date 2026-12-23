# shellcheck shell=bash
# The commands of tutorials/mcscan_synteny_grape_peach.md, on the start of grape
# chr11 and the stretches of peach and cacao it pairs with. Each keeps its own
# coordinates and gene names, so the outputs compare with the demo's

GRAPE=https://jbrowse.org/demos/grape_peach_cacao

# `species <name> <assembly> <chrom> <start> <end>` writes name.fa, with N before
# the stretch, and name.gff3
species() {
  local acc=${2:0:15}
  twoBitToFa "https://hgdownload.soe.ucsc.edu/hubs/${acc:0:3}/${acc:4:3}/${acc:7:3}/${acc:10:3}/$acc/$acc.2bit:$3:$(($4 - 1))-$5" "$1.stretch"
  { echo ">$3"
    { head -c "$(($4 - 1))" /dev/zero | tr '\0' N
      tail -n +2 "$1.stretch" | tr -d '\n'; } | fold -w 60
    echo; } >"$1.fa"
  # a gene past either end leaves with its transcripts, whose rows follow it
  ncbi "$2" genomic.gff | awk -F'\t' -v c="$3" -v s="$4" -v e="$5" '
    /^##gff-version/ { print }
    $1 != c || $3 == "region" { next }
    $9 !~ /Parent=/ { on = $4 >= s && $5 <= e }
    on && ($7 == "+" || $7 == "-")' >"$1.gff3"
}

check_mcscan() {
  species grape GCF_030704535.1_ASM3070453v1 NC_081815.1 1 6000000 &
  species peach GCF_000346465.2_Prunus_persica_NCBIv2 NC_034015.1 18000000 22300000 &
  species cacao GCF_000208745.1_Criollo_cocoa_genome_V2 NC_030858.1 3200000 7700000 &
  wait
  local sp
  for sp in grape peach cacao; do
    curl -fsS "$GRAPE/$sp.bed.gz" | zcat >"published.$sp.bed"
  done
  curl -fsS "$GRAPE/grape.peach.anchors.gz" | zcat >published.anchors
  curl -fsS "$GRAPE/grape.peach.anchors.simple.gz" | zcat >published.simple
  curl -fsS "$GRAPE/grape.blocks.gz" | zcat | cut -f1-3 >published.blocks

  run_fence 'for sp in grape peach cacao'
  # the published gene places, in the stretch
  for sp in grape peach cacao; do
    awk -F'\t' 'NR == FNR { mine[$4] = 1; next } $4 in mine' "$sp.bed" "published.$sp.bed" | cmp - "$sp.bed"
    [ "$(wc -l <"$sp.bed")" -gt 450 ]
    # and a coding sequence for every gene
    [ "$(grep -c '^>' "$sp.cds")" -ge "$(wc -l <"$sp.bed")" ]
    awk 'NR == FNR { cds[$1] = 1; next } !(">" $4 in cds) { exit 1 }' "$sp.cds" "$sp.bed"
  done

  run_fence 'jcvi.compara.synteny screen'
  # both ways, 19 in 20 gene pairs are the published ones: a gene's best match
  # can lie outside the stretch
  pairs() {
    awk 'FILENAME ~ /bed$/ { mine[$4] = 1; next } $1 in mine && $2 in mine { print $1, $2 }' \
      grape.bed peach.bed "$1" | sort -u
  }
  pairs grape.peach.anchors >mine
  pairs published.anchors >published
  wc -l mine published
  comm -12 mine published | wc -l | tee shared
  [ "$(cat shared)" -gt 400 ]
  [ $(($(cat shared) * 20)) -ge $(($(wc -l <published) * 19)) ]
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
