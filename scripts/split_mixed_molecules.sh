#!/usr/bin/env bash
#
# Write the Minigraph-Cactus inputs of a pangenome: OUT_DIR gets each sample's
# IN_DIR/<sample>.pansn.fa, as a relative symlink, except that each listed
# molecule is cut by split_mixed_molecule.py wherever it switches reference
# chromosome, so cactus, which assigns each contig to one chromosome, keeps all
# of it.
#
# Usage:   split_mixed_molecules.sh REF_FA IN_DIR OUT_DIR THREADS SAMPLES SAMPLE:CONTIG...
#          SAMPLES is a file of sample names, one per line (the panel)
# Writes:  OUT_DIR/<sample>.pansn.fa and .chrom.sizes for every sample, and for
#          each split molecule its PAF and <sample>.<contig>.split.tsv
# Requires: minimap2, python3, awk, md5sum
#
# A rerun relinks every unsplit sample, and redoes a split unless its
# split.tsv is newer than both split_mixed_molecule.py and the input FASTA.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SPLITTER="$SCRIPT_DIR/split_mixed_molecule.py"
REF_FA=$1 IN_DIR=$2 OUT_DIR=$3 THREADS=$4 SAMPLES=$5
shift 5

mkdir -p "$OUT_DIR"
seq_md5() { grep -v '^>' "$@" | tr -d '\n' | md5sum | cut -d' ' -f1; }

while read -r sample; do
  fa="$IN_DIR/$sample.pansn.fa"
  out="$OUT_DIR/$sample.pansn.fa"
  contigs=()
  for item in "$@"; do
    if [ "${item%%:*}" = "$sample" ]; then contigs+=("${item#*:}"); fi
  done
  current=1
  for c in "${contigs[@]}"; do
    table="$OUT_DIR/$sample.$c.split.tsv"
    if [ ! -f "$out" ] || [ -L "$out" ] || [ ! "$table" -nt "$SPLITTER" ] || [ ! "$table" -nt "$fa" ]; then
      current=0
    fi
  done
  if [ ${#contigs[@]} -eq 0 ]; then
    ln -sfr "$fa" "$out"
  elif [ "$current" = 0 ]; then
    pieces="$OUT_DIR/$sample.pieces.fa"
    : >"$pieces"
    drop=""
    for c in "${contigs[@]}"; do
      stem="$OUT_DIR/$sample.$c"
      awk -v h=">$sample#1#$c" '/^>/ { k = ($1 == h) } k' "$fa" >"$stem.fa"
      [ -s "$stem.fa" ] || { echo "refusing: $fa has no $sample#1#$c" >&2; exit 1; }
      minimap2 -x asm5 -t "$THREADS" "$REF_FA" "$stem.fa" </dev/null >"$stem.paf"
      python3 -I "$SPLITTER" split "$stem.paf" "$stem.fa" "$stem.split.tsv.tmp" >"$stem.pieces.fa"
      sed 's/^/  /' "$stem.split.tsv.tmp"
      awk -F'\t' '!($2 < $3) || seen[$1]++ { bad = 1 } END { exit bad }' "$stem.split.tsv.tmp" || {
        echo "refusing: $sample#1#$c's pieces include an empty one or a repeated name" >&2
        exit 1
      }
      [ "$(seq_md5 "$stem.fa")" = "$(seq_md5 "$stem.pieces.fa")" ] || {
        echo "refusing: $sample#1#$c's pieces rejoined differ from it" >&2
        exit 1
      }
      cat "$stem.pieces.fa" >>"$pieces"
      rm "$stem.fa" "$stem.pieces.fa"
      drop+=">$sample#1#$c "
    done
    awk -v drop="$drop" '
      BEGIN { n = split(drop, d, " "); for (i = 1; i <= n; i++) skip[d[i]] = 1 }
      /^>/ { k = !($1 in skip) } k' "$fa" >"$out.tmp"
    cat "$pieces" >>"$out.tmp"
    rm -f "$pieces" "$out"
    mv "$out.tmp" "$out"
    for c in "${contigs[@]}"; do mv "$OUT_DIR/$sample.$c.split.tsv.tmp" "$OUT_DIR/$sample.$c.split.tsv"; done
  fi
  sizes="$OUT_DIR/$sample.chrom.sizes"
  awk '/^>/ { if (n) print n "\t" len; n = $1; sub(/^>[^#]*#[^#]*#/, "", n); len = 0; next }
    { len += length($0) } END { if (n) print n "\t" len }' "$out" >"$sizes"
  if [ -n "$(cut -f1 "$sizes" | sort | uniq -d)" ]; then
    echo "refusing: $out names a contig twice: $(cut -f1 "$sizes" | sort | uniq -d | paste -sd' ')" >&2
    exit 1
  fi
done <"$SAMPLES"
