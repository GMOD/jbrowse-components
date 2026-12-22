#!/usr/bin/env bash
#
# Build the runs-of-homozygosity track behind
# website/docs/tutorials/dog10k_roh.md: bcftools roh over 51 canids of the
# Dog10K phased panel, one BED row per run.
#
# chr38 reads our slice of the panel. Any other autosome is sliced from the
# 6 GB panel by range request, which is also how the chr38 copy was cut.
#
# Requires: bcftools (with libcurl), htslib (bgzip, tabix), curl, awk, sort
# Usage:    bash scripts/build_dog10k_roh.sh [chrom] [outdir]
set -euo pipefail

CHROM="${1:-chr38}"
OUTDIR="${2:-dog10k_roh_build}"

for tool in bcftools bgzip tabix curl awk sort; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

PANEL=https://kiddlabshare.med.umich.edu/dog10K/phased-imputation-panel/AutoAndXPAR.Dog10K.phased.bcf
SLICES=https://jbrowse.org/demos/dog10k/roh

mkdir -p "$OUTDIR"
cd "$OUTDIR"

# ── Samples ─────────────────────────────────────────────────────────────────
# Up to six dogs from each of six breeds, eight village dogs from China and
# eight wolves from Greece: the first of each that the Dog10K sample table keeps
# in its SNP analysis set. `label` names the rows of both tracks, and the
# genotype track filters its rows by `breed`.
SAMPLES=dog10k_roh_samples.tsv
{
  printf 'name\tlabel\tbreed\n'
  while IFS='|' read -r label prefix ids; do
    n=0
    for id in $ids; do
      n=$((n + 1))
      printf '%s%06d\t%s %d\t%s\n' "$prefix" "$id" "$label" "$n" "$label"
    done
  done <<'ANIMALS'
Boxer|BOXR|1 2 3 4 5
Collie|COLL|1 2 3 4 5 6
Doberman Pinscher|DOBP|1 2 3 4 5 6
Golden Retriever|GOLD|1 2 3 4 5 7
Keeshond|KEES|2 3 4 5 6 7
Labrador Retriever|LABR|1 2 3 4 5 6
Village dog|VILLCN|1 2 3 4 5 6 7 8
Gray wolf|CLUPGR|1 2 3 4 5 6 7 8
ANIMALS
} > "$SAMPLES"

# ── Genotypes ───────────────────────────────────────────────────────────────
# `view -S` recomputes AC and AN over the samples it keeps and leaves AF alone,
# so AF stays the frequency over the whole panel, which is the one roh wants.
VCF=dog10k_roh.$CHROM.vcf.gz
if [ ! -f "$VCF" ]; then
  if [ "$CHROM" = chr38 ]; then
    curl -fsSL -o "$VCF.part" "$SLICES/$VCF"
  else
    bcftools view -r "$CHROM" -S <(tail -n +2 "$SAMPLES" | cut -f1) \
      -Oz -o "$VCF.part" "$PANEL"
  fi
  mv "$VCF.part" "$VCF"
fi
tabix -f -C -p vcf "$VCF"

# ── Runs of homozygosity ────────────────────────────────────────────────────
bcftools roh -G30 --AF-tag AF -M 1e-8 -Or -o "roh.$CHROM.txt" "$VCF"

# ── BED ─────────────────────────────────────────────────────────────────────
# RG lines: RG, sample, chromosome, start (1-based), end, length, markers,
# quality.
awk -F'\t' -v OFS='\t' '
  BEGIN { print "#chrom", "chromStart", "chromEnd", "sample", "lengthBp", "quality" }
  NR == FNR { label[$1] = $2; next }
  $1 == "RG" { print $3, $4 - 1, $5, label[$2], $6, $8 }
' "$SAMPLES" "roh.$CHROM.txt" > "dog10k_roh.$CHROM.bed"

# What `jbrowse sort-bed` does, inline so the script needs no node
{
  grep '^#' "dog10k_roh.$CHROM.bed"
  grep -v '^#' "dog10k_roh.$CHROM.bed" |
    LC_ALL=C sort -t"$(printf '\t')" -k1,1 -k2,2n
} | bgzip > "dog10k_roh.$CHROM.bed.gz"
tabix -f -C -p bed "dog10k_roh.$CHROM.bed.gz"

# ── Totals per animal ───────────────────────────────────────────────────────
echo "Mb of $CHROM in runs of 1 Mb and over, and the longest run:"
awk -F'\t' '
  NR == FNR { if (FNR > 1) order[++n] = $2; next }
  /^#/ { next }
  { if ($5 >= 1e6) long[$4] += $5; if ($5 > max[$4]) max[$4] = $5 }
  END {
    for (i = 1; i <= n; i++)
      printf "%-22s %5.1f %5.1f\n", order[i], long[order[i]] / 1e6, max[order[i]] / 1e6
  }
' "$SAMPLES" "dog10k_roh.$CHROM.bed"

echo "Wrote $(pwd)/dog10k_roh.$CHROM.bed.gz and its .csi"
