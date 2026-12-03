#!/usr/bin/env bash
#
# MY2693's reads on DL238 at the chrII bubble, for the config at
# https://jbrowse.org/demos/celegans_pangenome/chrII_bubble/config.json.
# The contigs and PAF it reads beside these come from
# build_celegans_chrII_bubble.sh.
#
#   MY2693_hifi.chrII_bubble.bam   HiFi reads (PRJNA1558913) aligned to all of
#                                  DL238, cut to contig 11
#   *.depth.bedGraph               500 bp mean depth: HiFi and Illumina
#                                  (PRJNA549503) on all of DL238, and Illumina
#                                  on contig 11 alone, where reads from
#                                  elsewhere in the genome pile up
#   *.bed                          the bubble, its 2 kb piece, the 2 kb copy and
#                                  join point in MY2693, and the ~1 kb matches
#
# Requires: datasets (NCBI datasets CLI), unzip, prefetch and fasterq-dump (SRA
#           toolkit), minimap2, samtools, awk, sort
# Usage:    bash scripts/build_celegans_chrII_bubble_reads.sh [outdir]
# Deploy:   one file at a time with scripts/deploy-demo.sh <outdir>/<file> \
#             celegans_pangenome/chrII_bubble/<file>

set -euo pipefail

for tool in datasets unzip prefetch fasterq-dump minimap2 samtools; do
  command -v "$tool" >/dev/null 2>&1 || {
    echo "error: '$tool' not found on PATH" >&2
    exit 1
  }
done

OUT="${1:-celegans_chrII_bubble_reads}"
THREADS="${THREADS:-8}"
DL238_ACC=GCA_016989505.1
CTG=JAFETN010000011.1
MY2693_CTG=JAFETW010000005.1
ILLUMINA_RUNS="SRR9322393 SRR9322470 SRR9322471"
HIFI_RUN=SRR41812301
mkdir -p "$OUT"
cd "$OUT"

datasets download genome accession $DL238_ACC --include genome --filename dl238.zip
unzip -o -q dl238.zip -d dl238.tmp
cp dl238.tmp/ncbi_dataset/data/$DL238_ACC/*.fna dl238.tmp.fa
samtools faidx dl238.tmp.fa $CTG >ctg11.tmp.fa

for run in $ILLUMINA_RUNS $HIFI_RUN; do
  prefetch --max-size 50G "$run"
  fasterq-dump -e "$THREADS" "$run"
  rm -rf "$run"
done

minimap2 -t "$THREADS" -ax map-hifi dl238.tmp.fa "$HIFI_RUN.fastq" |
  samtools sort -@4 -m 2G -o hifi.tmp.bam --write-index -
for target in dl238 ctg11; do
  minimap2 -t "$THREADS" -ax sr $target.tmp.fa \
    <(cat SRR93*_1.fastq) <(cat SRR93*_2.fastq) |
    samtools view -u -F 4 - |
    samtools sort -@4 -m 2G -o illumina_$target.tmp.bam --write-index -
done

# the @PG lines record local paths, so they are left out of the hosted file
samtools view -b -o cut.tmp.bam hifi.tmp.bam $CTG
samtools view -H cut.tmp.bam | grep -v '^@PG' >header.tmp.sam
samtools reheader -P header.tmp.sam cut.tmp.bam >MY2693_hifi.chrII_bubble.bam
samtools index -c MY2693_hifi.chrII_bubble.bam

depth() {
  samtools depth -a -r $CTG:1600001-1785998 "$1" |
    awk -v OFS='\t' '{b=int(($2-1)/500); s[b]+=$3; n[b]++; c=$1}
      END {for (b in s) print c, b*500, b*500+n[b], s[b]/n[b]}' |
    sort -k2,2n >"$2"
}
depth hifi.tmp.bam MY2693_hifi.depth.bedGraph
depth illumina_dl238.tmp.bam MY2693_illumina.depth.bedGraph
depth illumina_ctg11.tmp.bam MY2693_illumina_contig11only.depth.bedGraph

printf '%s\t%s\t%s\t%s\n' \
  $CTG 1664864 1748588 '83.7 kb bubble' \
  $CTG 1720699 1722715 '2 kb piece' >DL238_marks.bed
printf '%s\t%s\t%s\t%s\n' \
  $MY2693_CTG 1651233 1653262 'copy of the 2 kb piece, 82% identical' \
  $MY2693_CTG 1695795 1695930 'where the two sides of the bubble join' >MY2693_marks.bed
printf "$CTG\t%s\t%s\n" \
  1668802 1669842 1676807 1677838 1677863 1679010 1685619 1686637 \
  1690109 1691098 1691290 1692473 1695047 1696073 1743949 1745024 \
  >DL238_lookalikes.bed

rm -rf ./*.tmp.* dl238.zip ./*.fastq
ls -l
