#!/bin/bash
#
# Slices the COLO829 ONT tumour CRAM and matched-normal BAM to the three
# junctions of the chr3-chr10-chr12 multi-hop rearrangement cancer_sv.md opens
# them at, so the page's read tracks load from jbrowse.org rather than from the
# 79 GB and 179 GB whole-genome files on ONT's open-data bucket:
#
#   demos/cancer_sv/COLO829_tumor.ht.multihop.bam      (+ .bai)
#   demos/cancer_sv/COLO829BL_normal.multihop.bam      (+ .bai)
#
# Each window is a junction the page or its figures open, with about 40 kb on
# both sides, since ONT reads run tens of kb:
#
#   chr3:25,317,000-25,405,000    RARB, the page's view and the truth set's
#   chr10:58,677,000-58,758,000   BICC1
#   chr12:72,232,000-72,314,000   TRHDE
#
# samtools keeps every record overlapping a window, whole and unchanged (tags
# included, so the haplotags and modified-base calls come along), and the
# script prints each window's read count in the slice beside the source's.
#
# The hosted demos/cancer_sv/config.json keeps the whole files:
# sv_callset_review.md batches every record of the somatic SV callset against
# it, which needs reads genome-wide.
#
# The tumour CRAM decodes against the GRCh38 no-alt analysis set beside it on
# the bucket; its chr3, chr10 and chr12 are cut by byte range off the .fai. The
# slices are BAM, so they need no reference.
#
# Requires: samtools built with libcurl, curl
# Usage:    bash scripts/build_colo829_ont_slices.sh [outdir]
#           then scripts/deploy-demo.sh <outdir>/<file> cancer_sv/<file>
#           for each BAM and its .bai (DEPLOY_DEMO_ALLOW_UNTRACKED=1)
set -euo pipefail

OUTDIR="${1:-colo829_ont_slices_build}"
for tool in samtools curl; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done
mkdir -p "$OUTDIR"
OUTDIR="$(cd "$OUTDIR" && pwd)"

ONT=https://ont-open-data.s3.amazonaws.com/colo829_2024.03
TUMOUR=$ONT/wf_somatic_variation/sup/COLO829_tumor.ht.cram
NORMAL=$ONT/basecalls/colo829bl/sup/PAU59807.d052sup4305mCG_5hmCGvHg38.bam
REF=$ONT/wf_somatic_variation/sup/GCA_000001405.15_GRCh38_no_alt_analysis_set.fasta
FA=$OUTDIR/GRCh38_chr3_chr10_chr12.fa
REGIONS=(chr3:25317000-25405000 chr10:58677000-58758000 chr12:72232000-72314000)

# a contig of len bases at linebases a line, each line linewidth bytes, spans
# len + ceil(len/linebases) * (linewidth - linebases) bytes
if [ ! -s "$FA.fai" ]; then
  : >"$FA"
  curl -fsS "$REF.fai" | awk '$1 == "chr3" || $1 == "chr10" || $1 == "chr12"' |
    while read -r name len offset linebases linewidth; do
      echo ">$name" >>"$FA"
      lines=$(((len + linebases - 1) / linebases))
      end=$((offset + len + lines * (linewidth - linebases) - 1))
      curl -fsS -r "$offset-$end" "$REF" >>"$FA"
    done
  samtools faidx "$FA"
fi

# slice <source> <out name>: one BAM holding every region, then each region's
# read count in the slice beside the source's
slice() {
  local src=$1 out=$OUTDIR/$2
  # samtools downloads the source's index into the working directory
  (cd "$OUTDIR" && samtools view -b -T "$FA" -o "$out" "$src" "${REGIONS[@]}")
  samtools index "$out"
  for region in "${REGIONS[@]}"; do
    echo "$(basename "$out") $region: $(samtools view -c "$out" "$region") reads," \
      "source $( (cd "$OUTDIR" && samtools view -c -T "$FA" "$src" "$region"))"
  done
}

slice "$TUMOUR" COLO829_tumor.ht.multihop.bam
slice "$NORMAL" COLO829BL_normal.multihop.bam
