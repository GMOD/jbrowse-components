#!/bin/bash
#
# Slices two 1000 Genomes high-coverage CRAMs to the windows pangenome_hprc.md
# opens them in, so the page's read tracks and their figures load from
# jbrowse.org rather than from the whole-genome files on 1000genomes S3:
#
#   demos/hprc_1000g/HG01960.chr1_CFH.cram (+ .crai)  the CFH / CFHR launch
#   demos/hprc_1000g/HG00133.chr6_C4.cram  (+ .crai)  the C4 threads step
#
# Each window is the page's view (chr1:196,740,001-196,850,000 and
# chr6:31,980,000-32,050,000) with 40 kb on both sides. samtools keeps every
# record overlapping it, whole and unchanged, so a read in view is the same
# read in the slice.
#
# The slices stay CRAM against GRCh38_full_analysis_set_plus_decoy_hla, the
# reference the 1000 Genomes CRAMs use. Its chr1 and chr6 are cut from the
# copy on the same bucket by byte range off its .fai; the EBI CRAM reference
# registry serves the same sequences by MD5, but at tens of kB/s.
#
# Requires: samtools built with libcurl, curl
# Usage:    bash scripts/build_hprc_1000g_cram_slices.sh [outdir]
#           then scripts/deploy-demo.sh <outdir>/<file> hprc_1000g/<file>
#           for each CRAM and its .crai (DEPLOY_DEMO_ALLOW_UNTRACKED=1)
set -euo pipefail

OUTDIR="${1:-hprc_1000g_build}"
for tool in samtools curl; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done
mkdir -p "$OUTDIR"
OUTDIR="$(cd "$OUTDIR" && pwd)"

S3=https://1000genomes.s3.amazonaws.com
REF=$S3/technical/reference/GRCh38_reference_genome/GRCh38_full_analysis_set_plus_decoy_hla.fa
FA=$OUTDIR/GRCh38_chr1_chr6.fa

# 70 bases a line, so a contig of len bases spans len + ceil(len/70) bytes
if [ ! -s "$FA.fai" ]; then
  : >"$FA"
  curl -fsS "$REF.fai" | awk '$1 == "chr1" || $1 == "chr6"' |
    while read -r name len offset _; do
      echo ">$name" >>"$FA"
      curl -fsS -r "$offset-$((offset + len + (len + 69) / 70 - 1))" "$REF" >>"$FA"
    done
  samtools faidx "$FA"
fi

slice() {
  local src=$1 region=$2 out=$OUTDIR/$3
  # samtools downloads the source's .crai into the working directory
  (cd "$OUTDIR" && samtools view -C -T "$FA" -o "$out" "$src" "$region")
  samtools index "$out"
  echo "$3 $region: $(samtools view -c "$out" "$region") reads," \
    "source $( (cd "$OUTDIR" && samtools view -c "$src" "$region"))"
}

slice "$S3/1000G_2504_high_coverage/additional_698_related/data/ERR3988961/HG01960.final.cram" \
  chr1:196700001-196890000 HG01960.chr1_CFH.cram
slice "$S3/1000G_2504_high_coverage/data/ERR3240141/HG00133.final.cram" \
  chr6:31940000-32090000 HG00133.chr6_C4.cram
