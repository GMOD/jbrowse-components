#!/usr/bin/env bash
#
# Runs every command of website/docs/quickstart_web.md against the sample files
# the page downloads, and leaves a servable jbrowse2/ holding the volvox genome,
# a gene track searchable by name, a reads track and a variant track.
#
# Requires: samtools, bgzip + tabix (htslib), curl, and node (the JBrowse CLI is
#           fetched via npx unless `jbrowse` is already on PATH).
# Usage:    bash scripts/build_quickstart_web.sh [outdir]
#
set -euo pipefail

OUTDIR="${1:-quickstart_web_build}"
APP=jbrowse2
DATA=https://jbrowse.org/code/jb2/main/test_data

# ── Check prerequisites (mirrors the doc's Prerequisites section) ────────────
for tool in samtools bgzip tabix curl node; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH. See the Prerequisites section of" >&2
    echo "       https://jbrowse.org/jb2/docs/quickstart_web/" >&2
    exit 1
  }
done

# Use an installed `jbrowse`, else the CLI via npx.
if [ -n "${JBROWSE_CLI:-}" ]; then
  jb() { $JBROWSE_CLI "$@"; }
elif [[ "$(jbrowse --version 2>/dev/null)" == *"version "[5-9].* ]]; then
  jb() { jbrowse "$@"; }
else
  jb() { npx -y @jbrowse/cli@next "$@"; }
fi

mkdir -p "$OUTDIR"
cd "$OUTDIR"

# ── Download JBrowse into ./$APP ─────────────────────────────────────────────
[ -f "$APP/index.html" ] || jb create "$APP" --branch main

# ── Download the sample data ─────────────────────────────────────────────────
curl -fLsS "$DATA/volvox/volvox.fa" -o genome.fa
curl -fLsS "$DATA/volvox_quickstart/genes.gff3" -o genes.gff3
curl -fLsS "$DATA/volvox/volvox-sorted.bam" -o reads.bam
curl -fLsS "$DATA/volvox/volvox.filtered.vcf" -o variants.vcf

# ── Genome (FASTA) ───────────────────────────────────────────────────────────
samtools faidx genome.fa
jb add-assembly genome.fa --name volvox --load copy --force --out "$APP"

# ── Genes (GFF3) ─────────────────────────────────────────────────────────────
jb sort-gff genes.gff3 | bgzip > genes.sorted.gff3.gz
tabix -f genes.sorted.gff3.gz
jb add-track genes.sorted.gff3.gz --name Genes --load copy --force --out "$APP"

# ── Reads (BAM) ──────────────────────────────────────────────────────────────
samtools index reads.bam
jb add-track reads.bam --name Reads --load copy --force --out "$APP"

# ── Variants (VCF) ───────────────────────────────────────────────────────────
bgzip -f variants.vcf
tabix -f variants.vcf.gz
jb add-track variants.vcf.gz --name Variants --load copy --force --out "$APP"

# ── Name search ──────────────────────────────────────────────────────────────
jb text-index --force --out "$APP"

echo
echo "Built $(pwd)/$APP. Serve it and open the URL it prints:"
echo "  npx serve $(pwd)/$APP"
