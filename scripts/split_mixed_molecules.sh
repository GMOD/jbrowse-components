#!/usr/bin/env bash
#
# Write the Minigraph-Cactus inputs of a pangenome: OUT_DIR gets every
# IN_DIR/<sample>.pansn.fa, as a symlink, except that each listed molecule is
# cut by split_mixed_molecule.py wherever it switches reference chromosome, so
# cactus, which assigns each contig to one chromosome, keeps all of it.
#
# Usage:   split_mixed_molecules.sh REF_FA IN_DIR OUT_DIR THREADS SAMPLE:CONTIG...
# Writes:  OUT_DIR/<sample>.pansn.fa and .chrom.sizes for every sample, and for
#          each split molecule its PAF and <sample>.<contig>.split.tsv
# Requires: minimap2, python3, awk, md5sum
#
# A rerun keeps any OUT_DIR/<sample>.pansn.fa already written.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REF_FA=$1 IN_DIR=$2 OUT_DIR=$3 THREADS=$4
shift 4

mkdir -p "$OUT_DIR"
seq_md5() { grep -v '^>' "$@" | tr -d '\n' | md5sum | cut -d' ' -f1; }
contig() { awk -v h=">$2" '/^>/ { k = ($1 == h) } k' "$1"; }

for fa in "$IN_DIR"/*.pansn.fa; do
  sample=$(basename "$fa" .pansn.fa)
  out="$OUT_DIR/$sample.pansn.fa"
  contigs=()
  for item in "$@"; do
    if [ "${item%%:*}" = "$sample" ]; then contigs+=("${item#*:}"); fi
  done
  if [ -e "$out" ]; then
    :
  elif [ ${#contigs[@]} -eq 0 ]; then
    ln -s "$(realpath "$fa")" "$out"
  else
    pieces="$OUT_DIR/$sample.pieces.fa"
    : >"$pieces"
    for c in "${contigs[@]}"; do
      stem="$OUT_DIR/$sample.$c"
      contig "$fa" "$sample#1#$c" >"$stem.fa"
      [ -s "$stem.fa" ] || { echo "refusing: $fa has no $sample#1#$c" >&2; exit 1; }
      minimap2 -x asm5 -t "$THREADS" "$REF_FA" "$stem.fa" >"$stem.paf" 2>/dev/null
      python3 -I "$SCRIPT_DIR/split_mixed_molecule.py" "$stem.paf" "$stem.fa" >"$stem.pieces.fa" 2>"$stem.split.tsv"
      sed "s/^/  /" "$stem.split.tsv"
      length=$(awk '/^>/ { next } { n += length($0) } END { print n }' "$stem.fa")
      awk -F'\t' -v want="$length" 'BEGIN { at = 0 } { if ($2 != at) bad = 1; at = $3 } END { exit bad || at != want }' \
        "$stem.split.tsv" || {
        echo "refusing: $sample#1#$c's pieces do not tile it" >&2
        exit 1
      }
      [ "$(seq_md5 "$stem.fa")" = "$(seq_md5 "$stem.pieces.fa")" ] || {
        echo "refusing: $sample#1#$c's pieces rejoined differ from it" >&2
        exit 1
      }
      cat "$stem.pieces.fa" >>"$pieces"
      rm "$stem.fa" "$stem.pieces.fa"
    done
    drop=""
    for c in "${contigs[@]}"; do drop+=">$sample#1#$c "; done
    awk -v drop="$drop" '
      BEGIN { n = split(drop, d, " "); for (i = 1; i <= n; i++) skip[d[i]] = 1 }
      /^>/ { k = !($1 in skip) } k' "$fa" >"$out.tmp"
    cat "$pieces" >>"$out.tmp"
    rm "$pieces"
    mv "$out.tmp" "$out"
  fi
  awk '/^>/ { if (n) print n "\t" len; n = $1; sub(/^>[^#]*#[^#]*#/, "", n); len = 0; next }
    { len += length($0) } END { if (n) print n "\t" len }' "$out" >"$OUT_DIR/$sample.chrom.sizes"
done
