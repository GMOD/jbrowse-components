#!/bin/bash
#
# Slices the 1000 Genomes high-coverage CRAMs that mark_display_examples.md,
# mappability_qc.md, sv_multisamples.md, the Demos page and
# variant_interpretation.md open, so the pages' read tracks load from
# jbrowse.org rather than from the whole-genome files on 1000genomes S3:
#
#   demos/1000g_slices/NA12878.tutorial_windows.cram (+ .crai)
#       chr20 EFCAB8 deletion and HGSV_90402 (mark_display_examples.md), chr5 SMN1
#   demos/1000g_slices/NA12878.chr5_SMN1_control.cram (+ .crai)  SMN1 and an
#       ordinary window of the same width (mappability_qc.md)
#   demos/1000g_slices/HG00113.chr1_RHD.cram (+ .crai)  the RHD deletion's
#   demos/1000g_slices/HG00096.chr1_RHD.cram (+ .crai)  three genotypes
#   demos/1000g_slices/HG00097.chr1_RHD.cram (+ .crai)  (sv_multisamples.md)
#   demos/1000g_slices/HG02768.chr1_cpx.cram (+ .crai)  the complex call
#   demos/1000g_slices/HG00137.chr3_CCR5.cram (+ .crai)  CCR5 delta32's three
#   demos/1000g_slices/HG00101.chr3_CCR5.cram (+ .crai)  genotypes
#   demos/1000g_slices/HG00096.chr3_CCR5.cram (+ .crai)  (the Demos page)
#   demos/1000g_slices/HG00108.chr13_BRCA2.cram (+ .crai)  BRCA2 K3326X
#       (variant_interpretation.md)
#
# Each window is the page's view with 40 kb on both sides:
#
#   chr20:32,894,000-32,985,000   EFCAB8 intron        mark_display_examples.md
#   chr20:34,186,000-34,273,500   HGSV_90402           mark_display_examples.md
#   chr5:70,849,000-71,029,000    SMN1                 mappability_qc.md
#   chr5:71,415,000-71,595,000    control for SMN1     mappability_qc.md
#   chr1:25,160,000-25,510,000    RHD and RHCE         sv_multisamples.md
#   chr1:39,618,000-39,702,000    HG02768's CPX call   sv_multisamples.md
#   chr3:46,333,000-46,414,000    CCR5 delta32         the Demos page
#   chr13:32,358,000-32,439,000   BRCA2's last exon    variant_interpretation.md
#
# samtools keeps every record overlapping a window, whole and unchanged, so a
# read in view is the same read in the slice; the script prints each window's
# read count in the slice beside the source's.
#
# The CRAMs stay CRAM against GRCh38_full_analysis_set_plus_decoy_hla, the
# reference the 1000 Genomes CRAMs use, cut from the copy on the same bucket by
# byte range off its .fai.
#
# Requires: samtools built with libcurl, curl
# Usage:    bash scripts/build_1000g_tutorial_slices.sh [outdir]
#           then scripts/deploy-demo.sh <outdir>/<file> 1000g_slices/<file>
#           for each CRAM and its .crai (DEPLOY_DEMO_ALLOW_UNTRACKED=1)
set -euo pipefail

OUTDIR="${1:-1000g_tutorial_slices_build}"
for tool in samtools curl; do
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
FA=$OUTDIR/GRCh38_chr1_chr3_chr5_chr13_chr20.fa

EFCAB8=chr20:32894000-32985000
HGSV_90402=chr20:34186000-34273500
SMN1=chr5:70849000-71029000
RHD=chr1:25160000-25510000
CPX=chr1:39618000-39702000
CCR5=chr3:46333000-46414000
SMN1_CONTROL=chr5:71415000-71595000
BRCA2=chr13:32358000-32439000

# 70 bases a line, so a contig of len bases spans len + ceil(len/70) bytes
if [ ! -s "$FA.fai" ]; then
  : >"$FA"
  curl -fsS "$REF.fai" | awk '$1 == "chr1" || $1 == "chr3" || $1 == "chr5" || $1 == "chr13" || $1 == "chr20"' |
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

slice "$HC/data/ERR3239334/NA12878.final.cram" NA12878.tutorial_windows.cram \
  "$EFCAB8" "$HGSV_90402" "$SMN1"
slice "$HC/data/ERR3239334/NA12878.final.cram" \
  NA12878.chr5_SMN1_control.cram "$SMN1" "$SMN1_CONTROL"
slice "$HC/data/ERR3240129/HG00113.final.cram" HG00113.chr1_RHD.cram "$RHD"
slice "$HC/data/ERR3240114/HG00096.final.cram" HG00096.chr1_RHD.cram "$RHD"
slice "$HC/data/ERR3240115/HG00097.final.cram" HG00097.chr1_RHD.cram "$RHD"
slice "$HC/data/ERR3242423/HG02768.final.cram" HG02768.chr1_cpx.cram "$CPX"
slice "$HC/data/ERR3240143/HG00137.final.cram" HG00137.chr3_CCR5.cram "$CCR5"
slice "$HC/data/ERR3240118/HG00101.final.cram" HG00101.chr3_CCR5.cram "$CCR5"
slice "$HC/data/ERR3240114/HG00096.final.cram" HG00096.chr3_CCR5.cram "$CCR5"
slice "$HC/data/ERR3240124/HG00108.final.cram" HG00108.chr13_BRCA2.cram "$BRCA2"
