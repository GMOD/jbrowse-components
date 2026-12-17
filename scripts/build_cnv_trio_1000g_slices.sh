#!/bin/bash
#
# Slices the 1000 Genomes files that population_cnv.md and analyze_trio.md
# show beside a sample's deletion, so the pages' tracks and their figures load
# from jbrowse.org rather than from the whole-genome files on 1000genomes S3:
#
#   demos/cnv1000g/HG00637.cnv_windows.cram (+ .crai)  UGT2B17 and chr3's
#   demos/cnv1000g/HG00554.cnv_windows.cram (+ .crai)  two-allele deletion
#   demos/cnv1000g/integrated_sv_map_v2.UGT2B17.vcf.gz (+ .csi)  the SV map
#   demos/kgp-trio/HG02024.chr1_CFHR.cram   (+ .crai)  the trio's CFHR3-CFHR1
#   demos/kgp-trio/HG02026.chr1_CFHR.cram   (+ .crai)  deletion, child, father
#   demos/kgp-trio/HG02025.chr1_CFHR.cram   (+ .crai)  and mother
#
# Each window is the page's view with 40 kb on both sides:
#
#   chr4:68,480,000-68,660,000    UGT2B17          population_cnv.md
#   chr3:162,730,000-162,930,000  two-allele del.  population_cnv.md
#   chr1:196,720,000-196,890,000  CFHR3, CFHR1     analyze_trio.md
#
# samtools keeps every record overlapping a window, whole and unchanged, so a
# read in view is the same read in the slice.
#
# The CRAMs stay CRAM against GRCh38_full_analysis_set_plus_decoy_hla, the
# reference the 1000 Genomes CRAMs use, cut from the copy on the same bucket by
# byte range off its .fai, as build_hprc_1000g_cram_slices.sh does.
#
# Requires: samtools built with libcurl, bcftools, curl
# Usage:    bash scripts/build_cnv_trio_1000g_slices.sh [outdir]
#           then scripts/deploy-demo.sh <outdir>/<file> <dir>/<file>
#           for each file and its index (DEPLOY_DEMO_ALLOW_UNTRACKED=1)
set -euo pipefail

OUTDIR="${1:-cnv_trio_1000g_build}"
for tool in samtools bcftools curl; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done
mkdir -p "$OUTDIR"
OUTDIR="$(cd "$OUTDIR" && pwd)"

S3=https://1000genomes.s3.amazonaws.com
HC=$S3/1000G_2504_high_coverage
REF=$S3/technical/reference/GRCh38_reference_genome/GRCh38_full_analysis_set_plus_decoy_hla.fa
FA=$OUTDIR/GRCh38_chr1_chr3_chr4.fa
SV_MAP=$S3/phase3/integrated_sv_map/supporting/GRCh38_positions/ALL.wgs.integrated_sv_map_v2_GRCh38.20130502.svs.genotypes.vcf.gz

UGT2B17=chr4:68440001-68700000
TWO_ALLELE=chr3:162690001-162970000
CFHR=chr1:196680001-196930000

# 70 bases a line, so a contig of len bases spans len + ceil(len/70) bytes
if [ ! -s "$FA.fai" ]; then
  : >"$FA"
  curl -fsS "$REF.fai" | awk '$1 == "chr1" || $1 == "chr3" || $1 == "chr4"' |
    while read -r name len offset _; do
      echo ">$name" >>"$FA"
      curl -fsS -r "$offset-$((offset + len + (len + 69) / 70 - 1))" "$REF" >>"$FA"
    done
  samtools faidx "$FA"
fi

# slice <source CRAM> <out name> <region>...: one CRAM holding every region,
# then each region's read count in the slice beside the source's
slice() {
  local src=$1 out=$OUTDIR/$2
  shift 2
  # samtools downloads the source's .crai into the working directory
  (cd "$OUTDIR" && samtools view -C -T "$FA" -o "$out" "$src" "$@")
  samtools index "$out"
  for region in "$@"; do
    echo "$(basename "$out") $region: $(samtools view -c "$out" "$region") reads," \
      "source $( (cd "$OUTDIR" && samtools view -c "$src" "$region"))"
  done
}

slice "$HC/data/ERR3241726/HG00637.final.cram" HG00637.cnv_windows.cram \
  "$UGT2B17" "$TWO_ALLELE"
slice "$HC/data/ERR3241696/HG00554.final.cram" HG00554.cnv_windows.cram \
  "$UGT2B17" "$TWO_ALLELE"
slice "$HC/additional_698_related/data/ERR3988976/HG02024.final.cram" \
  HG02024.chr1_CFHR.cram "$CFHR"
slice "$HC/data/ERR3242041/HG02026.final.cram" HG02026.chr1_CFHR.cram "$CFHR"
slice "$HC/data/ERR3242042/HG02025.final.cram" HG02025.chr1_CFHR.cram "$CFHR"

# The SV map names its contigs bare (`4`); the header comes along whole
SV_OUT=$OUTDIR/integrated_sv_map_v2.UGT2B17.vcf.gz
(cd "$OUTDIR" && bcftools view -r "${UGT2B17#chr}" -Oz -o "$SV_OUT" "$SV_MAP")
bcftools index -c "$SV_OUT"
echo "$(basename "$SV_OUT"): $(bcftools view -H "$SV_OUT" | wc -l) records"
