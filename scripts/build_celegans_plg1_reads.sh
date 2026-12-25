#!/usr/bin/env bash
#
# MY2693's reads at plg-1, where the strain lacks N2's 8.9 kb Cer1
# (ce11 chrIII:8,852,593-8,861,461): the read tracks under
# https://jbrowse.org/demos/celegans_pangenome/plg1_reads/.
#
# Each read set is aligned to all of ce11, so reads from Cer1 copies elsewhere
# in the genome land on those copies, then cut to a 120 kb window around
# plg-1 for hosting.
#
#   MY2693_illumina.plg1.bam  CaeNDR's Illumina HiSeq runs (PRJNA549503)
#   MY2693_hifi.plg1.bam      PacBio Revio HiFi (PRJNA1558913)
#
# Requires: prefetch and fasterq-dump (SRA toolkit), minimap2, samtools, curl
# Usage:    bash scripts/build_celegans_plg1_reads.sh [outdir]
# Deploy:   scripts/deploy-demo.sh <outdir> celegans_pangenome/plg1_reads
# Cost:     about 9 GB of FASTQ to download, then ten minutes with THREADS=22

set -euo pipefail

for tool in prefetch fasterq-dump minimap2 samtools curl; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

OUT="${1:-celegans_plg1_reads}"
THREADS="${THREADS:-8}"
WINDOW=chrIII:8800001-8920000
ILLUMINA_RUNS="SRR9322393 SRR9322470 SRR9322471"
HIFI_RUN=SRR41812301
mkdir -p "$OUT"
cd "$OUT"

[ -s ce11.fa.fai ] || {
  curl -sS https://genome-browser.s3.amazonaws.com/goldenPath/ce11/bigZips/ce11.fa.gz | gzip -dc >ce11.fa
  samtools faidx ce11.fa
}

for run in $ILLUMINA_RUNS $HIFI_RUN; do
  if [ ! -e "$run.done" ]; then
    prefetch --max-size 50G "$run"
    fasterq-dump -e "$THREADS" "$run"
    rm -rf "$run"
    touch "$run.done"
  fi
done

# Paired runs split into _1 and _2; the three runs are one library's lanes.
minimap2 -t "$THREADS" -ax sr -R '@RG\tID:illumina\tSM:MY2693' ce11.fa \
  <(cat SRR*_1.fastq) <(cat SRR*_2.fastq) |
  samtools sort -@4 -m 2G -o illumina.tmp.bam --write-index -
minimap2 -t "$THREADS" -ax map-hifi -R '@RG\tID:hifi\tSM:MY2693' ce11.fa \
  "$HIFI_RUN.fastq" |
  samtools sort -@4 -m 2G -o hifi.tmp.bam --write-index -

samtools view -b -o MY2693_illumina.plg1.bam illumina.tmp.bam "$WINDOW"
samtools view -b -o MY2693_hifi.plg1.bam hifi.tmp.bam "$WINDOW"
samtools index MY2693_illumina.plg1.bam
samtools index MY2693_hifi.plg1.bam

rm -f ./*.tmp.bam ./*.tmp.bam.csi ./*.fastq ./*.done ce11.fa ce11.fa.fai
ls -l
