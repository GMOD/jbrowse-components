#!/usr/bin/env bash
#
# A browser for a newly assembled genome, the dataset behind
# website/docs/tutorials/new_genome.md: haplotype 1 of Cardamine amara, the
# large bitter-cress (GCA_056512385.1, Sandean et al. 2026), with its published
# gene models, RNA-seq reads, RepeatMasker repeats, gene and repeat density, and
# Arabidopsis genes placed on it by Liftoff.
#
# It runs the page's commands on the files the page downloads.
# scripts/build_new_genome_inputs.sh says how each of those files was made.
#
# Liftoff takes five to ten minutes and about 8 GB of memory.
#
# Requires: samtools, bgzip + tabix (htslib), bedGraphToBigWig (UCSC), liftoff,
#           bedtools, curl, awk and node (the JBrowse CLI is fetched via npx unless
#           `jbrowse` is on PATH, or JBROWSE_CLI names a command to run in its
#           place). DATA names another place to download the files from.
# Usage:    bash scripts/build_new_genome.sh [outdir]
#
set -euo pipefail

OUTDIR="${1:-new_genome_build}"
APP=jbrowse2
DATA="${DATA:-https://jbrowse.org/demos/new_genome}"
TAIR=https://jbrowse.org/demos/arabidopsis_pangenome

for tool in samtools bgzip tabix bedGraphToBigWig liftoff bedtools curl awk node; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

if [ -n "${JBROWSE_CLI:-}" ]; then
  jb() { $JBROWSE_CLI "$@"; }
elif [[ "$(jbrowse --version 2>/dev/null)" == *"version "[5-9].* ]]; then
  jb() { jbrowse "$@"; }
else
  jb() { npx -y @jbrowse/cli@next "$@"; }
fi

mkdir -p "$OUTDIR"
cd "$OUTDIR"

fetch() {
  [ -s "$2" ] || {
    curl -fsSL -o "$2.part" "$1"
    mv "$2.part" "$2"
  }
}

# ── The files the page downloads ────────────────────────────────────────────
for f in genome.fa.gz genes.gff3.gz rnaseq.bam repeats.out.gz; do
  fetch "$DATA/$f" "$f"
done
for f in TAIR10.fa.gz TAIR10.genes.gff.gz; do
  fetch "$TAIR/$f" "$f"
done
[ -f "$APP/index.html" ] || jb create "$APP" --branch main

# ── Assembly ────────────────────────────────────────────────────────────────
samtools faidx genome.fa.gz
jb add-assembly genome.fa.gz --name cardamine_amara \
  --displayName "Cardamine amara (haplotype 1)" --load copy --force --out "$APP"

# ── Published gene models ───────────────────────────────────────────────────
gzip -dc genes.gff3.gz | jb sort-gff | bgzip >genes.sorted.gff3.gz
tabix -f genes.sorted.gff3.gz
jb add-track genes.sorted.gff3.gz --trackId genes --name "Published genes" \
  --load copy --force --out "$APP"

# ── RNA-seq ─────────────────────────────────────────────────────────────────
samtools index rnaseq.bam
jb add-track rnaseq.bam --trackId rnaseq --name "RNA-seq" \
  --load copy --force --out "$APP"

# ── Second annotation: Arabidopsis genes placed by Liftoff ──────────────────
[ -s liftoff.gff3 ] ||
  liftoff -g TAIR10.genes.gff.gz -o liftoff.gff3 -p 8 genome.fa.gz TAIR10.fa.gz
jb sort-gff liftoff.gff3 | bgzip >liftoff.sorted.gff3.gz
tabix -f liftoff.sorted.gff3.gz
jb add-track liftoff.sorted.gff3.gz --trackId liftoff \
  --name "Arabidopsis genes (Liftoff)" --load copy --force --out "$APP"

# ── Published genes that hold more than one Arabidopsis gene ────────────────
gzip -dc genes.sorted.gff3.gz | awk '$3 == "gene"' >a.gff3
gzip -dc liftoff.sorted.gff3.gz |
  awk '$3 == "gene" && /gene_biotype=protein_coding/' >b.gff3
bedtools intersect -c -s -F 0.5 -a a.gff3 -b b.gff3 |
  awk -F'\t' '$NF > 1 { print $1 ":" $4 "-" $5, $NF }' >check.txt
echo "check.txt lists $(wc -l <check.txt) genes to look at"

# ── Repeats: RepeatMasker's .out to a BED with named columns ────────────────
{
  printf '#genoName\tgenoStart\tgenoEnd\tname\tstrand\trepFamily\trepClass\n'
  gzip -dc repeats.out.gz | awk 'BEGIN { OFS = "\t" }
    # a data row is the one starting with a bare integer, its SW score;
    # positions are 1-based inclusive and the strand column spells minus "C"
    $1 ~ /^[0-9]+$/ {
      n = split($11, cf, "/")
      print $5, $6 - 1, $7, $10, ($9 == "C") ? "-" : "+", (n > 1) ? cf[2] : cf[1], cf[1]
    }'
} >repeats.bed
jb sort-bed repeats.bed | bgzip >repeats.bed.gz
tabix -f -p bed repeats.bed.gz
jb add-track repeats.bed.gz --trackId repeats --name "Repeats" \
  --displayDefaults '{"encoding":{"color":{"field":"repClass"}}}' \
  --load copy --force --out "$APP"

# ── Density: features per 100 kb, for a whole chromosome at once ────────────
# 100 kb bins split a chromosome of this genome into about 270
jb make-density genes.sorted.gff3.gz --assembly genome.fa.gz --bin 100000
jb add-track genes.sorted.gff3.density.bw --trackId genes_density \
  --name "Genes per 100 kb" --load copy --force --out "$APP"
# one class of repeat: LTR retrotransposons, with the header line kept
gzip -dc repeats.bed.gz | awk -F'\t' '/^#/ || $7 == "LTR"' | bgzip >ltr.bed.gz
jb make-density ltr.bed.gz --assembly genome.fa.gz --bin 100000
jb add-track ltr.bed.density.bw --trackId ltr_density \
  --name "LTR retrotransposons per 100 kb" --load copy --force --out "$APP"

# ── Gene name search, and the view a visitor lands on ───────────────────────
jb text-index --force --out "$APP"
jb set-default-session --out "$APP" --session - <<'JSON'
{
  "name": "NdhO and ARR15",
  "views": [
    {
      "type": "LinearGenomeView",
      "assembly": "cardamine_amara",
      "loc": "chr2:24,229,500-24,233,400",
      "tracks": ["genes", "liftoff", "rnaseq", "repeats"]
    }
  ]
}
JSON

echo "built $OUTDIR/$APP; serve it with: npx --yes serve $OUTDIR/$APP"
